export class CreateSubscriptionDto {}
import {
  IsString,
  IsOptional,
  IsNumber,
  IsPositive,
  IsIn,
  IsUrl,
} from 'class-validator';

export class ActivateSubscriptionDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  businessId?: string;

  @IsString()
  planId: string;

  @IsOptional()
  @IsString()
  planTier?: string;

  @IsOptional()
  @IsString()
  planFamily?: string;

  @IsOptional()
  @IsString()
  businessType?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  amount?: number;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsNumber()
  @IsPositive()
  durationDays: number;

  @IsOptional()
  @IsIn(['immediate', 'renew'])
  mode?: string;
}

import {
  IsString,
  IsOptional,
  IsNumber,
  IsPositive,
} from 'class-validator';

export class SyncSubscriptionDto {
  @IsString()
  planId: string;

  @IsOptional()
  @IsString()
  planTier?: string;

  @IsOptional()
  @IsString()
  planFamily?: string;

  @IsOptional()
  @IsString()
  businessType?: string;

  @IsString()
  startDate: string;

  @IsString()
  endDate: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  amount?: number;

  @IsOptional()
  @IsString()
  receiptUrl?: string;
}

import { IsOptional, IsString } from 'class-validator';

export class SubscriptionActionDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  businessId?: string;
}