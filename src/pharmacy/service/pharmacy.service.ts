
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';
import { CreatePatientsDto, CreatePharmacyAuditLogDto } from '../dto/create-pharmacy.dto';
import { UpdatePatientsDto, UpdateTreatmentsDto } from '../dto/update-pharmacy.dto';

@Injectable()
export class PharmacyService {
  constructor(private readonly prisma: PrismaService) {}

  // =======================================================
  // DASHBOARD
  // =======================================================

  async getDashboardStats(businessId: string) {
    const prescriptions = await this.prisma.$queryRaw<any[]>`
      SELECT COUNT(*)::INTEGER AS count
      FROM pharmacy_prescriptions
      WHERE business_id = ${businessId}::uuid
        AND created_at >= CURRENT_DATE
        AND created_at < CURRENT_DATE + INTERVAL '1 day'
    `;

    const expiring = await this.prisma.$queryRaw<any[]>`
      SELECT COUNT(*)::INTEGER AS count
      FROM inventory
      WHERE business_id = ${businessId}::uuid
        AND expiry_date IS NOT NULL
        AND expiry_date <= NOW() + INTERVAL '7 days'
        AND expiry_date > NOW()
    `;

    return {
      prescriptionsToday: Number(prescriptions[0]?.count || 0),
      expiringSoon: Number(expiring[0]?.count || 0),
    };
  }

  // =======================================================
  // PATIENTS
  // =======================================================

  async getPatients(businessId: string) {
    const data = await this.prisma.$queryRaw<any[]>`
      SELECT *
      FROM pharmacy_patients
      WHERE business_id = ${businessId}::uuid
      ORDER BY name ASC
    `;

    return { data };
  }

  async createPatient(businessId: string, createPatientsDto: CreatePatientsDto) {
    const {
      id,
      name,
      phone,
      email,
      address,
      date_of_birth,
      allergies,
      blood_type,
      additional_notes,
    } = createPatientsDto;

    if (!name) {
      throw new BadRequestException('Name is required');
    }

    const result = await this.prisma.$queryRaw<any[]>`
      INSERT INTO pharmacy_patients (
        id,
        business_id,
        name,
        phone,
        email,
        address,
        date_of_birth,
        allergies,
        blood_type,
        additional_notes
      )
      VALUES (
        COALESCE(${id || null}::uuid, uuid_generate_v4()),
        ${businessId}::uuid,
        ${name},
        ${phone || null},
        ${email || null},
        ${address || null},
        ${date_of_birth || null},
        ${allergies || null},
        ${blood_type || null},
        ${additional_notes || null}
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        phone = EXCLUDED.phone,
        email = EXCLUDED.email,
        address = EXCLUDED.address,
        date_of_birth = EXCLUDED.date_of_birth,
        allergies = EXCLUDED.allergies,
        blood_type = EXCLUDED.blood_type,
        additional_notes = EXCLUDED.additional_notes,
        updated_at = NOW()
      WHERE pharmacy_patients.business_id = EXCLUDED.business_id
      RETURNING *
    `;

    if (!result.length) {
      throw new ConflictException(
        'Patient id belongs to another business',
      );
    }

    return result[0];
  }

  async updatePatient(
    businessId: string,
    id: string,
    updatePatientsDto: UpdatePatientsDto,
  ) {
    const allowedFields = [
      'name',
      'phone',
      'email',
      'address',
      'date_of_birth',
      'allergies',
      'blood_type',
      'additional_notes',
    ];

    const updates: Prisma.Sql[] = [];

    for (const field of allowedFields) {
      if (updatePatientsDto[field] !== undefined) {
        updates.push(
          Prisma.sql`${Prisma.raw(`"${field}"`)} = ${updatePatientsDto[field]}`,
        );
      }
    }

    if (!updates.length) {
      throw new BadRequestException('No fields to update');
    }

    updates.push(Prisma.sql`updated_at = NOW()`);

    const result = await this.prisma.$queryRaw<any[]>`
      UPDATE pharmacy_patients
      SET ${Prisma.join(updates)}
      WHERE id = ${id}::uuid
        AND business_id = ${businessId}::uuid
      RETURNING *
    `;

    if (!result.length) {
      throw new NotFoundException('Patient not found');
    }

    return result[0];
  }

