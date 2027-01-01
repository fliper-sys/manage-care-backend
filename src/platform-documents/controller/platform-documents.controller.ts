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
} from '@nestjs/common';
import { Caller, PlatformDocumentsService } from '../service/platform-documents.service';
import { CreateDocumentDto, DocumentDataDto } from '../dto/platform-documents.dto';

interface Req_ {
  user: Caller;
}

/** Replacement for top-level Firestore collections such as batch_operations. */
@Controller('platform-documents')
export class PlatformDocumentsController {
  constructor(private readonly service: PlatformDocumentsService) {}

  @Get(':collection')
  list(
    @Param('collection') c: string,
    @Req() req: Req_,
    @Query('where') where?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.service.list(c, req.user, { where, limit, offset });
  }

  @Get(':collection/:id')
  get(@Param('collection') c: string, @Param('id') id: string, @Req() req: Req_) {
    return this.service.get(c, id, req.user);
  }

  @Post(':collection')
  create(
    @Param('collection') c: string,
    @Body() dto: CreateDocumentDto,
    @Req() req: Req_,
  ) {
    return this.service.create(c, req.user, dto.id, dto.data);
  }

  @Put(':collection/:id')
  set(
    @Param('collection') c: string,
    @Param('id') id: string,
    @Body() dto: DocumentDataDto,
    @Req() req: Req_,
  ) {
    return this.service.set(c, id, req.user, dto.data);
  }

  @Patch(':collection/:id')
  merge(
    @Param('collection') c: string,
    @Param('id') id: string,
    @Body() dto: DocumentDataDto,
    @Req() req: Req_,
  ) {
    return this.service.merge(c, id, req.user, dto.data);
  }

  @Delete(':collection/:id')
  remove(@Param('collection') c: string, @Param('id') id: string, @Req() req: Req_) {
    return this.service.remove(c, id, req.user);
  }
}
