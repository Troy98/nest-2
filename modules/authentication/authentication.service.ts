
import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { IUser } from "../../common/interface/user.interface.js";
import { ConfirmEmailDto, ForgotPasswordDto, LoginDto, ResendConfirmEmailDto, ResetPasswordDto, SignupDto, VerifyForgotPasswordDto } from "./dto/authentication.dto.js";
import { UserRepository } from "../../common/repository/user.repository.js";
import { ProviderEnum } from "../../common/enum/user.enum.js";
import { SecurityService } from "../../common/module/security.service.js";
import { CacheService } from "../../common/service/cache.service.js";
import { EmailsService } from "../../common/service/email.service.js";
import { EmailSubjectEnum } from "../../common/enum/email.enum.js";
import { emailEvent } from "../../common/events/email.events.js";
import { createOtp } from "../../common/utils/otp.js";
import { ILoginResponse, iLoginWithGmailResponse } from "./entities/authentication.entity.js";
import { TokenService } from "../../common/service/token.service.js";
import { OAuth2Client, TokenPayload } from "google-auth-library";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class AuthenticationService {
    constructor( 
        private readonly userRepository : UserRepository,
        private readonly securityService : SecurityService,
        private readonly cacheService : CacheService,
        private readonly emailsService : EmailsService,
        private readonly tokenService : TokenService,
        private readonly configService : ConfigService,
        private readonly client : OAuth2Client
    ) { }

    async verifyGoogleAccount(idToken: string): Promise<TokenPayload> {
        if (!idToken) {
            throw new BadRequestException("Google ID token is required");
        }
        const WEB_CLIENT_IDS = this.configService.get<string>("WEB_CLIENT_IDS") as string;
        const audience = WEB_CLIENT_IDS.includes(",")
            ? WEB_CLIENT_IDS.split(",").map((id) => id.trim()).filter(Boolean)
            : WEB_CLIENT_IDS;
        let ticket;
        try {
            ticket = await this.client.verifyIdToken({
                idToken,
                audience,
            });
        } catch (error) {
            throw new BadRequestException(
                (error as Error).message || "Invalid Google ID token",
            );
        }
        const payload = ticket.getPayload();
        if (!payload?.email_verified) {
            throw new BadRequestException("Email is not verified");
        }
        return payload;
    }



    async LoginWithGmail({ idToken }:{ idToken:string }, issuer:string):Promise<iLoginWithGmailResponse>{
        const { name, email, picture } = await this.verifyGoogleAccount(idToken);
        const existAccount = await this.userRepository.findOne({
            filter: { email:email as string }, 
        });
        let user = existAccount;
        if (existAccount) {
            if (existAccount.provider !== ProviderEnum.GOOGLE) {
                throw new ConflictException("invalid account provider");
            }
            if (!existAccount.image && picture) {
                existAccount.image = picture;
                await existAccount.save();
            }
        } else {
            const cleanName = (name || "Google User").trim();
            const parts = cleanName.split(/\s+/).filter(Boolean);
            let firstName = parts[0] || "Google";
            let lastName = parts.slice(1).join(" ") || "User";
            if (firstName.length < 2) firstName = `${firstName}_`;
            if (lastName.length < 2) lastName = `${lastName}_`;
            user = await this.userRepository.createOne({      
                data: {firstName,lastName,email,confirmEmail: new Date(),provider: ProviderEnum.GOOGLE,image: picture}
            });
        }
        if (!user) {
            throw new NotFoundException("Failed to create or retrieve user");
        }
        return {status:201, data:await this.tokenService.createLoginCredentials({ user, issuer })};
    };



    async sendEmailOtp ({email,subject,expiresIn=120,maxTrails=3, blockInSeconds=300,title}:{email:string, subject:EmailSubjectEnum ,expiresIn?:number ,maxTrails?:number, blockInSeconds?:number,title:string}) {
        const existOTP_TTL = await this.cacheService.ttl({ key: this.emailsService.userEmailKey({ email, subject }) })
        if (existOTP_TTL > 0) {
            throw new ConflictException(`Sorry we cannot create new otp while existing one is still valid, please wait for ${existOTP_TTL} seconds`)
        }
        const oldTrails = await this.cacheService.get({ key: this.emailsService.userEmailTrailsKey({ email, subject }) }) ?? 0
        if (oldTrails >= maxTrails) {
            throw new ConflictException(`Maximum resend attempts reached`)
        }
        const code = createOtp();
        await this.cacheService.set({
            key: this.emailsService.userEmailKey({ email, subject}),
            value: await this.securityService.hash(code.toString()),
            ttl: expiresIn
        })
        const currentTrails = await this.cacheService.incrBy({ key: this.emailsService.userEmailTrailsKey({ email, subject }) })
        if(currentTrails === 3){
            await this.cacheService.expire({ key: this.emailsService.userEmailTrailsKey({ email, subject }), ttl: blockInSeconds })
        }
        emailEvent.emit("sendEmail", ()=>{
            this.emailsService.sendEmail({ to:[email], subject, html: this.emailsService.verifyEmailTemplate({ subject, title, code }) });
        })
    }



    async signup ({ email, password, phone, username }:SignupDto):Promise<IUser>  {
        const duplicatedAccount = await this.userRepository.findOne({
            filter: { email },
            options: { select: "email" }
        })
        if (duplicatedAccount) throw new ConflictException("Email already exists")
        const account = await this.userRepository.createOne({
            data: { email, password, phone, username }
        })
        await this.sendEmailOtp({email,subject:EmailSubjectEnum.CONFIRM_EMAIL,title:EmailSubjectEnum.CONFIRM_EMAIL})
        return account
    }



    async confirmEmail ({ otp, email }:ConfirmEmailDto):Promise<void> {
        const account = await this.userRepository.findOne({
            filter: { email, provider: ProviderEnum.SYSTEM, confirmEmail: { $exists: false } },
            options:{lean:false}
        })
        if (!account) throw new NotFoundException("Invalid account")
        const hashOtp = await this.cacheService.get({ key: this.emailsService.userEmailKey({ email, subject: EmailSubjectEnum.CONFIRM_EMAIL }) })
        if (!hashOtp || !await this.securityService.compare(otp, hashOtp)) {
            throw new ConflictException("Invalid OTP")
        }
        account.confirmEmail = new Date() as unknown as string
        await account.save()
        await this.cacheService.del({
            key: [
                this.emailsService.userEmailKey({ email, subject: EmailSubjectEnum.CONFIRM_EMAIL }),
                this.emailsService.userEmailTrailsKey({ email, subject: EmailSubjectEnum.CONFIRM_EMAIL }),
            ],
        })
        return
    }



    async resendConfirmEmail ({ email }:ResendConfirmEmailDto):Promise<void> {
        const account = await this.userRepository.findOne({
            filter: { email, provider: ProviderEnum.SYSTEM, confirmEmail: { $exists: false } }
        })
        if (!account) throw new NotFoundException("Invalid account")
        await this.sendEmailOtp({email,subject:EmailSubjectEnum.CONFIRM_EMAIL,title:EmailSubjectEnum.CONFIRM_EMAIL})
        return
    }



    async login({ email, password, fcm }: LoginDto, issuer: string): Promise<ILoginResponse> {
        const account = await this.userRepository.findOne({
            filter: { email, provider: ProviderEnum.SYSTEM, confirmEmail: { $exists: true } }
        });
        if (!account?.password) {
            throw new UnauthorizedException("Invalid email or password");
        }
        const match = await this.securityService.compare(password, account.password);
        if (!match) {
            throw new UnauthorizedException("Invalid email or password");
        }
        if (fcm) {
            await this.tokenService.addFcmToken({ userId: account._id, fcm });
        }
        return await this.tokenService.createLoginCredentials({ user: account, issuer });
    }

    async forgotPassword({ email }: ForgotPasswordDto): Promise<void> {
        const account = await this.userRepository.findOne({
            filter: { email, provider: ProviderEnum.SYSTEM, confirmEmail: { $exists: true } },
        });
        if (!account) {
            throw new NotFoundException("Invalid account");
        }
        await this.sendEmailOtp({
            email,
            subject: EmailSubjectEnum.FORGOT_PASSWORD,
            title: "Reset Your Password",
        });
    }

    async verifyForgotPassword({ email, otp }: VerifyForgotPasswordDto): Promise<void> {
        const account = await this.userRepository.findOne({
            filter: { email, provider: ProviderEnum.SYSTEM },
        });
        if (!account) {
            throw new NotFoundException("Invalid account");
        }
        const hashOtp = await this.cacheService.get({
            key: this.emailsService.userEmailKey({ email, subject: EmailSubjectEnum.FORGOT_PASSWORD }),
        });
        if (!hashOtp || !(await this.securityService.compare(otp, hashOtp))) {
            throw new BadRequestException("Invalid or expired OTP");
        }
    }

    async resetPassword({ email, otp, password }: ResetPasswordDto): Promise<void> {
        const account = await this.userRepository.findOne({
            filter: { email, provider: ProviderEnum.SYSTEM },
            options: { lean: false },
        });
        if (!account) {
            throw new NotFoundException("Invalid account");
        }
        const otpKey = this.emailsService.userEmailKey({ email, subject: EmailSubjectEnum.FORGOT_PASSWORD });
        const hashOtp = await this.cacheService.get({ key: otpKey });
        if (!hashOtp || !(await this.securityService.compare(otp, hashOtp))) {
            throw new BadRequestException("Invalid or expired OTP");
        }
        account.password = password;
        account.changeCredentialsTime = new Date();
        await account.save();

        await this.cacheService.del({
            key: [
                otpKey,
                this.emailsService.userEmailTrailsKey({ email, subject: EmailSubjectEnum.FORGOT_PASSWORD }),
            ],
        });
        await this.tokenService.revokeAllSessions({ userId: account._id });
    }



}



