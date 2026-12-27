import { Body, Controller, HttpCode, Patch, Post, Req, Res, UsePipes, ValidationPipe } from "@nestjs/common";
import { AuthenticationService } from "./authentication.service.js";
import { ConfirmEmailDto, ForgotPasswordDto, LoginDto, ResendConfirmEmailDto, ResetPasswordDto, SignupDto, VerifyForgotPasswordDto } from "./dto/authentication.dto.js";
import { getIssuer } from "../../common/utils/issuer.js";
import { type Response, type Request } from "express";

@UsePipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: false,
}))
@Controller("auth")
export class AuthenticationController {
    constructor(private readonly authenticationService: AuthenticationService) { }


    @Post("loginWithGmail")
    async loginWithGmail(
        @Req() req: Request,
        @Body() body: any,
        @Res({ passthrough: true }) res: Response,
    ) {
        const { data, status } = await this.authenticationService.LoginWithGmail(body,getIssuer(req));
        res.status(status);
        return { data };
    }

    @Post("signup")
    async signup(
        @Body() body: SignupDto) {
        return await this.authenticationService.signup(body)
    }

    @HttpCode(204)
    @Patch("confirm-email")
        async confirmEmail(
        @Body() body: ConfirmEmailDto,
        ) {
        return await this.authenticationService.confirmEmail(body);
    }

    @Patch("resend-confirm-email")
        async resendConfirmEmail(
        @Body() body: ResendConfirmEmailDto,
        ) {
        return await this.authenticationService.resendConfirmEmail(body);
    }

    @HttpCode(200)
    @Post("login")
    async login(
        @Req() req: Request,
        @Body() body: LoginDto,
    ) {
        return await this.authenticationService.login(body, getIssuer(req));
    }

    @HttpCode(200)
    @Patch("forgot-password")
    async forgotPassword(
        @Body() body: ForgotPasswordDto,
    ) {
        await this.authenticationService.forgotPassword(body);
        return { message: "Password reset OTP sent successfully" };
    }

    @HttpCode(200)
    @Patch("verify-forgot-password")
    async verifyForgotPassword(
        @Body() body: VerifyForgotPasswordDto,
    ) {
        await this.authenticationService.verifyForgotPassword(body);
        return { message: "OTP verified successfully" };
    }

    @HttpCode(200)
    @Patch("reset-password")
    async resetPassword(
        @Body() body: ResetPasswordDto,
    ) {
        await this.authenticationService.resetPassword(body);
        return { message: "Password reset successfully" };
    }

}