import { SetMetadata } from "@nestjs/common";
import { RoleEnum } from "../enum/user.enum.js";

export const roleName = "Roles";

export const Role = (role: RoleEnum | RoleEnum[] = RoleEnum.USER) => {
    const roles = Array.isArray(role) ? role : [role];
    return SetMetadata(roleName, roles);
};

export const Roles = (...roles: RoleEnum[]) => {
    return SetMetadata(roleName, roles.length ? roles : [RoleEnum.USER]);
};