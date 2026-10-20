import { IsString, IsNotEmpty, IsDateString, IsEmail } from 'class-validator';


export class CreateAuthDto {
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @IsString()
    @IsNotEmpty()
    role?: string;

    @IsString()
    @IsNotEmpty()
    password!: string;
}

export class LoginAuthDto {
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @IsString()
    @IsNotEmpty()
    password!: string;
}

export class SignUpDto{
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @IsString()
    @IsNotEmpty()
    password!: string;
}