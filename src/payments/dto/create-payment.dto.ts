import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Min,
} from 'class-validator';

export class InitializeKoraPaymentDto {
  @IsString()
  reference: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsEmail()
  email: string;

  @IsString()
  fullName: string;

  @IsUrl({ require_tld: false })
  redirectUrl: string;

  @IsOptional()
  @IsString()
  planId?: string;

  @IsOptional()
  @IsString()
  businessId?: string;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsArray()
  channels?: string[];

  @IsOptional()
  @IsBoolean()
  recurringEnabled?: boolean;

  @IsOptional()
  @IsString()
  recurrenceInterval?: string;
}

export class CreatePaymentTransactionDto {
  @IsString()
  transactionId: string;

  @IsOptional()
  @IsString()
  businessId?: string;

  @IsOptional()
  @IsString()
  businessName?: string;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  method: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  businessCategory?: string;

  @IsOptional()
  @IsString()
  businessTier?: string;

  @IsOptional()
  @IsObject()
  processorResponse?: Record<string, unknown>;
}

export class VerifyKoraPaymentDto {
  @IsString()
  reference!: string;
}


export class VerifyFlutterwaveDto {
  @IsString()
  transactionId!: string;
}
