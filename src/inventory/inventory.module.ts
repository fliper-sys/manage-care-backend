import { Module } from '@nestjs/common';
import { InventoryService } from './service/inventory.service';
import { InventoryController } from './controller/inventory.controller';
import { PrismaModule } from '@app/common';

@Module({
  imports:[PrismaModule],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports:[InventoryService]
})
export class InventoryModule {}