  // =======================================================
  // PRESCRIPTIONS
  // =======================================================

  async getPrescriptions(businessId: string) {
    const data = await this.prisma.$queryRaw<any[]>`
      SELECT *
      FROM pharmacy_prescriptions
      WHERE business_id = ${businessId}::uuid
      ORDER BY issued_at DESC
    `;

    return { data };
  }

  async createPrescription(
    businessId: string,
    body: any,
  ) {
    const {
      id,
      patient_id,
      patient_name,
      items,
      status,
      prescriber_id,
      prescriber_name,
      notes,
      attachment_reference,
      attachment_required,
      patient_date_of_birth,
      issued_at,
    } = body;

    const result = await this.prisma.$queryRaw<any[]>`
      INSERT INTO pharmacy_prescriptions (
        id,
        business_id,
        patient_id,
        patient_name,
        items,
        status,
        prescriber_id,
        prescriber_name,
        notes,
        attachment_reference,
        attachment_required,
        patient_date_of_birth,
        issued_at
      )
      VALUES (
        COALESCE(${id || null}::uuid, uuid_generate_v4()),
        ${businessId}::uuid,
        ${patient_id || null}::uuid,
        ${patient_name || null},
        ${JSON.stringify(items || [])}::jsonb,
        ${status || 'pending'},
        ${prescriber_id || null},
        ${prescriber_name || null},
        ${notes || null},
        ${attachment_reference || null},
        ${attachment_required === true},
        ${patient_date_of_birth || null},
        COALESCE(${issued_at || null}::timestamptz, NOW())
      )
      ON CONFLICT (id) DO UPDATE SET
        patient_id = EXCLUDED.patient_id,
        patient_name = EXCLUDED.patient_name,
        items = EXCLUDED.items,
        status = EXCLUDED.status,
        prescriber_id = EXCLUDED.prescriber_id,
        prescriber_name = EXCLUDED.prescriber_name,
        notes = EXCLUDED.notes,
        attachment_reference = EXCLUDED.attachment_reference,
        attachment_required = EXCLUDED.attachment_required,
        patient_date_of_birth = EXCLUDED.patient_date_of_birth,
        updated_at = NOW()
      WHERE pharmacy_prescriptions.business_id = EXCLUDED.business_id
      RETURNING *
    `;

    if (!result.length) {
      throw new ConflictException(
        'Prescription id belongs to another business',
      );
    }

    return result[0];
  }

