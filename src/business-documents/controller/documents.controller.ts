import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { DocumentsService, Membership } from '../service/documents.service';
import { CreateDocumentDto, DocumentDataDto } from '../dto/documents.dto';

interface Req_ {
  user: { id: string };
  businessMembership?: Membership;
}

/** Replacement for Firestore businesses/{businessId}/{collection}/{id}. */
@Controller('documents')
@UseGuards(BusinessMembershipGuard)
export class DocumentsController {
  constructor(private readonly service: DocumentsService) {}

  // GET /api/documents/:businessId/:collection?where={"status":"active"}&limit=&offset=
  @Get(':businessId/:collection')
  list(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('collection') c: string,
    @Query('where') where?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.service.list(b, c, { where, limit, offset });
  }

  @Get(':businessId/:collection/:id')
  get(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('collection') c: string,
    @Param('id') id: string,
  ) {
    return this.service.get(b, c, id);
  }

  @Post(':businessId/:collection')
  create(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('collection') c: string,
    @Body() dto: CreateDocumentDto,
    @Req() req: Req_,
  ) {
    return this.service.create(
      b,
      c,
      req.user.id,
      dto.id,
      dto.data,
      req.businessMembership,
    );
  }

  @Put(':businessId/:collection/:id')
  set(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('collection') c: string,
    @Param('id') id: string,
    @Body() dto: DocumentDataDto,
    @Req() req: Req_,
  ) {
    return this.service.set(
      b,
      c,
      id,
      req.user.id,
      dto.data,
      req.businessMembership,
    );
  }

  @Patch(':businessId/:collection/:id')
  merge(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('collection') c: string,
    @Param('id') id: string,
    @Body() dto: DocumentDataDto,
    @Req() req: Req_,
  ) {
    return this.service.merge(b, c, id, dto.data, req.businessMembership);
  }

  @Delete(':businessId/:collection/:id')
  remove(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('collection') c: string,
    @Param('id') id: string,
    @Req() req: Req_,
  ) {
    return this.service.remove(b, c, id, req.businessMembership);
  }
}
