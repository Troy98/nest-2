import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    ParseFilePipe,
    Patch,
    Post,
    Req,
    UploadedFile,
    UseInterceptors,
    UsePipes,
    ValidationPipe,
} from "@nestjs/common";
import { userService } from "./user.service.js";
import { User } from "../../common/decorators/user.decorator.js";
import { type HUser } from "../../model/user.model.js";
import { Auth } from "../../common/decorators/auth.decorator.js";
import { Token } from "../../common/decorators/token.decorator.js";
import { RoleEnum } from "../../common/enum/user.enum.js";
import { TokenTypeEnum } from "../../common/enum/security.enum.js";
import { type IAuth } from "../../common/interface/auth.interface.js";
import { getIssuer } from "../../common/utils/issuer.js";
import { FileInterceptor } from "@nestjs/platform-express";
import { fileValidation, localFileUpload } from "../../common/utils/multer/local.multer.js";
import { MulterInterceptor } from "../../common/interceptors/multer.interceptor.js";
import { StorageApproachEnum } from "../../common/enum/multer.enum.js";
import { LogoutDto, UpdatePasswordDto, UpdateProfileDto } from "./dto/user.dto.js";

@UsePipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
}))
@Controller("user")
export class UserController {
    constructor(private readonly userService: userService) { }

    @Auth([RoleEnum.USER, RoleEnum.ADMIN])
    @Get("profile")
    getProfile(@User() user: HUser) {
        return this.userService.getProfile(user);
    }

    @Auth([RoleEnum.USER, RoleEnum.ADMIN])
    @Patch("profile")
    updateProfile(
        @User() user: HUser,
        @Body() body: UpdateProfileDto,
    ) {
        return this.userService.updateProfile(user, body);
    }

    @Auth([RoleEnum.USER, RoleEnum.ADMIN])
    @HttpCode(200)
    @Patch("update-password")
    async updatePassword(
        @User() user: HUser,
        @Body() body: UpdatePasswordDto,
    ) {
        await this.userService.updatePassword(user, body);
        return { message: "Password updated successfully" };
    }

    @UseInterceptors(
        FileInterceptor(
            "attachment",
            localFileUpload({ maxFileSize: 5, storageApproach: StorageApproachEnum.MEMORY }),
        ),
        MulterInterceptor({
            customPath: "users",
            validation: fileValidation.image,
        }),
    )
    @Auth([RoleEnum.USER, RoleEnum.ADMIN])
    @Patch("profile-image")
    profileImage(
        @User() user: HUser,
        @UploadedFile(ParseFilePipe) file: Express.Multer.File,
    ) {
        return this.userService.profileImage(file, user);
    }

    @Token(TokenTypeEnum.REFRESH)
    @Auth([RoleEnum.USER, RoleEnum.ADMIN], TokenTypeEnum.REFRESH)
    @HttpCode(200)
    @Post("refresh-token")
    refreshToken(
        @Req() req: IAuth,
        @User() user: HUser,
    ) {
        return this.userService.refreshToken(user, req.payload, getIssuer(req));
    }

    @Token(TokenTypeEnum.ACCESS)
    @Auth([RoleEnum.USER, RoleEnum.ADMIN], TokenTypeEnum.ACCESS)
    @HttpCode(200)
    @Post("logout")
    async logout(
        @Req() req: IAuth,
        @User() user: HUser,
        @Body() body: LogoutDto,
    ) {
        await this.userService.logout(user, req.payload, body ?? {});
        return { message: "Logged out successfully" };
    }

    @Auth([RoleEnum.USER, RoleEnum.ADMIN])
    @HttpCode(200)
    @Delete("freeze-account")
    async freezeAccount(@User() user: HUser) {
        await this.userService.freezeAccount(user);
        return { message: "Account frozen successfully" };
    }

    @Auth([RoleEnum.USER, RoleEnum.ADMIN])
    @HttpCode(200)
    @Delete("soft-delete")
    async softDeleteAccount(@User() user: HUser) {
        await this.userService.softDeleteAccount(user);
        return { message: "Account deleted successfully" };
    }

    @Auth(RoleEnum.ADMIN)
    @Patch(":userId/restore")
    restoreAccount(@Param("userId") userId: string) {
        return this.userService.restoreAccount(userId);
    }
}