  async updatePrescription(
    businessId: string,
    id: string,
    body: any,
  ) {
    const allowedFields = [
      'patient_id',
      'patient_name',
      'items',
      'status',
      'prescriber_id',
      'prescriber_name',
      'notes',
      'attachment_reference',
      'attachment_required',
    ];

    const updates: Prisma.Sql[] = [];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        if (field === 'items') {
          updates.push(
            Prisma.sql`items = ${JSON.stringify(body.items)}::jsonb`,
          );
        } else if (field === 'patient_id') {
          updates.push(
            Prisma.sql`patient_id = ${body.patient_id}::uuid`,
          );
        } else {
          updates.push(
            Prisma.sql`${Prisma.raw(`"${field}"`)} = ${body[field]}`,
          );
        }
      }
    }

    if (!updates.length) {
      throw new BadRequestException('No fields to update');
    }

    updates.push(Prisma.sql`updated_at = NOW()`);

    const result = await this.prisma.$queryRaw<any[]>`
      UPDATE pharmacy_prescriptions
      SET ${Prisma.join(updates)}
      WHERE id = ${id}::uuid
        AND business_id = ${businessId}::uuid
      RETURNING *
    `;

    if (!result.length) {
      throw new NotFoundException('Prescription not found');
    }

    return result[0];
  }

  // =======================================================
  // TREATMENTS
  // =======================================================

  async getTreatments(businessId: string) {
    const data = await this.prisma.$queryRaw<any[]>`
      SELECT *
      FROM pharmacy_treatments
      WHERE business_id = ${businessId}::uuid
      ORDER BY start_date DESC
    `;

    return { data };
  }

  async createTreatment(
    businessId: string,
    body: any,
  ) {
    const {
      id,
      patient_id,
      name,
      drug_name,
      dosage,
      frequency_per_day,
      duration_days,
      start_date,
      end_date,
      is_active,
      administered_log,
    } = body;

    if (!name) {
      throw new BadRequestException('Name is required');
    }

    const result = await this.prisma.$queryRaw<any[]>`
      INSERT INTO pharmacy_treatments (
        id,
        business_id,
        patient_id,
        name,
        drug_name,
        dosage,
        frequency_per_day,
        duration_days,
        start_date,
        end_date,
        is_active,
        administered_log
      )
      VALUES (
        COALESCE(${id || null}::uuid, uuid_generate_v4()),
        ${businessId}::uuid,
        ${patient_id || null}::uuid,
        ${name},
        ${drug_name || null},
        ${dosage || null},
        ${frequency_per_day || 1},
        ${duration_days || 1},
        COALESCE(${start_date || null}::timestamptz, NOW()),
        ${end_date || null},
        ${is_active !== false},
        ${JSON.stringify(administered_log || [])}::jsonb
      )
      ON CONFLICT (id) DO UPDATE SET
        patient_id = EXCLUDED.patient_id,
        name = EXCLUDED.name,
        drug_name = EXCLUDED.drug_name,
        dosage = EXCLUDED.dosage,
        frequency_per_day = EXCLUDED.frequency_per_day,
        duration_days = EXCLUDED.duration_days,
        start_date = EXCLUDED.start_date,
        end_date = EXCLUDED.end_date,
        is_active = EXCLUDED.is_active,
        administered_log = EXCLUDED.administered_log,
        updated_at = NOW()
      WHERE pharmacy_treatments.business_id = EXCLUDED.business_id
      RETURNING *
    `;

    if (!result.length) {
      throw new ConflictException(
        'Treatment id belongs to another business',
      );
    }

    return result[0];
  }

  async updateTreatment(
    businessId: string,
    id: string,
    updateTreatmentsDto: UpdateTreatmentsDto,
  ) {
    const allowedFields = [
      'patient_id',
      'name',
      'drug_name',
      'dosage',
      'frequency_per_day',
      'duration_days',
      'start_date',
      'end_date',
      'is_active',
      'administered_log',
    ];

    const jsonFields = ['administered_log'];
    const uuidFields = ['patient_id'];
    const dateFields = ['start_date', 'end_date'];

    const updates: Prisma.Sql[] = [];

    for (const field of allowedFields) {
      if (updateTreatmentsDto[field] !== undefined) {
        const value = updateTreatmentsDto[field];

        if (jsonFields.includes(field)) {
          updates.push(
            Prisma.sql`${Prisma.raw(`"${field}"`)} = ${JSON.stringify(value)}::jsonb`,
          );
        } else if (uuidFields.includes(field)) {
          updates.push(
            Prisma.sql`${Prisma.raw(`"${field}"`)} = ${value}::uuid`,
          );
        } else if (dateFields.includes(field)) {
          updates.push(
            Prisma.sql`${Prisma.raw(`"${field}"`)} = ${value}::timestamptz`,
          );
        } else {
          updates.push(
            Prisma.sql`${Prisma.raw(`"${field}"`)} = ${value}`,
          );
        }
      }
    }

    if (!updates.length) {
      throw new BadRequestException('No fields to update');
    }

    updates.push(Prisma.sql`updated_at = NOW()`);

    const result = await this.prisma.$queryRaw<any[]>`
      UPDATE pharmacy_treatments
      SET ${Prisma.join(updates)}
      WHERE id = ${id}::uuid
        AND business_id = ${businessId}::uuid
      RETURNING *
    `;

    if (!result.length) {
      throw new NotFoundException('Treatment not found');
    }

    return result[0];
  }

  // =======================================================
  // PHARMACY AUDIT LOG
  // =======================================================

  async createAuditLog(
    businessId: string,
    body: CreatePharmacyAuditLogDto,
  ) {
    const { action, actor_id, details } = body || {};

    const result = await this.prisma.$queryRaw<any[]>`
      INSERT INTO pharmacy_audit_log (
        business_id,
        action,
        actor_id,
        details
      )
      VALUES (
        ${businessId}::uuid,
        ${action || null},
        ${actor_id || null},
        ${JSON.stringify(details || {})}::jsonb
      )
      RETURNING *
    `;

    return result[0];
  }
}
