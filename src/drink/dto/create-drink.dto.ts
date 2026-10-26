export class CreateDrinkDto {}

import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateBarTableDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  label?: string;
}
