import { Global, Module } from "@nestjs/common";
import { UserModel } from "../../model/user.model.js";
import { UserRepository } from "../repository/user.repository.js";
import { SecurityModule } from "./security.module.js";
import { ConfigService } from "@nestjs/config";
import { createClient } from "redis";
import { CacheService } from "../service/cache.service.js";
import { TokenService } from "../service/token.service.js";
import { JwtService } from "@nestjs/jwt";

@Global()
@Module({
    imports: [
        UserModel,
        SecurityModule,
    ],
    providers: [
        {
            provide: "REDIS_CLIENT",
            inject: [ConfigService],
            useFactory: async (configService: ConfigService) => {
                const client = createClient({
                    url: configService.get<string>("REDIS_URI"),
                });
                client.on("error", (err) =>
                    console.error("Redis Client Error", err)
                );
                await client.connect();
                console.log("Redis connected");
                return client;
            },
        },
        CacheService,
        TokenService,
        JwtService,
        UserRepository,
    ],
    exports: [
        "REDIS_CLIENT",
        CacheService,
        TokenService,
        JwtService,
        UserRepository,
        SecurityModule,
    ],
})
export class SharedAuthModule {
    constructor(){}
}
