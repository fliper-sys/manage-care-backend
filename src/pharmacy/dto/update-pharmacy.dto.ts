import { PartialType } from '@nestjs/mapped-types';
import { CreatePatientsDto, CreateTreatmentsDto } from './create-pharmacy.dto';

export class UpdatePatientsDto extends PartialType(CreatePatientsDto) {}
export class UpdateTreatmentsDto extends PartialType(CreateTreatmentsDto) {}  