import { BusinessDocumentsModule } from './business-documents/business-documents.module';
import { PlatformDocumentsModule } from './platform-documents/platform-documents.module';
import { ScheduleModule } from '@nestjs/schedule';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MarketersModule } from './marketers/marketers.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthModule } from './health/health.module';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { InventoryModule } from './inventory/inventory.module';
import { StoresModule } from './stores/stores.module';
import { SalesModule } from './sales/sales.module';
import { ReturnsModule } from './returns/returns.module';
import { InventoryAlertsModule } from './inventory-alerts/inventory-alerts.module';
import { ReordersModule } from './reorders/reorders.module';
import { CustomersModule } from './customers/customers.module';
import { WorkersModule } from './workers/workers.module';
import { AdminModule } from './admin/admin.module';
import { ExpensesModule } from './expenses/expenses.module';
import { ApartmentsModule } from './apartments/apartments.module';
import { PharmacyModule } from './pharmacy/pharmacy.module';
import { DrinkModule } from './drink/drink.module';
import { RestaurantModule } from './restaurant/restaurant.module';
import { HotelModule } from './hotel/hotel.module';
import { ProcurementModule } from './procurement/procurement.module';
import { PumpsModule } from './pumps/pumps.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { PaymentModule } from './payments/payments.module';
import { DistributorsModule } from './distributors/distributors.module';
import { InvoicesModule } from './invoices/invoices.module';
import { UploadModule } from './upload/upload.module';
import { AdministrativeModule } from './administrative/administrative.module';
import { AttendanceModule } from './attendance/attendance.module';
import { HospitalityQuotaModule } from './hospitality-quota/hospitality-quota.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { NotificationsModule } from './notifications/notifications.module';
import { BusinessesModule } from './businesses/businesses.module';

@Module({
  imports: [
    MarketersModule,
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    ScheduleModule.forRoot(),
    HealthModule,
    AuthModule,
    BusinessesModule,
    NotificationsModule,
    BusinessDocumentsModule,
    PlatformDocumentsModule,
    AppointmentsModule,
    InventoryModule,
    StoresModule,
    SalesModule,
    ReturnsModule,
    InventoryAlertsModule,
    ReordersModule,
    CustomersModule,
    WorkersModule,
    AdminModule,
    ExpensesModule,
    ApartmentsModule,
    PharmacyModule,
    DrinkModule,
    RestaurantModule,
    HotelModule,
    ProcurementModule,
    PumpsModule,
    SubscriptionsModule,
    PaymentModule,
    DistributorsModule,
    InvoicesModule,
    UploadModule,
    AdministrativeModule,
    AttendanceModule,
    HospitalityQuotaModule,
  ],
  controllers: [],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
