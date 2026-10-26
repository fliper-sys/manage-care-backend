import { Type } from 'class-transformer';
import { 
    IsString, 
    MaxLength, 
    MinLength,   
    IsArray,
    IsNumber,
    IsOptional,
    IsUUID,
    Min,
    Max,
    IsEmail, 
} from 'class-validator';

export class CreateDrinkDto {}


export class CreateBarTableDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  label!: string;
}

export class SaveDrinkOrderDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  lines?: Record<string, unknown>[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  total?: number;
}


export class UpdateDrinkOrderDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  lines?: Record<string, unknown>[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  total?: number;
}


export class SaveBarInvoiceDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsString()
  invoice_number?: string;

  @IsOptional()
  @IsString()
  invoice_type?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string | null;

  @IsOptional()
  @IsString()
  customer_name?: string | null;

  @IsOptional()
  @IsString()
  customer_phone?: string | null;

  @IsOptional()
  @IsEmail()
  customer_email?: string | null;

  @IsOptional()
  @IsString()
  table_label?: string | null;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsArray()
  lines?: Record<string, unknown>[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  subtotal?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  tax?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  discount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  total?: number;

  @IsOptional()
  @IsString()
  converted_at?: string | null;

  @IsOptional()
  @IsUUID()
  linked_sale_id?: string | null;

  @IsOptional()
  @IsString()
  payment_method?: string | null;

  @IsOptional()
  @IsUUID()
  worker_id?: string | null;

  @IsOptional()
  @IsString()
  worker_name?: string | null;

  @IsOptional()
  @IsUUID()
  store_id?: string | null;
}

