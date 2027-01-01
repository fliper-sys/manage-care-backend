import {
  IsBoolean,
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class MarketerLoginDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(1) @MaxLength(200) password!: string;
}

export class CreateMarketerDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(1) @MaxLength(200) fullName!: string;
  @IsOptional() @IsString() @MaxLength(50) phoneNumber?: string;
  @IsString() @MinLength(6) @MaxLength(200) password!: string;
  @IsOptional() @IsNumber() @Min(0) commissionRateOverride?: number;
}

export class UpdateMarketerDto {
  @IsOptional() @IsString() @MaxLength(200) fullName?: string;
  @IsOptional() @IsString() @MaxLength(50) phoneNumber?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  /** A number sets the override; null clears it. */
  @IsOptional() commissionRateOverride?: number | null;
}

export class SetPasswordDto {
  @IsString() @MinLength(6) @MaxLength(200) newPassword!: string;
}

export class ChangePasswordDto {
  @IsString() @MaxLength(200) currentPassword!: string;
  @IsString() @MinLength(6) @MaxLength(200) newPassword!: string;
}

export class AdjustBalanceDto {
  @IsNumber() amount!: number;
  @IsOptional() @IsBoolean() addToLifetimeCommission?: boolean;
}

export class ApproveReferralDto {
  @IsNumber() @Min(0) commissionAmount!: number;
}

export class RejectReferralDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class CreditRewardDto {
  @IsString() userId!: string;
  @IsOptional() @IsString() businessId?: string;
  @IsString() planId!: string;
  @IsNumber() @Min(0) amount!: number;
  @IsOptional() @IsString() marketerEmail?: string;
  @IsOptional() @IsString() userEmail?: string;
  @IsOptional() @IsString() businessName?: string;
  @IsOptional() @IsString() requestId?: string;
  @IsOptional() @IsString() transactionId?: string;
  @IsOptional() @IsString() approvedAt?: string;
  @IsOptional() @IsString() approvedBy?: string;
}

export class RewardConfigDto {
  @IsNumber() monthlyTargetSubscriptions!: number;
  @IsNumber() targetBonusAmount!: number;
  @IsNumber() rank1BonusAmount!: number;
  @IsNumber() rank2BonusAmount!: number;
  @IsNumber() rank3BonusAmount!: number;
  @IsNumber() subscriptionCommissionRate!: number;
  @IsNumber() expiryWarningDays!: number;
}

export class RegisterReferredUserDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(6) @MaxLength(200) password!: string;
  @IsString() @MinLength(1) @MaxLength(200) fullName!: string;
  @IsOptional() @IsString() @MaxLength(50) phoneNumber?: string;
}

export class RegisterReferredBusinessDto {
  @IsString() userId!: string;
  @IsString() @MinLength(1) @MaxLength(200) businessName!: string;
  @IsString() @MinLength(1) @MaxLength(100) businessType!: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() @MaxLength(50) businessClass?: string;
  @IsOptional() settings?: Record<string, unknown>;
}
