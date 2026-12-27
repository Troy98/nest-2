import { Injectable, NestInterceptor, ExecutionContext, CallHandler, BadRequestException, mixin } from "@nestjs/common";
import { Observable } from "rxjs";
import { processMulterUpload } from "../utils/multer/local.multer.js";

export const MulterInterceptor = ({ customPath = "general", isRequired = true, validation = [] }: { customPath?: string, isRequired?: boolean, validation: string[] }) => {
    @Injectable()
    class LocalMulterInterceptor implements NestInterceptor {
        async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
            try {
                await processMulterUpload({ req: context.switchToHttp().getRequest(), customPath, validation, isRequired });
            } catch (error: any) {
                throw new BadRequestException(error.message);
            }
            return next.handle().pipe();
        }
    }
    return mixin(LocalMulterInterceptor)
};
