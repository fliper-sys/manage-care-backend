
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { PharmacyService } from '../service/pharmacy.service';

@Controller('pharmacy')
@UseGuards(BusinessMembershipGuard)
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
    @Body() body: any,
  ) {
    return this.pharmacyService.createPatient(
      businessId,
      body,
    );
  }

  // PUT /api/pharmacy/:businessId/patients/:id
  @Put(':businessId/patients/:id')
  updatePatient(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.pharmacyService.updatePatient(
      businessId,
      id,
      body,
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
    @Body() body: any,
  ) {
    return this.pharmacyService.createTreatment(
      businessId,
      body,
    );
  }

  // PUT /api/pharmacy/:businessId/treatments/:id
  @Put(':businessId/treatments/:id')
  updateTreatment(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.pharmacyService.updateTreatment(
      businessId,
      id,
      body,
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
