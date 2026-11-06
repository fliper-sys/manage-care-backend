import { IsOptional, IsString } from 'class-validator';

export class CreateApartmentDto {}

export class ApartmentBookingsQueryDto {
  @IsOptional()
  @IsString()
  apartmentId?: string;

  @IsOptional()
  @IsString()
  unitId?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}
