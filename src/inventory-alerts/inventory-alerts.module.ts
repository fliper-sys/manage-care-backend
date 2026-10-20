import { Module } from '@nestjs/common';
import { InventoryAlertsService } from './inventory-alerts.service';
import { InventoryAlertsController } from './inventory-alerts.controller';

@Module({
  controllers: [InventoryAlertsController],
  providers: [InventoryAlertsService],
})
export class InventoryAlertsModule {}
