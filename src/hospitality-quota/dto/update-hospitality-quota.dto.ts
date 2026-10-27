import { PartialType } from '@nestjs/mapped-types';
import { CreateHospitalityQuotaDto } from './create-hospitality-quota.dto';

export class UpdateHospitalityQuotaDto extends PartialType(CreateHospitalityQuotaDto) {}
