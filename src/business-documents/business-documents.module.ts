import { Module } from '@nestjs/common';
import { PrismaModule } from '@app/common';
import { DocumentsController } from './controller/documents.controller';
import { DocumentsService } from './service/documents.service';

@Module({
  imports: [PrismaModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
})
export class BusinessDocumentsModule {}
