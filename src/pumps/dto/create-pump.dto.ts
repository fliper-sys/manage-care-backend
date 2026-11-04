import {
    IsBoolean,
    IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePumpDto {
  @Type(() => Number)
  @IsNumber()
  pump_number: number;

  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsString()
  product_name?: string;

  @IsOptional()
  @IsString()
  product_unit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  product_price?: number;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  serial_number?: string;

  @IsOptional()
  @IsString()
  manufacturer?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  manufacture_year?: number;
}

export class UpdatePumpDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  pump_number?: number;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsString()
  product_name?: string;

  @IsOptional()
  @IsString()
  product_unit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  product_price?: number;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  serial_number?: string;

  @IsOptional()
  @IsString()
  manufacturer?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  manufacture_year?: number;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}


export class CreatePumpUploadDto {
  @IsUUID()
  pump_id: string;

  @IsOptional()
  @IsString()
  worker_id?: string;

  @IsOptional()
  @IsString()
  worker_name?: string;

  @IsOptional()
  @IsString()
  sale_id?: string;

  @IsOptional()
  @IsString()
  upload_fingerprint?: string;

  @IsOptional()
  @IsObject()
  cash_breakdown?: any;

  @IsOptional()
  @IsObject()
  discrepancy_notes?: any;

  [key: string]: any;
}

export class ReviewPumpUploadDto {
  @IsOptional()
  @IsObject()
  updates?: Record<string, any>;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  reviewed_by?: string;

  @IsOptional()
  @IsString()
  reviewed_by_name?: string;
}

    
export class DeclinePumpUploadDto {
  @IsOptional()
  @IsIn(['declined', 'faulty'])
  status?: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  reviewed_by?: string;

  @IsOptional()
  @IsString()
  reviewed_by_name?: string;
}

export class AdjustPumpUploadDto {
  @IsObject()
  updates: Record<string, any>;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  adjusted_by?: string;

  @IsOptional()
  @IsString()
  adjusted_by_name?: string;
}

export class DisputePumpUploadDto {
  @IsOptional()
  @IsString()
  disputed_by?: string;

  @IsOptional()
  @IsString()
  disputed_by_name?: string;

  @IsOptional()
  @IsString()
  dispute_reason?: string;
}

export class ResolvePumpDisputeDto {
  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  resolved_by?: string;

  @IsOptional()
  @IsString()
  resolved_by_name?: string;
}

export class CreateBankDepositDto {
  @IsString()
  depositor_name: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  @IsString()
  bank_name: string;

  @IsOptional()
  @IsString()
  deposit_date?: string;

  @IsOptional()
  @IsString()
  deposit_time?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  deposited_cash_entry?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  balance_cash_at_hand?: number;

  @IsOptional()
  @IsString()
  account_number?: string;

  @IsOptional()
  @IsString()
  account_name?: string;

  @IsOptional()
  @IsString()
  receipt_url?: string;

  @IsOptional()
  @IsString()
  recorded_by?: string;

  @IsOptional()
  @IsString()
  recorded_by_name?: string;
}

export class CreateAdminCashSubmissionDto {
  @IsString()
  receiver_name: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  @IsOptional()
  @IsString()
  submitted_by?: string;

  @IsOptional()
  @IsString()
  submitted_by_name?: string;

  @IsOptional()
  @IsString()
  submission_date?: string;

  @IsOptional()
  @IsString()
  submission_time?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CorrectCashSummaryDto {
  @Type(() => Number)
  @IsNumber()
  cash_income: number;

  @Type(() => Number)
  @IsNumber()
  pos_income: number;

  @Type(() => Number)
  @IsNumber()
  total_bank_deposits: number;

  @Type(() => Number)
  @IsNumber()
  total_admin_submissions: number;

  @Type(() => Number)
  @IsNumber()
  balance_cash_at_hand: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  corrected_by?: string;

  @IsOptional()
  @IsString()
  corrected_by_name?: string;
}