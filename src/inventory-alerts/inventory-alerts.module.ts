import { Module } from '@nestjs/common';
import { InventoryAlertsService } from './service/inventory-alerts.service';
import { InventoryAlertsController } from './controller/inventory-alerts.controller';

@Module({
  controllers: [InventoryAlertsController],
  providers: [InventoryAlertsService],
})
export class InventoryAlertsModule {}
