
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';
import { ApartmentBookingsQueryDto } from '../dto/create-apartment.dto';

@Injectable()
export class ApartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  private get db(): any {
    return this.prisma as any;
  }

  private arrayJson(value: any): any[] {
    return Array.isArray(value) ? value : [];
  }

  private objectJson(value: any): Record<string, any> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : {};
  }

  private requiredFields(body: any, fields: string[]) {
    const missing = fields.filter(
      (field) =>
        body[field] === undefined ||
        body[field] === null ||
        body[field] === '',
    );

    if (missing.length) {
      throw new BadRequestException({
        error: `Missing required fields: ${missing.join(', ')}`,
      });
    }
  }

  /**
   * GET /api/apartments/:businessId
   * List apartments belonging to a business.
   */
  async findApartments(businessId: string) {
    const apartments = await this.db.apartments.findMany({
      where: { business_id: businessId },
      orderBy: { created_at: 'desc' },
    });

    return { data: apartments };
  }

  /**
   * POST /api/apartments/:businessId
   * Create an apartment.
   */
  async createApartment(businessId: string, body: any) {
    this.requiredFields(body, ['title']);

    return this.db.apartments.create({
      data: {
        ...(body.id ? { id: body.id } : {}),
        business_id: businessId,
        title: body.title,
        description: body.description || '',
        owner_id: body.ownerId || null,
        address: body.address || '',
        photos: this.arrayJson(body.photos),
        amenities: this.arrayJson(body.amenities),
        default_cancellation_policy_id:
          body.defaultCancellationPolicyId || null,
      },
    });
  }

  /**
   * GET /api/apartments/:businessId/availability
   * Check whether a unit is available for the requested dates.
   */
  async checkAvailability(
    businessId: string,
    unitId: string,
    checkIn: string,
    checkOut: string,
  ) {
    if (!unitId || !checkIn || !checkOut) {
      throw new BadRequestException({
        error: 'unitId, checkIn and checkOut are required',
      });
    }

    const conflicts = await this.db.$queryRaw`
      SELECT COUNT(*)::INTEGER AS conflicts
      FROM apartment_bookings
      WHERE business_id = ${businessId}::uuid
        AND unit_id = ${unitId}::uuid
        AND status IN ('pending', 'confirmed', 'checkedIn')
        AND check_in_date < ${checkOut}::timestamptz
        AND check_out_date > ${checkIn}::timestamptz
    `;

    return {
      available: Number(conflicts[0]?.conflicts || 0) === 0,
    };
  }

  /**
   * GET /api/apartments/:businessId/bookings
   * List bookings, optionally filtered by apartment or unit.
   */
  async findBookings(
    businessId: string,
    options: ApartmentBookingsQueryDto,
  ) {
    const parsedLimit = Number.parseInt(String(options.limit || 100), 10);
    const limit = Math.min(
      Number.isNaN(parsedLimit) || parsedLimit === 0 ? 100 : parsedLimit,
      500,
    );

    const where: any = { business_id: businessId };

    if (options.apartmentId) {
      where.apartment_id = options.apartmentId;
    }

    if (options.unitId) {
      where.unit_id = options.unitId;
    }

    const bookings = await this.db.apartment_bookings.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: limit,
    });

    return { data: bookings };
  }

  /**
   * POST /api/apartments/:businessId/bookings
   * Create a booking after checking date conflicts.
   */
  async createBooking(businessId: string, body: any) {
    this.requiredFields(body, [
      'unitId',
      'apartmentId',
      'checkInDate',
      'checkOutDate',
    ]);

    return this.db.$transaction(
      async (tx: any) => {
        const conflicts = await tx.$queryRaw`
          SELECT id
          FROM apartment_bookings
          WHERE business_id = ${businessId}::uuid
            AND unit_id = ${body.unitId}::uuid
            AND status IN ('pending', 'confirmed', 'checkedIn')
            AND check_in_date < ${body.checkOutDate}::timestamptz
            AND check_out_date > ${body.checkInDate}::timestamptz
          LIMIT 1
          FOR UPDATE
        `;

        if (conflicts.length > 0) {
          throw new ConflictException({
            error: 'Requested dates overlap with an existing booking',
          });
        }

        const requirePayment = Boolean(body.requirePayment);

        return tx.apartment_bookings.create({
          data: {
            ...(body.id ? { id: body.id } : {}),
            business_id: businessId,
            unit_id: body.unitId,
            apartment_id: body.apartmentId,
            tenant_id: body.tenantId || null,
            check_in_date: new Date(body.checkInDate),
            check_out_date: new Date(body.checkOutDate),
            nights: body.nights || 0,
            guests: body.guests || 1,
            status: requirePayment
              ? 'pending'
              : body.status || 'pending',
            subtotal: body.subtotal || 0,
            deposit_amount: body.depositAmount || 0,
            discount: body.discount || 0,
            total: body.total || 0,
            currency: body.currency || 'NGN',
            payment_status: requirePayment
              ? 'pending'
              : body.paymentStatus || 'none',
            payment_method: body.paymentMethod || null,
            provider_transaction_id:
              body.providerTransactionId || null,
            paid_at: body.paidAt ? new Date(body.paidAt) : null,
            policy_snapshot: this.objectJson(body.policySnapshot),
            receipt_url: body.receiptUrl || null,
            receipt_pdf_path: body.receiptPdfPath || null,
            next_reminder_at: body.nextReminderAt
              ? new Date(body.nextReminderAt)
              : null,
            reminder_sent_flags: this.objectJson(
              body.reminderSentFlags,
            ),
            created_at: body.createdAt
              ? new Date(body.createdAt)
              : new Date(),
          },
        });
      },
      {
        maxWait: 10000,
        timeout: 20000,
      },
    );
  }

  /**
   * GET /api/apartments/:businessId/bookings/:id
   * Get a single booking.
   */
  async findBooking(businessId: string, id: string) {
    const booking = await this.db.apartment_bookings.findFirst({
      where: {
        id,
        business_id: businessId,
      },
    });

    if (!booking) {
      throw new NotFoundException({ error: 'Booking not found' });
    }

    return booking;
  }

  /**
   * PATCH /api/apartments/:businessId/bookings/:id
   * Update booking status and payment/reminder information.
   */
  async updateBooking(
    businessId: string,
    id: string,
    body: any,
  ) {
    const allowedFields: Record<string, string> = {
      status: 'status',
      cancelReason: 'cancel_reason',
      paymentStatus: 'payment_status',
      paymentMethod: 'payment_method',
      providerTransactionId: 'provider_transaction_id',
      receiptUrl: 'receipt_url',
      receiptPdfPath: 'receipt_pdf_path',
      paidAt: 'paid_at',
      nextReminderAt: 'next_reminder_at',
    };

    const data: any = {};

    for (const [requestField, databaseField] of Object.entries(
      allowedFields,
    )) {
      if (Object.prototype.hasOwnProperty.call(body || {}, requestField)) {
        const value = body[requestField];

        data[databaseField] =
          ['paidAt', 'nextReminderAt'].includes(requestField) &&
          value !== null
            ? new Date(value)
            : value;
      }
    }

    if (body?.reminderSentFlags !== undefined) {
      data.reminder_sent_flags = this.objectJson(
        body.reminderSentFlags,
      );
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException({
        error: 'No fields to update',
      });
    }

    data.updated_at = new Date();

    const result = await this.db.apartment_bookings.updateMany({
      where: {
        id,
        business_id: businessId,
      },
      data,
    });

    if (result.count === 0) {
      throw new NotFoundException({ error: 'Booking not found' });
    }

    return this.db.apartment_bookings.findFirst({
      where: {
        id,
        business_id: businessId,
      },
    });
  }

  /**
   * GET /api/apartments/:businessId/bookings/:id/payments
   * List payments for a booking.
   */
  async findBookingPayments(businessId: string, bookingId: string) {
    const payments =
      await this.db.apartment_booking_payments.findMany({
        where: {
          booking_id: bookingId,
          business_id: businessId,
        },
        orderBy: { created_at: 'desc' },
      });

    return { data: payments };
  }

  /**
   * POST /api/apartments/:businessId/bookings/:id/payments
   * Record a booking payment.
   */
  async createBookingPayment(
    businessId: string,
    bookingId: string,
    body: any,
  ) {
    this.requiredFields(body, ['amount']);

    return this.db.apartment_booking_payments.create({
      data: {
        business_id: businessId,
        booking_id: bookingId,
        amount: body.amount,
        currency: body.currency || 'NGN',
        provider: body.provider || null,
        transaction_id: body.transactionId || null,
        processor_response: this.objectJson(
          body.processorResponse,
        ),
        status: body.status || 'completed',
      },
    });
  }

  /**
   * GET /api/apartments/:businessId/:apartmentId/units
   * List units belonging to an apartment.
   */
  async findUnits(businessId: string, apartmentId: string) {
    const units = await this.db.apartment_units.findMany({
      where: {
        business_id: businessId,
        apartment_id: apartmentId,
      },
      orderBy: { name: 'asc' },
    });

    return { data: units };
  }

  /**
   * POST /api/apartments/:businessId/:apartmentId/units
   * Create an apartment unit.
   */
  async createUnit(
    businessId: string,
    apartmentId: string,
    body: any,
  ) {
    this.requiredFields(body, ['name']);

    return this.db.apartment_units.create({
      data: {
        ...(body.id ? { id: body.id } : {}),
        business_id: businessId,
        apartment_id: apartmentId,
        name: body.name,
        capacity: body.capacity || 1,
        price_per_night:
          body.pricePerNight || body.price_per_night || 0,
        available_from: body.availableFrom
          ? new Date(body.availableFrom)
          : null,
        available_to: body.availableTo
          ? new Date(body.availableTo)
          : null,
        photos: this.arrayJson(body.photos),
        active: body.active !== false,
      },
    });
  }

  /**
   * PATCH /api/apartments/:businessId/:apartmentId/units/:unitId
   * Update an apartment unit.
   */
  async updateUnit(
    businessId: string,
    apartmentId: string,
    unitId: string,
    body: any,
  ) {
    const allowedFields: Record<string, string> = {
      name: 'name',
      capacity: 'capacity',
      pricePerNight: 'price_per_night',
      price_per_night: 'price_per_night',
      availableFrom: 'available_from',
      availableTo: 'available_to',
      active: 'active',
    };

    const data: any = {};

    for (const [requestField, databaseField] of Object.entries(
      allowedFields,
    )) {
      if (Object.prototype.hasOwnProperty.call(body || {}, requestField)) {
        const value = body[requestField];

        data[databaseField] =
          ['availableFrom', 'availableTo'].includes(requestField) &&
          value !== null
            ? new Date(value)
            : value;
      }
    }

    if (body?.photos !== undefined) {
      data.photos = this.arrayJson(body.photos);
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException({
        error: 'No fields to update',
      });
    }

    data.updated_at = new Date();

    const result = await this.db.apartment_units.updateMany({
      where: {
        id: unitId,
        apartment_id: apartmentId,
        business_id: businessId,
      },
      data,
    });

    if (result.count === 0) {
      throw new NotFoundException({ error: 'Unit not found' });
    }

    return this.db.apartment_units.findFirst({
      where: {
        id: unitId,
        apartment_id: apartmentId,
        business_id: businessId,
      },
    });
  }

  /**
   * DELETE /api/apartments/:businessId/:apartmentId/units/:unitId
   */
  async deleteUnit(
    businessId: string,
    apartmentId: string,
    unitId: string,
  ) {
    const result = await this.db.apartment_units.deleteMany({
      where: {
        id: unitId,
        apartment_id: apartmentId,
        business_id: businessId,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException({ error: 'Unit not found' });
    }

    return {
      id: unitId,
      deleted: true,
    };
  }

  /**
   * PATCH /api/apartments/:businessId/:apartmentId
   * Update apartment details.
   */
  async updateApartment(
    businessId: string,
    apartmentId: string,
    body: any,
  ) {
    const allowedFields: Record<string, string> = {
      title: 'title',
      description: 'description',
      ownerId: 'owner_id',
      address: 'address',
      defaultCancellationPolicyId:
        'default_cancellation_policy_id',
    };

    const data: any = {};

    for (const [requestField, databaseField] of Object.entries(
      allowedFields,
    )) {
      if (Object.prototype.hasOwnProperty.call(body || {}, requestField)) {
        data[databaseField] = body[requestField];
      }
    }

    if (body?.photos !== undefined) {
      data.photos = this.arrayJson(body.photos);
    }

    if (body?.amenities !== undefined) {
      data.amenities = this.arrayJson(body.amenities);
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException({
        error: 'No fields to update',
      });
    }

    data.updated_at = new Date();

    const result = await this.db.apartments.updateMany({
      where: {
        id: apartmentId,
        business_id: businessId,
      },
      data,
    });

    if (result.count === 0) {
      throw new NotFoundException({
        error: 'Apartment not found',
      });
    }

    return this.db.apartments.findFirst({
      where: {
        id: apartmentId,
        business_id: businessId,
      },
    });
  }

  /**
   * DELETE /api/apartments/:businessId/:apartmentId
   */
  async deleteApartment(
    businessId: string,
    apartmentId: string,
  ) {
    const result = await this.db.apartments.deleteMany({
      where: {
        id: apartmentId,
        business_id: businessId,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException({
        error: 'Apartment not found',
      });
    }

    return {
      id: apartmentId,
      deleted: true,
    };
  }
}
