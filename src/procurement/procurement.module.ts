import { Module } from '@nestjs/common';
import { ProcurementService } from './service/procurement.service';
import { ProcurementController } from './controller/procurement.controller';
import { PrismaModule } from '@app/common';
import { BusinessMembershipGuard } from 'src/auth/guards/business-membership.guard';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { AuthModule } from 'src/auth/auth.module';

@Module({
  imports:[PrismaModule, AuthModule],
  controllers: [ProcurementController],
  providers: [ProcurementService, JwtAuthGuard, BusinessMembershipGuard ],
  exports:[ProcurementService]
})
export class ProcurementModule {}
