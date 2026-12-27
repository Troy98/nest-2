import { applyDecorators, SetMetadata, UseGuards } from "@nestjs/common";
import { tokenTypeName } from "./token.decorator.js";
import { roleName } from "./role.decorator.js";
import { AuthenticationGuard } from "../guard/authentication/authentication.guard.js";
import { AuthorizationGuard } from "../guard/authorization/authorization.guard.js";
import { TokenTypeEnum } from "../enum/security.enum.js";
import { RoleEnum } from "../enum/user.enum.js";

export const Auth = (
    role: RoleEnum | RoleEnum[] = [RoleEnum.USER, RoleEnum.ADMIN],
    tokenType: TokenTypeEnum = TokenTypeEnum.ACCESS,
) => {
    const roles = Array.isArray(role) ? role : [role];
    return applyDecorators(
        SetMetadata(tokenTypeName, tokenType),
        SetMetadata(roleName, roles),
        UseGuards(AuthenticationGuard, AuthorizationGuard),
    );
};