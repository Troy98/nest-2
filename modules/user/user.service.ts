import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
    UnauthorizedException,
} from "@nestjs/common";
import { HUser } from "../../model/user.model.js";
import { IFile } from "../../common/types/multer.types.js";
import { IUser } from "../../common/interface/user.interface.js";
import { CloudService } from "../../common/service/cloud.service.js";
import { SecurityService } from "../../common/module/security.service.js";
import { JwtPayloadType, TokenService } from "../../common/service/token.service.js";
import { UserRepository } from "../../common/repository/user.repository.js";
import { LogoutDto, UpdatePasswordDto, UpdateProfileDto } from "./dto/user.dto.js";
import { ProviderEnum, UserStatusEnum } from "../../common/enum/user.enum.js";
import { LogoutEnum } from "../../common/enum/security.enum.js";
import { toObjectId } from "../../common/utils/objectId.js";
import mongoose from "mongoose";

@Injectable()
export class userService {
    private readonly logger = new Logger(userService.name);

    constructor(
        private readonly cloudService: CloudService,
        private readonly securityService: SecurityService,
        private readonly tokenService: TokenService,
        private readonly userRepository: UserRepository,
    ) { }

    async getProfile(user: HUser): Promise<IUser> {
        const account = await this.userRepository.findById({ id: user._id });
        if (!account) {
            throw new NotFoundException("User account not found");
        }
        return account.toJSON();
    }

    async updateProfile(user: HUser, body: UpdateProfileDto): Promise<IUser> {
        if (body.firstName !== undefined) user.firstName = body.firstName;
        if (body.lastName !== undefined) user.lastName = body.lastName;
        if (body.phone !== undefined) user.phone = body.phone;
        if (body.DOB !== undefined) user.DOB = body.DOB;
        if (body.gender !== undefined) user.gender = body.gender;
        if (body.lang !== undefined) user.lang = body.lang;

        await user.save();
        return user.toJSON();
    }

    async updatePassword(user: HUser, body: UpdatePasswordDto): Promise<void> {
        if (user.provider !== ProviderEnum.SYSTEM || !user.password) {
            throw new BadRequestException("Password change is only available for system accounts");
        }
        const isCurrentMatch = await this.securityService.compare(body.currentPassword, user.password);
        if (!isCurrentMatch) {
            throw new UnauthorizedException("Current password is incorrect");
        }
        if (body.password === body.currentPassword) {
            throw new BadRequestException("New password must be different from current password");
        }
        user.password = body.password;
        user.changeCredentialsTime = new Date();
        await user.save();
        await this.tokenService.revokeAllSessions({ userId: user._id });
    }

    async profileImage(file: IFile, user: HUser): Promise<IUser> {
        const oldImage = user.image;
        const { Key } = await this.cloudService.uploadLargeAsset({
            file,
            path: `User/${user._id.toString()}/profile`,
        });
        const newKey = Key as string;

        user.image = newKey;
        try {
            await user.save();
        } catch (error) {
            try {
                await this.cloudService.deleteAsset({ Key: newKey });
            } catch (cleanupError) {
                this.logger.warn(`Failed to clean up orphaned S3 object ${newKey}: ${(cleanupError as Error).message}`);
            }
            throw error;
        }

        if (oldImage?.length && oldImage !== newKey) {
            try {
                await this.cloudService.deleteAsset({ Key: oldImage });
            } catch (deleteError) {
                this.logger.warn(`Failed to delete old S3 object ${oldImage}: ${(deleteError as Error).message}`);
            }
        }
        return user.toJSON();
    }

    async refreshToken(
        user: HUser,
        payload: JwtPayloadType,
        issuer: string,
    ): Promise<{ access_token: string; refresh_token: string }> {
        const credentials = await this.tokenService.createLoginCredentials({ user, issuer });
        await this.tokenService.createRevokeToken({ payload, user });
        return credentials;
    }

    async logout(
        user: HUser,
        payload: JwtPayloadType,
        { flag = LogoutEnum.DEVICE, fcm }: LogoutDto,
    ): Promise<void> {
        if (flag === LogoutEnum.ALL) {
            user.changeCredentialsTime = new Date();
            await user.save();
            await this.tokenService.revokeAllSessions({ userId: user._id });
            return;
        }
        await this.tokenService.createRevokeToken({ payload, user });
        if (fcm) {
            await this.tokenService.removeFcmToken({ userId: user._id, fcm });
        }
    }

    async freezeAccount(user: HUser): Promise<void> {
        user.status = UserStatusEnum.ARCHIVE;
        user.changeStatusAt = new Date();
        user.changeCredentialsTime = new Date();
        await user.save();
        await this.tokenService.revokeAllSessions({ userId: user._id });
    }

    async softDeleteAccount(user: HUser): Promise<void> {
        user.status = UserStatusEnum.DELETED;
        user.changeStatusAt = new Date();
        user.changeCredentialsTime = new Date();
        await user.save();
        await this.tokenService.revokeAllSessions({ userId: user._id });
    }

    async restoreAccount(userId: string): Promise<IUser> {
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            throw new BadRequestException("Invalid user ID");
        }
        const account = await this.userRepository.findOne({
            filter: { _id: toObjectId(userId), paranoid: false },
        });
        if (!account) {
            throw new NotFoundException("User account not found");
        }
        if (account.status === UserStatusEnum.ACTIVE) {
            throw new BadRequestException("User account is already active");
        }
        account.status = UserStatusEnum.ACTIVE;
        account.changeStatusAt = new Date();
        await account.save();
        return account.toJSON();
    }
}