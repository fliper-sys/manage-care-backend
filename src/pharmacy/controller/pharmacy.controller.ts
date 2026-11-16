
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';

import { PharmacyService } from '../service/pharmacy.service';
import { CreatePatientsDto, CreateTreatmentsDto } from '../dto/create-pharmacy.dto';
import { UpdatePatientsDto, UpdateTreatmentsDto } from '../dto/update-pharmacy.dto';

@Controller('pharmacy')
export class PharmacyController {
  constructor(
    private readonly pharmacyService: PharmacyService,
  ) {}

  // =======================================================
  // DASHBOARD
  // =======================================================

  // GET /api/pharmacy/:businessId/dashboard-stats
  @Get(':businessId/dashboard-stats')
  getDashboardStats(
    @Param('businessId') businessId: string,
  ) {
    return this.pharmacyService.getDashboardStats(businessId);
  }

  // =======================================================
  // PATIENTS
  // =======================================================

  // GET /api/pharmacy/:businessId/patients
  @Get(':businessId/patients')
  getPatients(
    @Param('businessId') businessId: string,
  ) {
    return this.pharmacyService.getPatients(businessId);
  }

  // POST /api/pharmacy/:businessId/patients
  @Post(':businessId/patients')
  createPatient(
    @Param('businessId') businessId: string,
    @Body() createPatientDto: CreatePatientsDto,
  ) {
    return this.pharmacyService.createPatient(
      businessId,
      createPatientDto,
    );
  }

  // PUT /api/pharmacy/:businessId/patients/:id
  @Put(':businessId/patients/:id')
  updatePatient(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() updatePatientsDto: UpdatePatientsDto,
  ) {
    return this.pharmacyService.updatePatient(
      businessId,
      id,
      updatePatientsDto,
    );
  }

  // =======================================================
  // PRESCRIPTIONS
  // =======================================================

  // GET /api/pharmacy/:businessId/prescriptions
  @Get(':businessId/prescriptions')
  getPrescriptions(
    @Param('businessId') businessId: string,
  ) {
    return this.pharmacyService.getPrescriptions(businessId);
  }

  // POST /api/pharmacy/:businessId/prescriptions
  @Post(':businessId/prescriptions')
  createPrescription(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.pharmacyService.createPrescription(
      businessId,
      body,
    );
  }

  // PUT /api/pharmacy/:businessId/prescriptions/:id
  @Put(':businessId/prescriptions/:id')
  updatePrescription(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.pharmacyService.updatePrescription(
      businessId,
      id,
      body,
    );
  }

  // =======================================================
  // TREATMENTS
  // =======================================================

  // GET /api/pharmacy/:businessId/treatments
  @Get(':businessId/treatments')
  getTreatments(
    @Param('businessId') businessId: string,
  ) {
    return this.pharmacyService.getTreatments(businessId);
  }

  // POST /api/pharmacy/:businessId/treatments
  @Post(':businessId/treatments')
  createTreatment(
    @Param('businessId') businessId: string,
    @Body() createTreatmentsDto: CreateTreatmentsDto,
  ) {
    return this.pharmacyService.createTreatment(
      businessId,
      createTreatmentsDto,
    );
  }

  // PUT /api/pharmacy/:businessId/treatments/:id
  @Put(':businessId/treatments/:id')
  updateTreatment(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() updateTreatmentsDto: UpdateTreatmentsDto,
  ) {
    return this.pharmacyService.updateTreatment(
      businessId,
      id,
      updateTreatmentsDto,
    );
  }

  // =======================================================
  // AUDIT LOG
  // =======================================================

  // POST /api/pharmacy/:businessId/audit
  @Post(':businessId/audit')
  createAuditLog(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.pharmacyService.createAuditLog(
      businessId,
      body,
    );
  }
}
