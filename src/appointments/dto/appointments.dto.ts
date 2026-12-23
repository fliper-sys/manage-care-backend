import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'no-show',
] as const;

export class CreateServiceItemDto {
  @IsString() @MaxLength(255) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @Type(() => Number) @IsNumber() @Min(0) price!: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  duration_minutes?: number;
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsString() @MaxLength(2000) image_url?: string;
  @IsOptional() @IsBoolean() is_active?: boolean;
}

export class UpdateServiceItemDto {
  @IsOptional() @IsString() @MaxLength(255) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) price?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  duration_minutes?: number;
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsString() @MaxLength(2000) image_url?: string;
  @IsOptional() @IsBoolean() is_active?: boolean;
}

export class CreateStaffDto {
  @IsString() @MaxLength(255) name!: string;
  @IsOptional() @IsString() @MaxLength(255) email?: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsString() @MaxLength(100) specialization?: string;
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  service_ids?: string[];
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  commission_percentage?: number;
  @IsOptional() @IsBoolean() is_active?: boolean;
}

export class UpdateStaffDto {
  @IsOptional() @IsString() @MaxLength(255) name?: string;
  @IsOptional() @IsString() @MaxLength(255) email?: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsString() @MaxLength(100) specialization?: string;
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  service_ids?: string[];
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  commission_percentage?: number;
  @IsOptional() @IsBoolean() is_active?: boolean;
}

export class CreateAppointmentDto {
  @IsString() @MaxLength(255) client_name!: string;
  @IsOptional() @IsString() @MaxLength(50) client_phone?: string;
  @IsOptional() @IsString() @MaxLength(255) client_email?: string;
  @IsUUID() service_id!: string;
  @IsOptional() @IsUUID() staff_id?: string;
  @IsDateString() appointment_time!: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  duration_minutes?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class UpdateAppointmentDto {
  @IsOptional()
  @IsIn(APPOINTMENT_STATUSES as unknown as string[])
  status?: string;
  @IsOptional() @IsDateString() appointment_time?: string;
  @IsOptional() @IsUUID() staff_id?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) amount_paid?: number;
  @IsOptional() @IsString() @MaxLength(50) payment_method?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) tip_amount?: number;
}

export class ListAppointmentsDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional()
  @IsIn(APPOINTMENT_STATUSES as unknown as string[])
  status?: string;
  @IsOptional() @IsUUID() staff_id?: string;
}
