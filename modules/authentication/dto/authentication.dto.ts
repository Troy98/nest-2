import { Type } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsNumber, IsOptional, IsPhoneNumber, IsPositive, IsString, IsStrongPassword, Length, Matches, Max, Min, ValidateIf } from 'class-validator';
import { IsMatch } from '../../../common/decorators/match.decorator.js';





export class SignupQueryDto {
    @Type(() => Number)
    @Min(1)
    @IsPositive()
    @IsOptional()
    page?: number;

    @Type(() => Number)
    @Min(1)
    @IsPositive()
    @IsOptional()
    limit?: number
}


export class ResendConfirmEmailDto{
    @IsEmail()
    email:string
}

export class ConfirmEmailDto extends ResendConfirmEmailDto {
    @Matches(/^\d{6}$/)
    otp: string;
}


export class LoginDto extends ResendConfirmEmailDto {
    @IsStrongPassword({ minUppercase: 1 }, { message: "password not strong enough!" })
    password: string;

    @IsString()
    @IsOptional()
    fcm?: string;
}

export class ForgotPasswordDto extends ResendConfirmEmailDto {}

export class VerifyForgotPasswordDto extends ConfirmEmailDto {}

export class ResetPasswordDto extends ConfirmEmailDto {
    @IsStrongPassword({ minUppercase: 1 }, { message: "password not strong enough!" })
    password: string;

    @ValidateIf((value) => Boolean(value.password))
    @IsMatch("password", { message: "pass not the same as confirm pass" })
    confirmPassword: string;
}


export class SignupDto extends LoginDto {
    @Length(5, 52, { message: "username length must be greater than 5 and less than 53" })
    @IsNotEmpty()
    username: string;

    @Type(() => Number)
    @Max(150)
    @Min(18)
    @IsNumber()
    @IsOptional()
    age?: number;

    @IsPhoneNumber()
    @IsNotEmpty()
    phone: string;


    @ValidateIf((value) => {
        return value.password
    })

    @IsMatch("password", { message: "pass not the same as confirm pass" })
    confirmPassword: string;
}



