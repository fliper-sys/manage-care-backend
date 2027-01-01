import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * Deliberately does not accept an id, owner, or any subscription field:
 * the owner is always the caller and every new business starts on the free
 * plan. Subscriptions change only through the subscriptions module.
 */
export class CreateBusinessDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  business_type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  logo_url?: string;
}

export class LookupOwnerDto {
  // An owner's email address or account id.
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  owner!: string;
}
