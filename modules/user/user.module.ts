import { MiddlewareConsumer, Module } from '@nestjs/common';
import { UserController } from './user.controller.js';
import { userService } from './user.service.js';
import { CloudModule } from '../../common/module/cloud.module.js';

@Module({
  imports: [CloudModule],
  controllers: [UserController],
  providers: [userService],
})
export class UserModule {
  configure(consumer: MiddlewareConsumer) {
  }
}
