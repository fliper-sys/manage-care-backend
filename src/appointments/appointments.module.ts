import { Module } from '@nestjs/common';
import { PrismaModule } from '@app/common';
import { AuthModule } from '../auth/auth.module';
import { BusinessMembershipGuard } from '../auth/guards/business-membership.guard';
import { AppointmentsController } from './controller/appointments.controller';
import { AppointmentsService } from './service/appointments.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AppointmentsController],
  providers: [AppointmentsService, BusinessMembershipGuard],
})
export class AppointmentsModule {}
