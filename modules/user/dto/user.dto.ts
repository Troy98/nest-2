import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  IsStrongPassword,
  Length,
  ValidateIf,
} from 'class-validator';
import { GenderEnum } from '../../../common/enum/user.enum.js';
import { LanguageEnum, LogoutEnum } from '../../../common/enum/security.enum.js';
import { IsMatch } from '../../../common/decorators/match.decorator.js';

export class UpdateProfileDto {
  @IsString()
  @Length(2, 25)
  @IsOptional()
  firstName?: string;

  @IsString()
  @Length(2, 25)
  @IsOptional()
  lastName?: string;

  @IsPhoneNumber()
  @IsOptional()
  phone?: string;

  @Type(() => Date)
  @IsDate()
  @IsOptional()
  DOB?: Date;

  @IsEnum(GenderEnum)
  @IsOptional()
  gender?: GenderEnum;

  @IsEnum(LanguageEnum)
  @IsOptional()
  lang?: LanguageEnum;
}

export class UpdatePasswordDto {
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @IsStrongPassword(
    { minUppercase: 1 },
    { message: 'password not strong enough!' },
  )
  password: string;

  @ValidateIf((value) => Boolean(value.password))
  @IsMatch('password', { message: 'pass not the same as confirm pass' })
  confirmPassword: string;
}

export class LogoutDto {
  @IsEnum(LogoutEnum)
  @IsOptional()
  flag?: LogoutEnum = LogoutEnum.DEVICE;

  @IsString()
  @IsOptional()
  fcm?: string;
}
