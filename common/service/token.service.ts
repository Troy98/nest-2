import mongoose from "mongoose"
import { UserRepository } from "../repository/user.repository.js";
import { CacheService } from "./cache.service.js";
import jwt,{ JwtPayload, Secret, SignOptions } from "jsonwebtoken";
import { ConfigService } from "@nestjs/config";
import { RoleEnum, UserStatusEnum } from "../enum/user.enum.js";
import { TokenTypeEnum } from "../enum/security.enum.js";
import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { toObjectId } from "../utils/objectId.js";
import { HUser } from "../../model/user.model.js";
import { randomUUID } from "crypto";
import { JwtService } from "@nestjs/jwt";


type UserIdType = mongoose.Types.ObjectId | string
export type JwtPayloadType = JwtPayload & {
    sub: string;
    aud: number[];
    jti: string;
    iat: number
}

@Injectable()
export class TokenService {
    private readonly ACCESS_ADMIN_TOKEN_SIGNATURE: string;
    private readonly ACCESS_TOKEN_EXPIRES_IN: number;
    private readonly ACCESS_USER_TOKEN_SIGNATURE: string;
    private readonly REFRESH_ADMIN_TOKEN_SIGNATURE: string;
    private readonly REFRESH_TOKEN_EXPIRES_IN: number;
    private readonly REFRESH_USER_TOKEN_SIGNATURE: string;

    constructor(
    private readonly userRepository: UserRepository,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService,
    private readonly jwtService : JwtService,
    ) {
        this.ACCESS_ADMIN_TOKEN_SIGNATURE =this.configService.get<string>("ACCESS_ADMIN_TOKEN_SIGNATURE") as string;
        this.ACCESS_TOKEN_EXPIRES_IN = Number(this.configService.get<string>("ACCESS_TOKEN_EXPIRES_IN") as string,);
        this.ACCESS_USER_TOKEN_SIGNATURE = this.configService.get<string>("ACCESS_USER_TOKEN_SIGNATURE") as string;
        this.REFRESH_ADMIN_TOKEN_SIGNATURE = this.configService.get<string>("REFRESH_ADMIN_TOKEN_SIGNATURE") as string;
        this.REFRESH_TOKEN_EXPIRES_IN = Number(this.configService.get<string>("REFRESH_TOKEN_EXPIRES_IN") as string,);
        this.REFRESH_USER_TOKEN_SIGNATURE = this.configService.get<string>("REFRESH_USER_TOKEN_SIGNATURE") as string;
    }
    
    userBaseKey ({ userId }:{userId:UserIdType}) : string  {
        return `User::${userId.toString()}`
    }
    
    
    userBaseRevokeTokenKey ({ userId }:{userId:UserIdType}) : string {
        return `${this.userBaseKey({ userId })}::Revoke_Token`
    }
    
    userRevokeTokenKey ({ userId, jti }:{userId:UserIdType , jti:string}) : string {
        return `${this.userBaseRevokeTokenKey({ userId })}::${jti}`
    }

    userFcmKey ({ userId }:{userId:UserIdType}) : string {
        return `${this.userBaseKey({ userId })}::FCM`
    }
    
    
    async createToken ({
        payload,
        options,
        secret = this.ACCESS_USER_TOKEN_SIGNATURE
    }:{
        payload: string | Buffer | object,
        secret: Secret,
        options?: SignOptions,
    }):Promise<string>  {
        return await this.jwtService.signAsync(payload as JwtPayloadType,{ secret, ...options})
    }
    
    
    async verifyToken ({
        token = "",
        secret = this.ACCESS_USER_TOKEN_SIGNATURE
    }:{
        token: string,
        secret: Secret,
    }):Promise<JwtPayloadType>  {
        return await this.jwtService.verifyAsync(token, {secret}) as JwtPayloadType
    }
    
    
    async getTokenSignatures ({ role = RoleEnum.USER }:{role:RoleEnum}):Promise<{ accessSignature: string, refreshSignature: string}> {
        let signatures:{ accessSignature: string, refreshSignature: string };
        switch (role) {
            case RoleEnum.ADMIN:
                signatures = { accessSignature: this.ACCESS_ADMIN_TOKEN_SIGNATURE, refreshSignature: this.REFRESH_ADMIN_TOKEN_SIGNATURE }
                break;
            default:
                signatures = { accessSignature: this.ACCESS_USER_TOKEN_SIGNATURE, refreshSignature: this.REFRESH_USER_TOKEN_SIGNATURE }
                break;
        }
        return signatures
    }
    
    
    
