import { PartialType } from '@nestjs/mapped-types';
import { CreateReorderDto } from './create-reorder.dto';

export class UpdateReorderDto extends PartialType(CreateReorderDto) {}
