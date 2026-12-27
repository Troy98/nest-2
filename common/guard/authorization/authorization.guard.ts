import {CanActivate,ExecutionContext, ForbiddenException,Injectable,UnauthorizedException} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RoleEnum } from "../../enum/user.enum.js";
import { IAuth } from "../../interface/auth.interface.js";
import { roleName } from "../../decorators/role.decorator.js";

@Injectable()
export class AuthorizationGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
    ) {}
    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<RoleEnum | RoleEnum[]>(
            roleName,
            [context.getHandler(), context.getClass()],
        );
        const req = context.switchToHttp().getRequest<IAuth>();
        if (!req.user) {
            throw new UnauthorizedException("Unauthorized Account");
        }
        if (requiredRoles === undefined) {
            return true;
        }
        const allowedRoles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
        if (!allowedRoles.includes(req.user.role)) {
            throw new ForbiddenException("Access Denied");
        }
        return true;
    }
}
