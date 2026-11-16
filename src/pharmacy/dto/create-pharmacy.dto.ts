import { IsOptional, IsString } from "class-validator"

export class CreatePatientsDto {
      @IsOptional()
      @IsString()
      id?:string;
      @IsString()
      name?:string;
      @IsString()
      phone?:string;
      @IsString()   
      email?:string;
      @IsString()
      address?:string;
      @IsString()
      date_of_birth?:string;
      @IsString()
      allergies?:string;
      @IsString()
      blood_type?:string;
      @IsString()
      additional_notes?:string;
}

export class CreateTreatmentsDto {
      @IsOptional()
      @IsString()
      id?:string;
      @IsString()
      patient_id?:string;
      @IsString()
      name?:string;
      @IsString()
      drug_name?:string;
      @IsString()
      dosage?:string;
      @IsString()
      frequency_per_day?:string;
      @IsString()
      duration_days?:string;
      @IsString()
      start_date?:string;
      @IsString()
      end_date?:string;
      @IsString()
      is_active?:string;
      @IsString()
      administered_log?:string;
}
export class CreatePharmacyAuditLogDto {
      @IsString()
      action?:string;
      @IsString()
      actor_id?:string;
      @IsString()
      details?:string;
}