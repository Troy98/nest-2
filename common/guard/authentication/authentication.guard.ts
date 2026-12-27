import {CanActivate,ExecutionContext,Injectable,UnauthorizedException} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { TokenService } from "../../service/token.service.js";
import { IAuth } from "../../interface/auth.interface.js";
import { TokenTypeEnum } from "../../enum/security.enum.js";
import { tokenTypeName } from "../../decorators/token.decorator.js";

@Injectable()
export class AuthenticationGuard implements CanActivate {
    constructor(
        private readonly tokenService: TokenService,
        private readonly reflector: Reflector,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        try {
            const tokenType =this.reflector.getAllAndOverride<TokenTypeEnum>(tokenTypeName,[context.getHandler(), context.getClass()],);
            const ctxTypeValue = context.getType();
            let req!: IAuth;
            let authorization!: string;
            switch (ctxTypeValue) {
                case "http":
                    req = context.switchToHttp().getRequest<IAuth>();
                    authorization = req.headers.authorization as string;
                    break;
                default:
                    throw new UnauthorizedException();
            }
            if (!authorization) {
                throw new UnauthorizedException("Unauthorized Account");
            }
            const { user, payload } =await this.tokenService.decodeToken({authorization,tokenType: tokenType ?? TokenTypeEnum.ACCESS,});
            req.user = user;
            req.payload = payload;
            return true;
        } catch (error) {
            if (error instanceof UnauthorizedException) {
                throw error;
            }
            throw new UnauthorizedException("Invalid or expired token");
        }
    }
}
