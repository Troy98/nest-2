import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.js';
import { AuthenticationService } from './authentication.service.js';
import { EmailsService } from '../../common/service/email.service.js';
import { OAuth2Client } from 'google-auth-library';

@Module({
  imports: [],
  controllers: [AuthenticationController],
  providers: [AuthenticationService, EmailsService, OAuth2Client],
})
export class AuthenticationModule {}
