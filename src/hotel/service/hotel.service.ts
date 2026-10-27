
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';

import { HospitalityQuotaService } from 'src/hospitality-quota/service/hospitality-quota.service';

type Payload = Record<string, any>;

@Injectable()
export class HotelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hospitalityQuota: HospitalityQuotaService,
  ) {}

  private value<T>(value: T | null | undefined, fallback: T): T {
    return value ?? fallback;
  }

  // private async checkQuota(
  //   businessId: string,
  //   resource: 'rooms' | 'suites',
  // ) {
  //   const quota = await this.hospitalityQuota.getQuota(
  //     businessId,
  //     resource,
  //   );

  //   if (
  //     quota &&
  //     quota.limit != null &&
  //     quota.usage >= quota.limit
  //   ) {
  //     throw new BadRequestException({
  //       error: 'HOSPITALITY_QUOTA_EXCEEDED',
  //       resource,
  //       limit: quota.limit,
  //       usage: quota.usage,
  //     });
  //   }
  // }
  private async checkQuota(
  businessId: string,
  resource: 'rooms' | 'suites',
): Promise<void> {
  await this.hospitalityQuota.assertWithinQuota(
    businessId,
    resource,
  );
}


  private async findRoom(id: string, businessId: string) {
    return this.prisma.hotel_rooms.findFirst({
      where: { id, business_id: businessId },
    });
  }

  // ---------------- ROOMS ----------------

  async getRooms(businessId: string) {
    const data = await this.prisma.hotel_rooms.findMany({
      where: { business_id: businessId },
      orderBy: { number: 'asc' },
    });

    return { data };
  }

  async saveRoom(businessId: string, body: Payload) {
    const {
      id,
      number,
      type,
      capacity,
      price_per_night,
      half_day_price,
      status,
      emoji,
      amenities,
      images,
      price_intervals,
      floor,
      rating,
      size,
      bed_size,
      extra_details,
      half_day_hours,
      full_day_checkout_time,
    } = body;

    if (number === undefined || number === null || number === '') {
      throw new BadRequestException('number is required');
    }

    const existing = id
      ? await this.findRoom(id, businessId)
      : null;

    // Match the original quota behavior: only check when creating.
    if (!existing) {
      const resource =
        String(type ?? '').trim().toLowerCase() === 'suite'
          ? 'suites'
          : 'rooms';

      await this.checkQuota(businessId, resource);
    }

    const data = {
      business_id: businessId,
      number,
      type: type ?? 'single',
      capacity: capacity ?? 1,
      price_per_night: price_per_night ?? 0,
      half_day_price: half_day_price ?? 0,
      status: status ?? 'available',
      emoji: emoji ?? null,
      amenities: amenities ?? [],
      images: images ?? [],
      price_intervals: price_intervals ?? [],
      floor: floor ?? 1,
      rating: rating ?? 4.5,
      size: size ?? null,
      bed_size: bed_size ?? null,
      extra_details: extra_details ?? {},
      half_day_hours: half_day_hours ?? 12,
      full_day_checkout_time: full_day_checkout_time ?? '12:00',
    };

    if (existing) {
      return this.prisma.hotel_rooms.update({
        where: { id: existing.id },
        data,
      });
    }

    // If a client supplies an ID, preserve it when creating.
    return this.prisma.hotel_rooms.create({
      data: {
        ...(id ? { id } : {}),
        ...data,
      },
    });
  }

  async updateRoom(
    businessId: string,
    id: string,
    body: Payload,
  ) {
    const existing = await this.findRoom(id, businessId);

    if (!existing) {
      throw new NotFoundException('Room not found');
    }

    if (body.type !== undefined) {
      const wasSuite =
        String(existing.type ?? '').trim().toLowerCase() === 'suite';
      const becomesSuite =
        String(body.type ?? '').trim().toLowerCase() === 'suite';

      if (wasSuite !== becomesSuite) {
        await this.checkQuota(
          businessId,
          becomesSuite ? 'suites' : 'rooms',
        );
      }
    }

    const allowed = [
      'number',
      'type',
      'capacity',
      'price_per_night',
      'half_day_price',
      'status',
      'emoji',
      'amenities',
      'images',
      'price_intervals',
      'floor',
      'rating',
      'size',
      'bed_size',
      'extra_details',
      'half_day_hours',
      'full_day_checkout_time',
    ];

    const data: Payload = {};

    for (const field of allowed) {
      if (body[field] !== undefined) {
        data[field] = body[field];
      }
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No fields to update');
    }

    return this.prisma.hotel_rooms.update({
      where: { id: existing.id },
      data,
    });
  }

  // ---------------- RESERVATIONS ----------------

  async getReservations(businessId: string) {
    const data =
      await this.prisma.hotel_reservations.findMany({
        where: { business_id: businessId },
        orderBy: { check_in: 'desc' },
      });

    return { data };
  }

  async createReservation(
    businessId: string,
    body: Payload,
  ) {
    const {
      id,
      room_id,
      room_number,
      guest_name,
      guest_email,
      guest_phone,
      guest_sex,
      occupant_count,
      guest_address,
      guest_nationality,
      guest_id_type,
      guest_id_number,
      next_of_kin_name,
      next_of_kin_phone,
      next_of_kin_relationship,
      booking_source,
      company_name,
      vehicle_plate_number,
      vehicle_make,
      vehicle_model,
      vehicle_year,
      vehicle_color,
      payment_method,
      mixed_payment_note,
      stay_duration_type,
      estimated_arrival_at,
      check_in,
      check_out,
      adults,
      children,
      status,
      total_price,
      special_requests,
      payment_status,
    } = body;

    if (!guest_name || !check_in || !check_out) {
      throw new BadRequestException(
        'guest_name, check_in and check_out are required',
      );
    }

    if (new Date(check_out) <= new Date(check_in)) {
      throw new BadRequestException(
        'check_out must be later than check_in',
      );
    }

    return this.prisma.hotel_reservations.create({
      data: {
        ...(id ? { id } : {}),
        business_id: businessId,
        room_id: room_id ?? null,
        room_number: room_number ?? null,
        guest_name,
        guest_email: guest_email ?? null,
        guest_phone: guest_phone ?? null,
        guest_sex: guest_sex ?? null,
        occupant_count: occupant_count ?? adults ?? 1,
        guest_address: guest_address ?? null,
        guest_nationality: guest_nationality ?? null,
        guest_id_type: guest_id_type ?? null,
        guest_id_number: guest_id_number ?? null,
        next_of_kin_name: next_of_kin_name ?? null,
        next_of_kin_phone: next_of_kin_phone ?? null,
        next_of_kin_relationship:
          next_of_kin_relationship ?? null,
        booking_source: booking_source ?? 'walk-in',
        company_name: company_name ?? null,
        vehicle_plate_number: vehicle_plate_number ?? null,
        vehicle_make: vehicle_make ?? null,
        vehicle_model: vehicle_model ?? null,
        vehicle_year: vehicle_year ?? null,
        vehicle_color: vehicle_color ?? null,
        payment_method: payment_method ?? 'cash',
        mixed_payment_note: mixed_payment_note ?? null,
        stay_duration_type: stay_duration_type ?? 'full_day',
        estimated_arrival_at: estimated_arrival_at
          ? new Date(estimated_arrival_at)
          : null,
        check_in: new Date(check_in),
        check_out: new Date(check_out),
        adults: adults ?? 1,
        children: children ?? 0,
        status: status ?? 'confirmed',
        total_price: total_price ?? 0,
        special_requests: special_requests ?? [],
        payment_status: payment_status ?? 'unpaid',
      },
    });
  }

  async updateReservation(
    businessId: string,
    id: string,
    body: Payload,
  ) {
    const existing =
      await this.prisma.hotel_reservations.findFirst({
        where: { id, business_id: businessId },
      });

    if (!existing) {
      throw new NotFoundException('Reservation not found');
    }

    const allowed = [
      'status',
      'payment_status',
      'payment_method',
      'mixed_payment_note',
      'stay_duration_type',
      'total_price',
      'cancel_reason',
      'special_requests',
    ];

    const data: Payload = {};

    for (const field of allowed) {
      if (body[field] !== undefined) {
        data[field] = body[field];
      }
    }

    if (body.estimated_arrival_at !== undefined) {
      data.estimated_arrival_at =
        body.estimated_arrival_at === null
          ? null
          : new Date(body.estimated_arrival_at);
    }

    if (body.check_out !== undefined) {
      data.check_out = new Date(body.check_out);
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No fields to update');
    }

    const checkIn =
      body.check_in !== undefined
        ? new Date(body.check_in)
        : existing.check_in;

    const checkOut =
      body.check_out !== undefined
        ? new Date(body.check_out)
        : existing.check_out;

    if (checkOut <= checkIn) {
      throw new BadRequestException(
        'check_out must be later than check_in',
      );
    }

    return this.prisma.hotel_reservations.update({
      where: { id: existing.id },
      data,
    });
  }

  // ---------------- SERVICE ORDERS ----------------

  async getServiceOrders(businessId: string) {
    const data =
      await this.prisma.hotel_service_orders.findMany({
        where: { business_id: businessId },
        orderBy: { requested_at: 'desc' },
      });

    return { data };
  }

  async saveServiceOrder(
    businessId: string,
    body: Payload,
  ) {
    const {
      id,
      room_id,
      reservation_id,
      service_name,
      description,
      status,
      priority,
      charge_amount,
      source,
      requested_at,
      completed_at,
    } = body;

    if (!service_name) {
      throw new BadRequestException('service_name is required');
    }

    const data = {
      business_id: businessId,
      room_id: room_id ?? null,
      reservation_id: reservation_id ?? null,
      service_name,
      description: description ?? null,
      status: status ?? 'pending',
      priority: priority ?? 'medium',
      charge_amount: charge_amount ?? null,
      source: source ?? 'hotel_service',
      requested_at: requested_at
        ? new Date(requested_at)
        : new Date(),
      completed_at: completed_at
        ? new Date(completed_at)
        : null,
    };

    if (id) {
      const existing =
        await this.prisma.hotel_service_orders.findFirst({
          where: { id, business_id: businessId },
        });

      if (existing) {
        return this.prisma.hotel_service_orders.update({
          where: { id: existing.id },
          data: {
            status: data.status,
            priority: data.priority,
            charge_amount: data.charge_amount,
            completed_at: data.completed_at,
          },
        });
      }
    }

    return this.prisma.hotel_service_orders.create({
      data: {
        ...(id ? { id } : {}),
        ...data,
      },
    });
  }

  async updateServiceOrder(
    businessId: string,
    id: string,
    body: Payload,
  ) {
    const existing =
      await this.prisma.hotel_service_orders.findFirst({
        where: { id, business_id: businessId },
      });

    if (!existing) {
      throw new NotFoundException('Service order not found');
    }

    const data: Payload = {};

    for (const field of [
      'status',
      'charge_amount',
      'completed_at',
    ]) {
      if (body[field] !== undefined) {
        data[field] =
          field === 'completed_at' && body[field] !== null
            ? new Date(body[field])
            : body[field];
      }
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No fields to update');
    }

    return this.prisma.hotel_service_orders.update({
      where: { id: existing.id },
      data,
    });
  }

  // ---------------- FOLIO CHARGES ----------------

  async getFolioCharges(businessId: string) {
    const data =
      await this.prisma.hotel_folio_charges.findMany({
        where: { business_id: businessId },
        orderBy: { created_at: 'desc' },
      });

    return { data };
  }

  async createFolioCharge(
    businessId: string,
    body: Payload,
  ) {
    const {
      reservation_id,
      room_id,
      room_number,
      description,
      amount,
      category,
      source,
      source_order_id,
      created_by_id,
      created_by_name,
      metadata,
    } = body;

    if (
      !reservation_id ||
      !description ||
      amount === undefined ||
      amount === null
    ) {
      throw new BadRequestException(
        'reservation_id, description and amount are required',
      );
    }

    return this.prisma.hotel_folio_charges.create({
      data: {
        business_id: businessId,
        reservation_id,
        room_id: room_id ?? null,
        room_number: room_number ?? null,
        description,
        amount,
        category: category ?? 'extra',
        source: source ?? 'manual',
        source_order_id: source_order_id ?? null,
        created_by_id: created_by_id ?? null,
        created_by_name: created_by_name ?? null,
        metadata: metadata ?? {},
      },
    });
  }

  // ---------------- GUEST PROFILE SYNC ----------------

  async upsertGuest(businessId: string, body: Payload) {
    const { guest_key, ...input } = body;

    if (!guest_key) {
      throw new BadRequestException('guest_key is required');
    }

    const fields = [
      'guest_name',
      'guest_email',
      'guest_phone',
      'guest_address',
      'guest_nationality',
      'guest_id_type',
      'guest_id_number',
      'next_of_kin_name',
      'next_of_kin_phone',
      'next_of_kin_relationship',
      'booking_source',
      'company_name',
      'vehicle_plate_number',
      'reservation_count',
      'checked_in_count',
      'total_spend',
      'guest_tier',
      'tier_discount_rate',
      'active_reservation_id',
      'current_room_id',
      'current_room_number',
      'last_check_in',
      'last_check_out',
    ];

    const data: Payload = {};

    for (const field of fields) {
      if (input[field] !== undefined) {
        data[field] = input[field];
      }
    }

    // Preserve the defaults from the original SQL route.
    data.reservation_count ??= 0;
    data.checked_in_count ??= 0;
    data.total_spend ??= 0;

    for (const field of ['last_check_in', 'last_check_out']) {
      if (data[field]) {
        data[field] = new Date(data[field]);
      }
    }

    return this.prisma.hotel_guests.upsert({
      where: {
        business_id_guest_key: {
          business_id: businessId,
          guest_key,
        },
      },
      create: {
        business_id: businessId,
        guest_key,
        ...data,
      },
      update: data,
    });
  }


}
