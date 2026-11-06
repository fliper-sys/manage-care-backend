import {
  IsString,
  IsOptional,
  IsBoolean,
  IsEmail,
  IsNumber,
  IsArray,
  IsObject,
  IsDateString,
  IsInt,
  Min,
  MinLength,
  IsIn,
  ValidateNested,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';

// ─── User ─────────────────────────────────────────────

export class UpdateAdminUserDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  full_name?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  phone_number?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

// ─── Business ─────────────────────────────────────────

export class UpdateAdminBusinessDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  businessName?: string;

  @IsOptional()
  @IsString()
  businessType?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  ownerName?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  businessClass?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxWorkers?: number;

  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  subscriptionTier?: string;

  @IsOptional()
  @IsString()
  subscriptionPlan?: string;

  @IsOptional()
  @IsDateString()
  subscriptionStartDate?: string;

  @IsOptional()
  @IsDateString()
  subscriptionEndDate?: string;

  @IsOptional()
  @IsBoolean()
  isSubscriptionActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isRestricted?: boolean;

  @IsOptional()
  @IsString()
  restrictionStatus?: string;

  @IsOptional()
  @IsString()
  restrictionReason?: string;
}

export class BusinessRestrictionDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toLowerCase() === 'true' : Boolean(value),
  )
  @IsBoolean()
  restricted!: boolean;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class DeleteRecordDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

// ─── Subscription ────────────────────────────────────

export class GrantSubscriptionDto {
  @IsOptional()
  @IsString()
  businessName?: string;

  @IsString()
  tier!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  durationDays!: number;

  @IsOptional()
  @IsString()
  source?: string;
}

export class ApproveSubscriptionDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  durationDays!: number;
}

export class DeclineSubscriptionDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ApprovePaymentTransactionDto {
  @IsString()
  planId!: string;

  @IsOptional()
  @IsString()
  planTier?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  durationDays!: number;
}

// ─── Notifications ───────────────────────────────────

export class BroadcastNotificationDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  @MinLength(1)
  body!: string;

  @IsArray()
  @IsString({ each: true })
  userIds!: string[];

  @IsOptional()
  @IsString()
  type?: string;
}

// ─── Emails ──────────────────────────────────────────

export class CreateAdminEmailDto {
  @IsString()
  subject!: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsArray()
  @IsEmail({}, { each: true })
  recipients!: string[];
}

export class UpdateAdminEmailDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sentCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  failedCount?: number;

  @IsOptional()
  @IsArray()
  failedRecipients?: any[];
}

// ─── Internal workers ────────────────────────────────

export class CreateInternalWorkerDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  role!: string;

  @IsOptional()
  @IsString()
  roleKey?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}

export class UpdateInternalWorkerDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  role?: string;

  @IsOptional()
  @IsString()
  roleKey?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}

export class ChangeInternalWorkerPasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

// ─── Company expenses ─────────────────────────────────

export class CreateCompanyExpenseDto {
  @IsString()
  title!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;
}

export class AdminDateFilterDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

// ─── Work items ──────────────────────────────────────

export class CreateAdminWorkItemDto {
  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsOptional()
  @IsString()
  assignedTo?: string;

  @IsOptional()
  @IsString()
  assignedToWorkerId?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsIn(['urgent', 'high', 'normal', 'low'])
  priority?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  toolingCost?: number | null;
}

export class UpdateAdminWorkItemDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  assignedTo?: string;

  @IsOptional()
  @IsString()
  assignedToWorkerId?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  toolingCost?: number | null;
}

export class WorkerWorkItemStatusDto {
  @IsIn(['review'])
  status!: string;
}

// ─── Settings ────────────────────────────────────────

export class UpdateAdminSettingsDto {
  @IsObject()
  settings!: Record<string, any>;
}