    async getSignature ({ tokenType = TokenTypeEnum.ACCESS  , role = RoleEnum.USER} :{ tokenType:TokenTypeEnum, role?:RoleEnum}):Promise<string>  {
        const signatures = await this.getTokenSignatures({ role })
        return tokenType == TokenTypeEnum.ACCESS ? signatures.accessSignature : signatures.refreshSignature
    }
    
    
    async decodeToken ({authorization = "", tokenType = TokenTypeEnum.ACCESS}:{authorization:string,tokenType?:TokenTypeEnum}):Promise<{user:HUser,payload:JwtPayloadType}>  {
        const rawToken = authorization.startsWith("Bearer ")
            ? authorization.slice(7).trim()
            : authorization.trim();
        if (!rawToken) {
            throw new UnauthorizedException("Unauthorized Account");
        }

        const decoded = jwt.decode(rawToken) as JwtPayloadType
        if (!decoded?.aud?.length) { 
            throw new UnauthorizedException("invalid token")
        }
    
        const payload = await this.verifyToken({ token: rawToken , secret: await this.getSignature({ tokenType , role: decoded.aud[0] as unknown as RoleEnum }) })
        if (!payload?.sub) {
            throw new UnauthorizedException("missing token payload")
        }
    
        if(await this.cacheService.exist({key:this.userRevokeTokenKey({ userId: payload.sub, jti: payload.jti })})) {
            throw new UnauthorizedException("expired login credentials")
        } 
    
        const user = await this.userRepository.findById({
            id: toObjectId(payload.sub)
        })
        if (!user) {
            throw new UnauthorizedException("Invalid user")
        }

        if (user.status !== UserStatusEnum.ACTIVE) {
            throw new UnauthorizedException("Account is inactive or deleted");
        }
    
        if ((user.changeCredentialsTime?.getTime() ?? 0) > payload.iat * 1000) {
            throw new UnauthorizedException("Expired login credentials");
        }
    
        return { user, payload }
    }
    
    
    async createLoginCredentials ({user,issuer}:{user:HUser,issuer:string}):Promise<{ access_token:string, refresh_token:string}>  {
        const { accessSignature, refreshSignature } = await this.getTokenSignatures({ role:user.role })
        const jwtid = randomUUID()
        const access_token = await this.createToken({
            payload:{sub:user._id},
            secret: accessSignature,
            options: {
                issuer,
                audience: [user.role as unknown as string],
                expiresIn: this.ACCESS_TOKEN_EXPIRES_IN,
                jwtid
            }
        })
    
        const refresh_token = await this.createToken({
            payload:{sub:user._id},
            secret: refreshSignature,
            options: {
                issuer,
                audience: [user.role as unknown as string],
                expiresIn: this.REFRESH_TOKEN_EXPIRES_IN,
                jwtid
            }
        })
        return { access_token, refresh_token }
    }
    
    async createRevokeToken ({ payload, user }:{ payload:JwtPayloadType, user:HUser })  {
        const consumedTime = Math.ceil(Date.now() / 1000) - payload.iat;
        const revokeTtl = this.REFRESH_TOKEN_EXPIRES_IN - consumedTime;
        if (revokeTtl > 0) {
            const key = this.userRevokeTokenKey({userId: user._id, jti: payload.jti});
            await this.cacheService.set({key, value: payload.jti, ttl: revokeTtl});
        }
        return;
    };

    async revokeAllSessions ({ userId }:{ userId: UserIdType }) {
        const revokeKeys = await this.cacheService.keys({
            prefix: this.userBaseRevokeTokenKey({ userId }),
        });
        if (revokeKeys.length) {
            await this.cacheService.del({ key: revokeKeys });
        }
        await this.cacheService.del({ key: this.userFcmKey({ userId }) });
    };

    async addFcmToken ({ userId, fcm }:{ userId: UserIdType, fcm?: string }) {
        if (fcm?.trim()) {
            await this.cacheService.sAdd({ key: this.userFcmKey({ userId }), value: fcm.trim() });
        }
    };

    async removeFcmToken ({ userId, fcm }:{ userId: UserIdType, fcm?: string }) {
        if (fcm?.trim()) {
            await this.cacheService.sRem({ key: this.userFcmKey({ userId }), value: fcm.trim() });
        }
    };
}

