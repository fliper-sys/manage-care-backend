import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';
import {
  CreateAppointmentDto,
  CreateServiceItemDto,
  CreateStaffDto,
  ListAppointmentsDto,
  UpdateAppointmentDto,
  UpdateServiceItemDto,
  UpdateStaffDto,
} from '../dto/appointments.dto';

export interface Membership {
  role?: string;
  is_owner?: boolean;
}

/** Catalogue and staff changes are for owners and managers only. */
export function assertCanManage(m?: Membership) {
  const role = (m?.role ?? '').toLowerCase();
  if (m?.is_owner || ['owner', 'admin', 'manager'].includes(role)) return;
  throw new ForbiddenException(
    'Only the owner or a manager can change services and staff',
  );
}

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Services ───────────────────────────────────────────
  listServices(businessId: string) {
    return this.prisma.appointment_services.findMany({
      where: { business_id: businessId },
      orderBy: { name: 'asc' },
    });
  }

  createService(businessId: string, dto: CreateServiceItemDto) {
    return this.prisma.appointment_services.create({
      data: { ...dto, business_id: businessId },
    });
  }

  async updateService(
    businessId: string,
    id: string,
    dto: UpdateServiceItemDto,
  ) {
    const res = await this.prisma.appointment_services.updateMany({
      where: { id, business_id: businessId },
      data: { ...dto, updated_at: new Date() },
    });
    if (res.count === 0) throw new NotFoundException('Service not found');
    return this.prisma.appointment_services.findUnique({ where: { id } });
  }

  async deleteService(businessId: string, id: string) {
    const res = await this.prisma.appointment_services.deleteMany({
      where: { id, business_id: businessId },
    });
    if (res.count === 0) throw new NotFoundException('Service not found');
    return { message: 'Service deleted', id };
  }

  // ── Staff ──────────────────────────────────────────────
  listStaff(businessId: string) {
    return this.prisma.appointment_staff.findMany({
      where: { business_id: businessId },
      orderBy: { name: 'asc' },
    });
  }

  createStaff(businessId: string, dto: CreateStaffDto) {
    const { service_ids, ...rest } = dto;
    return this.prisma.appointment_staff.create({
      data: {
        ...rest,
        service_ids: service_ids ?? [],
        business_id: businessId,
      },
    });
  }

  async updateStaff(businessId: string, id: string, dto: UpdateStaffDto) {
    const res = await this.prisma.appointment_staff.updateMany({
      where: { id, business_id: businessId },
      data: { ...dto, updated_at: new Date() },
    });
    if (res.count === 0) throw new NotFoundException('Staff member not found');
    return this.prisma.appointment_staff.findUnique({ where: { id } });
  }

  async deleteStaff(businessId: string, id: string) {
    const res = await this.prisma.appointment_staff.deleteMany({
      where: { id, business_id: businessId },
    });
    if (res.count === 0) throw new NotFoundException('Staff member not found');
    return { message: 'Staff member deleted', id };
  }

  // ── Appointments ───────────────────────────────────────
  list(businessId: string, q: ListAppointmentsDto) {
    return this.prisma.appointments.findMany({
      where: {
        business_id: businessId,
        ...(q.status ? { status: q.status } : {}),
        ...(q.staff_id ? { staff_id: q.staff_id } : {}),
        ...(q.from || q.to
          ? {
              appointment_time: {
                ...(q.from ? { gte: new Date(q.from) } : {}),
                ...(q.to ? { lte: new Date(q.to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { appointment_time: 'asc' },
      take: 500,
    });
  }

  /**
   * Price, service name and duration come from the catalogue, never the
   * client, so a booking cannot undercut the real price.
   */
  async create(businessId: string, userId: string, dto: CreateAppointmentDto) {
    const service = await this.prisma.appointment_services.findFirst({
      where: { id: dto.service_id, business_id: businessId, is_active: true },
    });
    if (!service)
      throw new BadRequestException('Service not found or inactive');

    let staffName = '';
    if (dto.staff_id) {
      const staff = await this.prisma.appointment_staff.findFirst({
        where: { id: dto.staff_id, business_id: businessId, is_active: true },
      });
      if (!staff) throw new BadRequestException('Staff not found or inactive');
      staffName = staff.name;
    }

    const start = new Date(dto.appointment_time);
    const minutes = dto.duration_minutes ?? service.duration_minutes;
    if (dto.staff_id) {
      await this.assertNoOverlap(businessId, dto.staff_id, start, minutes);
    }

    return this.prisma.appointments.create({
      data: {
        business_id: businessId,
        client_name: dto.client_name,
        client_phone: dto.client_phone ?? '',
        client_email: dto.client_email ?? '',
        service_id: service.id,
        service_name: service.name,
        service_price: service.price,
        staff_id: dto.staff_id ?? null,
        staff_name: staffName,
        appointment_time: start,
        duration_minutes: minutes,
        notes: dto.notes ?? null,
        created_by: userId,
      },
    });
  }

  async update(businessId: string, id: string, dto: UpdateAppointmentDto) {
    const existing = await this.prisma.appointments.findFirst({
      where: { id, business_id: businessId },
    });
    if (!existing) throw new NotFoundException('Appointment not found');

    const data: Record<string, unknown> = { updated_at: new Date() };
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.amount_paid !== undefined) data.amount_paid = dto.amount_paid;
    if (dto.payment_method !== undefined)
      data.payment_method = dto.payment_method;
    if (dto.tip_amount !== undefined) data.tip_amount = dto.tip_amount;

    const staffId = dto.staff_id ?? existing.staff_id;
    const start = dto.appointment_time
      ? new Date(dto.appointment_time)
      : existing.appointment_time;

    if (dto.staff_id !== undefined) {
      const staff = await this.prisma.appointment_staff.findFirst({
        where: { id: dto.staff_id, business_id: businessId, is_active: true },
      });
      if (!staff) throw new BadRequestException('Staff not found or inactive');
      data.staff_id = staff.id;
      data.staff_name = staff.name;
    }
    if (dto.appointment_time !== undefined) data.appointment_time = start;

    if (
      staffId &&
      (dto.staff_id !== undefined || dto.appointment_time !== undefined)
    ) {
      await this.assertNoOverlap(
        businessId,
        staffId,
        start,
        existing.duration_minutes,
        id,
      );
    }

    return this.prisma.appointments.update({ where: { id }, data });
  }

  async remove(businessId: string, id: string) {
    const res = await this.prisma.appointments.deleteMany({
      where: { id, business_id: businessId },
    });
    if (res.count === 0) throw new NotFoundException('Appointment not found');
    return { message: 'Appointment deleted', id };
  }

  /** A stylist cannot be double-booked (cancelled and no-show slots are free). */
  private async assertNoOverlap(
    businessId: string,
    staffId: string,
    start: Date,
    minutes: number,
    excludeId?: string,
  ) {
    const end = new Date(start.getTime() + minutes * 60_000);
    const dayStart = new Date(start.getTime() - 24 * 3_600_000);
    const nearby = await this.prisma.appointments.findMany({
      where: {
        business_id: businessId,
        staff_id: staffId,
        status: { notIn: ['cancelled', 'no-show'] },
        appointment_time: { gte: dayStart, lt: end },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { appointment_time: true, duration_minutes: true },
    });
    const clash = nearby.some((a) => {
      const aEnd = a.appointment_time.getTime() + a.duration_minutes * 60_000;
      return a.appointment_time < end && aEnd > start.getTime();
    });
    if (clash) {
      throw new ConflictException('This staff member is already booked then');
    }
  }
}
