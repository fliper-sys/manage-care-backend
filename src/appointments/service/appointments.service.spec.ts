/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentsService, assertCanManage } from './appointments.service';

jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));

const T = (iso: string) => new Date(iso);

describe('AppointmentsService', () => {
  let service: AppointmentsService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      appointment_services: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'svc',
          name: 'Haircut',
          price: 5000,
          duration_minutes: 45,
        }),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      appointment_staff: {
        findFirst: jest.fn().mockResolvedValue({ id: 'stf', name: 'Ada' }),
      },
      appointments: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => data),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
    };
    service = new AppointmentsService(prisma);
  });

  describe('assertCanManage', () => {
    it('allows owners and managers, rejects other members', () => {
      expect(() => assertCanManage({ is_owner: true })).not.toThrow();
      expect(() => assertCanManage({ role: 'Manager' })).not.toThrow();
      expect(() => assertCanManage({ role: 'staff' })).toThrow(
        ForbiddenException,
      );
      expect(() => assertCanManage(undefined)).toThrow(ForbiddenException);
    });
  });

  describe('create', () => {
    it('takes price, name and default duration from the catalogue', async () => {
      const res = await service.create('biz', 'user', {
        client_name: 'Client',
        service_id: 'svc',
        appointment_time: '2026-12-21T10:00:00Z',
        // a client trying to undercut the price is simply not part of the DTO
        ...({ service_price: 1 } as object),
      } as any);
      expect(res.service_price).toBe(5000);
      expect(res.service_name).toBe('Haircut');
      expect(res.duration_minutes).toBe(45);
      expect(res.created_by).toBe('user');
    });

    it('rejects an unknown or inactive service', async () => {
      prisma.appointment_services.findFirst.mockResolvedValue(null);
      await expect(
        service.create('biz', 'u', {
          client_name: 'c',
          service_id: 'x',
          appointment_time: '2026-12-21T10:00:00Z',
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a double booking of the same staff member', async () => {
      prisma.appointments.findMany.mockResolvedValue([
        { appointment_time: T('2026-12-21T10:30:00Z'), duration_minutes: 60 },
      ]);
      await expect(
        service.create('biz', 'u', {
          client_name: 'c',
          service_id: 'svc',
          staff_id: 'stf',
          appointment_time: '2026-12-21T10:00:00Z',
        } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('allows back-to-back bookings', async () => {
      prisma.appointments.findMany.mockResolvedValue([
        { appointment_time: T('2026-12-21T09:15:00Z'), duration_minutes: 45 },
      ]);
      await expect(
        service.create('biz', 'u', {
          client_name: 'c',
          service_id: 'svc',
          staff_id: 'stf',
          appointment_time: '2026-12-21T10:00:00Z',
        } as any),
      ).resolves.toBeDefined();
    });

    it('ignores cancelled and no-show slots when checking overlap', async () => {
      await service.create('biz', 'u', {
        client_name: 'c',
        service_id: 'svc',
        staff_id: 'stf',
        appointment_time: '2026-12-21T10:00:00Z',
      } as any);
      expect(
        prisma.appointments.findMany.mock.calls[0][0].where.status,
      ).toEqual({ notIn: ['cancelled', 'no-show'] });
    });
  });

  describe('scoping', () => {
    it("never touches another business's service", async () => {
      prisma.appointment_services.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.updateService('biz', 'id', { name: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(
        prisma.appointment_services.updateMany.mock.calls[0][0].where,
      ).toEqual({ id: 'id', business_id: 'biz' });
    });

    it('404s when updating an appointment from another business', async () => {
      prisma.appointments.findFirst.mockResolvedValue(null);
      await expect(
        service.update('biz', 'id', { status: 'completed' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
