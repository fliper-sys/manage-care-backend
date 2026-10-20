import { PartialType } from '@nestjs/mapped-types';
import { CreateInventoryAlertDto } from './create-inventory-alert.dto';

export class UpdateInventoryAlertDto extends PartialType(CreateInventoryAlertDto) {}
