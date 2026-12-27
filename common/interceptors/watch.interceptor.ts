import { Injectable, NestInterceptor, ExecutionContext, CallHandler, HttpException, UseInterceptors } from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { catchError, tap, timeout } from 'rxjs/operators';

@Injectable()
export class WatchInterceptor implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        console.log('Before...');

        const now = Date.now();
        return next
            .handle()
            .pipe(
                timeout(5000),
                catchError(err => throwError(() => {
                    if (err.message === 'Timeout has occurred') {
                        err.status = 429;
                    }
                    throw new HttpException(err.message, err.status);
                })),
                tap(() => console.log(`After... ${Date.now() - now}ms`)),
            );
    }
}


