import { Module } from '@nestjs/common';
import { InventoryAlertsService } from './service/inventory-alerts.service';
import { InventoryAlertsController } from './controller/inventory-alerts.controller';
import { PrismaModule } from '@app/common';

@Module({
  imports: [PrismaModule],
  controllers: [InventoryAlertsController],
  providers: [InventoryAlertsService],
  exports: [InventoryAlertsService],
})
export class InventoryAlertsModule {}
