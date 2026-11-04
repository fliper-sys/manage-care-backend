import { Module } from '@nestjs/common';

import { AdministrativeController, AdministrativeEntitlementGuard } from './controller/administrative.controller';
import { AdministrativeService } from './service/administrative.service';
import { PrismaModule } from '@app/common';

@Module({
  imports: [PrismaModule],
  controllers: [AdministrativeController],
  providers: [
    AdministrativeService,
    AdministrativeEntitlementGuard,
  ],
  exports: [AdministrativeService],
})
export class AdministrativeModule {}