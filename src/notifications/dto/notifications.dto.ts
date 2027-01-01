import {
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class RegisterDeviceDto {
  @IsString()
  @MaxLength(255)
  device_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  platform?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  device_name?: string;

  /** The device's current Firebase Cloud Messaging token. */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  fcm_token?: string;
}

export class SendNotificationDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsString()
  @MaxLength(4000)
  body!: string;

  @IsOptional()
  @IsUUID()
  business_id?: string;

  @IsOptional()
  @IsUUID()
  user_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  @IsIn([
    'general',
    'subscription',
    'sale',
    'inventory',
    'attendance',
    'announcement',
    'system',
  ])
  type?: string;

  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}

export class PushPreferencesDto {
  @IsBoolean()
  push_enabled!: boolean;
}
