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
  Injectable,
  CanActivate,
  ExecutionContext,
  BadRequestException,
} from '@nestjs/common';

import { AdministrativeService } from '../service/administrative.service';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { isUuid } from '../constants/administrative.helpers';

@Injectable()
export class AdministrativeEntitlementGuard implements CanActivate {
  constructor(
    private readonly administrativeService: AdministrativeService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();

    const businessId = req.params.businessId;

    if (!isUuid(businessId)) {
      throw new BadRequestException(
        'businessId must be a valid id',
      );
    }

    req.entitlement =
      await this.administrativeService.assertEntitlement(
        businessId,
      );

    return true;
  }
}

@Controller('administrative')
@UseGuards(
  BusinessMembershipGuard,
  AdministrativeEntitlementGuard,
)
export class AdministrativeController {
  constructor(
    private readonly administrativeService: AdministrativeService,
  ) {}

  /**
   * Equivalent to the pagination middleware used by the Express router.
   * If your existing NestJS pagination utility already populates req.pagination,
   * this method will retain its values.
   */
  private preparePagination(req: any) {
    if (req.pagination) return;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 20),
    );

    req.pagination = {
      page,
      limit,
      offset: (page - 1) * limit,
    };
  }

  @Get(':businessId/dashboard')
  dashboard(@Req() req: any) {
    return this.administrativeService.dashboard(req);
  }

  // ── Clients ──────────────────────────────────────────────

  @Get(':businessId/clients')
  listClients(@Req() req: any) {
    this.preparePagination(req);
    return this.administrativeService.listClients(req);
  }

  @Get(':businessId/staffing')
  staffing(@Req() req: any) {
    return this.administrativeService.staffing(req);
  }

  @Get(':businessId/calendar')
  calendar(@Req() req: any) {
    return this.administrativeService.calendar(req);
  }

  @Post(':businessId/calendar-events')
  createCalendarEvent(@Req() req: any) {
    return this.administrativeService.createCalendarEvent(req);
  }

  @Post(':businessId/clients')
  createClient(@Req() req: any) {
    return this.administrativeService.createClient(req);
  }

  @Get(':businessId/clients/:clientId')
  getClient(@Req() req: any) {
    return this.administrativeService.getClient(req);
  }

  @Get(':businessId/clients/:clientId/security')
  getClientSecurity(@Req() req: any) {
    return this.administrativeService.getClientSecurity(req);
  }

  @Put(':businessId/clients/:clientId/security/passcode')
  rotateClientPasscode(@Req() req: any) {
    return this.administrativeService.rotateClientPasscode(req);
  }

  @Put(':businessId/clients/:clientId/credentials')
  updateClientCredentials(@Req() req: any) {
    return this.administrativeService.updateClientCredentials(req);
  }

  @Post(':businessId/clients/:clientId/credentials/reveal')
  revealClientCredentials(@Req() req: any) {
    return this.administrativeService.revealClientCredentials(req);
  }

  @Patch(':businessId/clients/:clientId')
  updateClient(@Req() req: any) {
    return this.administrativeService.updateClient(req);
  }

  @Delete(':businessId/clients/:clientId')
  archiveClient(@Req() req: any) {
    return this.administrativeService.archiveClient(req);
  }

  @Post(':businessId/clients/:clientId/restore')
  restoreClient(@Req() req: any) {
    return this.administrativeService.restoreClient(req);
  }

  @Put(':businessId/clients/:clientId/workers/:workerId')
  assignWorker(@Req() req: any) {
    return this.administrativeService.assignWorker(req);
  }

  @Delete(':businessId/clients/:clientId/workers/:workerId')
  unassignWorker(@Req() req: any) {
    return this.administrativeService.unassignWorker(req);
  }

  // ── Folders ──────────────────────────────────────────────

  @Get(':businessId/clients/:clientId/folders')
  listFolders(@Req() req: any) {
    return this.administrativeService.listFolders(req);
  }

  @Post(':businessId/clients/:clientId/folders')
  createFolder(@Req() req: any) {
    return this.administrativeService.createFolder(req);
  }

  // ── Documents ────────────────────────────────────────────

  @Get(':businessId/clients/:clientId/documents')
  listDocuments(@Req() req: any) {
    this.preparePagination(req);
    return this.administrativeService.listDocuments(req);
  }

  @Post(':businessId/clients/:clientId/documents')
  createDocument(@Req() req: any) {
    return this.administrativeService.createDocument(req);
  }

  // ── Document versions and downloads ────────────────────

@Get(':businessId/documents/:documentId/versions')
getDocumentVersions(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('documentId') documentId: string,
) {
  return this.administrativeService.getDocumentVersions(
    req,
    businessId,
    documentId,
  );
}

@Post(':businessId/documents/:documentId/versions')
createDocumentVersion(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('documentId') documentId: string,
  @Body() body: any,
) {
  return this.administrativeService.createDocumentVersion(
    req,
    businessId,
    documentId,
    body,
  );
}

@Get(':businessId/documents/:documentId/download')
getDocumentDownload(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('documentId') documentId: string,
) {
  return this.administrativeService.getDocumentDownload(
    req,
    businessId,
    documentId,
  );
}

