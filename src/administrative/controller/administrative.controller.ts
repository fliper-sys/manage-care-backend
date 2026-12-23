import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';

import { AdministrativeService } from '../service/administrative.service';

@Controller('administrative')
@UseGuards(BusinessMembershipGuard)
export class AdministrativeController {
  constructor(
    private readonly administrativeService: AdministrativeService,
  ) {}

  /**
   * Auth context populated by the existing authentication/
   * business-membership middleware or guard.
   */
  private user(req: any) {
    return req.user;
  }

  private membership(req: any) {
    return req.businessMembership;
  }

  private entitlement(req: any) {
    return req.entitlement;
  }

  /**
   * The service's paged-list methods receive page and limit.
   */
  private pagination(query: any) {
    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(query?.limit) || 20),
    );

    return {
      page,
      limit,
      offset: (page - 1) * limit,
    };
  }

  // ============================================================
  // DASHBOARD
  // ============================================================

  @Get(':businessId/dashboard')
  getDashboard(
    @Param('businessId') businessId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getDashboard(
      businessId,
      this.user(req),
      this.membership(req),
      this.entitlement(req),
    );
  }

  // ============================================================
  // CLIENTS
  // ============================================================

  @Get(':businessId/clients')
  getClients(
    @Param('businessId') businessId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getClients(
      businessId,
      this.user(req),
      this.membership(req),
      query,
      this.pagination(query),
    );
  }

  @Post(':businessId/clients')
  createClient(
    @Param('businessId') businessId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createClient(
      businessId,
      this.user(req),
      this.membership(req),
      this.entitlement(req),
      body,
    );
  }

  @Get(':businessId/clients/:clientId')
  getClient(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getClient(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
    );
  }

  @Get(':businessId/clients/:clientId/security')
  getClientSecurity(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getClientSecurity(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
    );
  }

  @Put(':businessId/clients/:clientId/security/passcode')
  rotateClientPasscode(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.rotateClientPasscode(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
    );
  }

  @Put(':businessId/clients/:clientId/credentials')
  updateClientCredentials(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.updateClientCredentials(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Post(':businessId/clients/:clientId/credentials/reveal')
  revealClientCredentials(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.revealClientCredentials(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Patch(':businessId/clients/:clientId')
  updateClient(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.updateClient(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Delete(':businessId/clients/:clientId')
  archiveClient(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.archiveClient(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
    );
  }

  @Post(':businessId/clients/:clientId/restore')
  restoreClient(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.restoreClient(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
      this.entitlement(req),
    );
  }

  // ============================================================
  // STAFFING AND CLIENT WORKERS
  // ============================================================

  @Get(':businessId/staffing')
  getStaffing(
    @Param('businessId') businessId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getStaffing(
      businessId,
      this.membership(req),
    );
  }

  @Put(':businessId/clients/:clientId/workers/:workerId')
  assignWorkerToClient(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Param('workerId') workerId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.assignWorkerToClient(
      businessId,
      clientId,
      workerId,
      this.user(req),
      this.membership(req),
    );
  }

  @Delete(':businessId/clients/:clientId/workers/:workerId')
  unassignWorkerFromClient(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Param('workerId') workerId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.unassignWorkerFromClient(
      businessId,
      clientId,
      workerId,
      this.user(req),
      this.membership(req),
    );
  }

  // ============================================================
  // CALENDAR
  // ============================================================

  @Get(':businessId/calendar')
  getCalendar(
    @Param('businessId') businessId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getCalendar(
      businessId,
      this.user(req),
      this.membership(req),
      query,
    );
  }

  @Post(':businessId/calendar-events')
  createCalendarEvent(
    @Param('businessId') businessId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createCalendarEvent(
      businessId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  // ============================================================
  // CLIENT FOLDERS
  // ============================================================

  @Get(':businessId/clients/:clientId/folders')
  getClientFolders(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getClientFolders(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
    );
  }

  @Post(':businessId/clients/:clientId/folders')
  createClientFolder(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createClientFolder(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  // ============================================================
  // DOCUMENTS
  // ============================================================

  @Get(':businessId/clients/:clientId/documents')
  getClientDocuments(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getClientDocuments(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
      query,
      this.pagination(query),
    );
  }

  @Post(':businessId/clients/:clientId/documents')
  createClientDocument(
    @Param('businessId') businessId: string,
    @Param('clientId') clientId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createClientDocument(
      businessId,
      clientId,
      this.user(req),
      this.membership(req),
      this.entitlement(req),
      body,
    );
  }

  @Get(':businessId/documents/:documentId/versions')
  getDocumentVersions(
    @Param('businessId') businessId: string,
    @Param('documentId') documentId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getDocumentVersions(
      businessId,
      documentId,
      this.user(req),
      this.membership(req),
    );
  }

  @Post(':businessId/documents/:documentId/versions')
  createDocumentVersion(
    @Param('businessId') businessId: string,
    @Param('documentId') documentId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createDocumentVersion(
      businessId,
      documentId,
      this.user(req),
      this.membership(req),
      this.entitlement(req),
      body,
    );
  }

  @Get(':businessId/documents/:documentId/download')
  downloadDocument(
    @Param('businessId') businessId: string,
    @Param('documentId') documentId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.downloadDocument(
      businessId,
      documentId,
      this.user(req),
      this.membership(req),
    );
  }

  @Get(':businessId/documents/:documentId/versions/:versionId/download')
  downloadDocumentVersion(
    @Param('businessId') businessId: string,
    @Param('documentId') documentId: string,
    @Param('versionId') versionId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.downloadDocumentVersion(
      businessId,
      documentId,
      versionId,
      this.user(req),
      this.membership(req),
    );
  }

  @Post(':businessId/documents/:documentId/assignments')
  assignDocument(
    @Param('businessId') businessId: string,
    @Param('documentId') documentId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.assignDocument(
      businessId,
      documentId,
      this.user(req),
      this.membership(req),
      body,
      req.io,
    );
  }

  // ============================================================
  // TASKS
  // ============================================================

  @Get(':businessId/tasks')
  getTasks(
    @Param('businessId') businessId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getTasks(
      businessId,
      this.user(req),
      this.membership(req),
      query,
      this.pagination(query),
    );
  }

  @Post(':businessId/tasks')
  createTask(
    @Param('businessId') businessId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createTask(
      businessId,
      this.user(req),
      this.membership(req),
      body,
      req.io,
    );
  }

  @Get(':businessId/tasks/:taskId/comments')
  getTaskComments(
    @Param('businessId') businessId: string,
    @Param('taskId') taskId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getTaskComments(
      businessId,
      taskId,
      this.user(req),
      this.membership(req),
    );
  }

  @Post(':businessId/tasks/:taskId/comments')
  createTaskComment(
    @Param('businessId') businessId: string,
    @Param('taskId') taskId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createTaskComment(
      businessId,
      taskId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Patch(':businessId/tasks/:taskId')
  updateTask(
    @Param('businessId') businessId: string,
    @Param('taskId') taskId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.updateTask(
      businessId,
      taskId,
      this.user(req),
      this.membership(req),
      body,
      req.io,
    );
  }

  @Post(':businessId/tasks/:taskId/submit')
  submitTask(
    @Param('businessId') businessId: string,
    @Param('taskId') taskId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.submitTask(
      businessId,
      taskId,
      this.user(req),
      body,
      req.io,
    );
  }

  @Post(':businessId/tasks/:taskId/review')
  reviewTask(
    @Param('businessId') businessId: string,
    @Param('taskId') taskId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.reviewTask(
      businessId,
      taskId,
      this.user(req),
      this.membership(req),
      body,
      req.io,
    );
  }

  // ============================================================
  // FINANCIAL ENTRIES
  // ============================================================

  @Get(':businessId/financial-entries')
  getFinancialEntries(
    @Param('businessId') businessId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getFinancialEntries(
      businessId,
      this.membership(req),
      query,
      this.pagination(query),
    );
  }

  @Post(':businessId/financial-entries')
  createFinancialEntry(
    @Param('businessId') businessId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createFinancialEntry(
      businessId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Patch(':businessId/financial-entries/:entryId')
  updateFinancialEntry(
    @Param('businessId') businessId: string,
    @Param('entryId') entryId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.updateFinancialEntry(
      businessId,
      entryId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  // ============================================================
  // INVOICES
  // ============================================================

  @Get(':businessId/invoices')
  getInvoices(
    @Param('businessId') businessId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getInvoices(
      businessId,
      this.membership(req),
      this.pagination(query),
    );
  }

  @Post(':businessId/invoices')
  createInvoice(
    @Param('businessId') businessId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createInvoice(
      businessId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Get(':businessId/invoices/:invoiceId')
  getInvoice(
    @Param('businessId') businessId: string,
    @Param('invoiceId') invoiceId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.getInvoice(
      businessId,
      invoiceId,
      this.membership(req),
    );
  }

  @Post(':businessId/invoices/:invoiceId/send')
  sendInvoice(
    @Param('businessId') businessId: string,
    @Param('invoiceId') invoiceId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.sendInvoice(
      businessId,
      invoiceId,
      this.user(req),
      this.membership(req),
    );
  }

  @Post(':businessId/invoices/:invoiceId/void')
  voidInvoice(
    @Param('businessId') businessId: string,
    @Param('invoiceId') invoiceId: string,
    @Req() req: any,
  ) {
    return this.administrativeService.voidInvoice(
      businessId,
      invoiceId,
      this.user(req),
      this.membership(req),
    );
  }

  @Post(':businessId/invoices/:invoiceId/payments')
  recordInvoicePayment(
    @Param('businessId') businessId: string,
    @Param('invoiceId') invoiceId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.recordInvoicePayment(
      businessId,
      invoiceId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Post(':businessId/invoices/:invoiceId/email')
  emailInvoice(
    @Param('businessId') businessId: string,
    @Param('invoiceId') invoiceId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.emailInvoice(
      businessId,
      invoiceId,
      this.user(req),
      this.membership(req),
      body,
      req.sendMail,
    );
  }

  // ============================================================
  // OBLIGATIONS
  // ============================================================

  @Get(':businessId/obligations')
  getObligations(
    @Param('businessId') businessId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getObligations(
      businessId,
      this.user(req),
      this.membership(req),
      query,
      this.pagination(query),
    );
  }

  @Post(':businessId/obligations')
  createObligation(
    @Param('businessId') businessId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.createObligation(
      businessId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  @Post(':businessId/obligations/:obligationId/complete')
  completeObligation(
    @Param('businessId') businessId: string,
    @Param('obligationId') obligationId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.administrativeService.completeObligation(
      businessId,
      obligationId,
      this.user(req),
      this.membership(req),
      body,
    );
  }

  // ============================================================
  // ACTIVITY
  // ============================================================

  @Get(':businessId/activity')
  getActivity(
    @Param('businessId') businessId: string,
    @Query() query: any,
    @Req() req: any,
  ) {
    return this.administrativeService.getActivity(
      businessId,
      this.membership(req),
      query,
      this.pagination(query),
    );
  }
}