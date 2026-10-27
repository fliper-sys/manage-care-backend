import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { HospitalityQuotaService } from '../service/hospitality-quota.service';
import { CreateHospitalityQuotaDto } from '../dto/create-hospitality-quota.dto';
import { UpdateHospitalityQuotaDto } from '../dto/update-hospitality-quota.dto';

@Controller('hospitality-quota')
export class HospitalityQuotaController {
  constructor(private readonly hospitalityQuotaService: HospitalityQuotaService) {}

  // @Post()
  // create(@Body() createHospitalityQuotaDto: CreateHospitalityQuotaDto) {
  //   return this.hospitalityQuotaService.create(createHospitalityQuotaDto);
  // }

  // @Get()
  // findAll() {
  //   return this.hospitalityQuotaService.findAll();
  // }

  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.hospitalityQuotaService.findOne(+id);
  // }

  // @Patch(':id')
  // update(@Param('id') id: string, @Body() updateHospitalityQuotaDto: UpdateHospitalityQuotaDto) {
  //   return this.hospitalityQuotaService.update(+id, updateHospitalityQuotaDto);
  // }

  // @Delete(':id')
  // remove(@Param('id') id: string) {
  //   return this.hospitalityQuotaService.remove(+id);
  // }
}
