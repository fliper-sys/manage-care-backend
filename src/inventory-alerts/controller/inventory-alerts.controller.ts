import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { InventoryAlertsService } from '../service/inventory-alerts.service';
import { CreateInventoryAlertDto } from '../dto/create-inventory-alert.dto';
import { UpdateInventoryAlertDto } from '../dto/update-inventory-alert.dto';

@Controller('inventory-alerts')
export class InventoryAlertsController {
  constructor(private readonly inventoryAlertsService: InventoryAlertsService) {}

  @Post()
  create(@Body() createInventoryAlertDto: CreateInventoryAlertDto) {
    return this.inventoryAlertsService.create(createInventoryAlertDto);
  }

  @Get()
  findAll() {
    return this.inventoryAlertsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.inventoryAlertsService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateInventoryAlertDto: UpdateInventoryAlertDto) {
    return this.inventoryAlertsService.update(+id, updateInventoryAlertDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.inventoryAlertsService.remove(+id);
  }
}