@Get(':businessId/documents/:documentId/versions/:versionId/download')
getDocumentVersionDownload(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('documentId') documentId: string,
  @Param('versionId') versionId: string,
) {
  return this.administrativeService.getDocumentVersionDownload(
    req,
    businessId,
    documentId,
    versionId,
  );
}

@Post(':businessId/documents/:documentId/assignments')
assignDocument(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('documentId') documentId: string,
  @Body() body: any,
) {
  return this.administrativeService.assignDocument(
    req,
    businessId,
    documentId,
    body,
  );
}

// ── Tasks ──────────────────────────────────────────────

@Get(':businessId/tasks')
getTasks(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Query() query: any,
) {
  return this.administrativeService.getTasks(
    req,
    businessId,
    query,
  );
}

@Post(':businessId/tasks')
createTask(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Body() body: any,
) {
  return this.administrativeService.createTask(
    req,
    businessId,
    body,
  );
}

@Get(':businessId/tasks/:taskId/comments')
getTaskComments(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('taskId') taskId: string,
) {
  return this.administrativeService.getTaskComments(
    req,
    businessId,
    taskId,
  );
}

@Post(':businessId/tasks/:taskId/comments')
createTaskComment(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('taskId') taskId: string,
  @Body() body: any,
) {
  return this.administrativeService.createTaskComment(
    req,
    businessId,
    taskId,
    body,
  );
}

@Patch(':businessId/tasks/:taskId')
updateTask(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('taskId') taskId: string,
  @Body() body: any,
) {
  return this.administrativeService.updateTask(
    req,
    businessId,
    taskId,
    body,
  );
}

@Post(':businessId/tasks/:taskId/submit')
submitTask(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('taskId') taskId: string,
  @Body() body: any,
) {
  return this.administrativeService.submitTask(
    req,
    businessId,
    taskId,
    body,
  );
}

@Post(':businessId/tasks/:taskId/review')
reviewTask(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('taskId') taskId: string,
  @Body() body: any,
) {
  return this.administrativeService.reviewTask(
    req,
    businessId,
    taskId,
    body,
  );
}

// ── Financial entries ──────────────────────────────────

@Get(':businessId/financial-entries')
getFinancialEntries(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Query() query: any,
) {
  return this.administrativeService.getFinancialEntries(
    req,
    businessId,
    query,
  );
}

@Post(':businessId/financial-entries')
createFinancialEntry(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Body() body: any,
) {
  return this.administrativeService.createFinancialEntry(
    req,
    businessId,
    body,
  );
}

@Patch(':businessId/financial-entries/:entryId')
updateFinancialEntry(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('entryId') entryId: string,
  @Body() body: any,
) {
  return this.administrativeService.updateFinancialEntry(
    req,
    businessId,
    entryId,
    body,
  );
}

// ── Invoices ───────────────────────────────────────────

@Get(':businessId/invoices')
getInvoices(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Query() query: any,
) {
  return this.administrativeService.getInvoices(
    req,
    businessId,
    query,
  );
}

@Post(':businessId/invoices')
createInvoice(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Body() body: any,
) {
  return this.administrativeService.createInvoice(
    req,
    businessId,
    body,
  );
}

@Get(':businessId/invoices/:invoiceId')
getInvoice(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('invoiceId') invoiceId: string,
) {
  return this.administrativeService.getInvoice(
    req,
    businessId,
    invoiceId,
  );
}

@Post(':businessId/invoices/:invoiceId/send')
sendInvoice(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('invoiceId') invoiceId: string,
) {
  return this.administrativeService.sendInvoice(
    req,
    businessId,
    invoiceId,
  );
}

@Post(':businessId/invoices/:invoiceId/void')
voidInvoice(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('invoiceId') invoiceId: string,
) {
  return this.administrativeService.voidInvoice(
    req,
    businessId,
    invoiceId,
  );
}

@Post(':businessId/invoices/:invoiceId/payments')
recordInvoicePayment(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('invoiceId') invoiceId: string,
  @Body() body: any,
) {
  return this.administrativeService.recordInvoicePayment(
    req,
    businessId,
    invoiceId,
    body,
  );
}

@Post(':businessId/invoices/:invoiceId/email')
emailInvoice(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('invoiceId') invoiceId: string,
  @Body() body: any,
) {
  return this.administrativeService.emailInvoice(
    req,
    businessId,
    invoiceId,
    body,
  );
}

// ── Obligations ────────────────────────────────────────

@Get(':businessId/obligations')
getObligations(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Query() query: any,
) {
  return this.administrativeService.getObligations(
    req,
    businessId,
    query,
  );
}

@Post(':businessId/obligations')
createObligation(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Body() body: any,
) {
  return this.administrativeService.createObligation(
    req,
    businessId,
    body,
  );
}

@Post(':businessId/obligations/:obligationId/complete')
completeObligation(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Param('obligationId') obligationId: string,
  @Body() body: any,
) {
  return this.administrativeService.completeObligation(
    req,
    businessId,
    obligationId,
    body,
  );
}

// ── Activity ───────────────────────────────────────────

@Get(':businessId/activity')
getActivity(
  @Req() req: any,
  @Param('businessId') businessId: string,
  @Query() query: any,
) {
  return this.administrativeService.getActivity(
    req,
    businessId,
    query,
  );
}
}