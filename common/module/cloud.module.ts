import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { S3Client } from "@aws-sdk/client-s3";
import { CloudService } from "../service/cloud.service.js";

@Module({
    providers: [
        {
            provide: S3Client,
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => {
                return new S3Client({
                    region: configService.get<string>("AWS_REGION"),
                    credentials: {
                        accessKeyId: configService.get<string>("AWS_ACCESS_KEY_ID")!,
                        secretAccessKey: configService.get<string>("AWS_ACCESS_SECRET_KEY")!,
                    },
                });
            },
        },
        CloudService,
    ],
    exports: [CloudService],
})
export class CloudModule {}