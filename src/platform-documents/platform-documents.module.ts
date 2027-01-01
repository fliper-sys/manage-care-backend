import { Module } from '@nestjs/common';
import { PrismaModule } from '@app/common';
import { PlatformDocumentsController } from './controller/platform-documents.controller';
import { PlatformDocumentsService } from './service/platform-documents.service';

@Module({
  imports: [PrismaModule],
  controllers: [PlatformDocumentsController],
  providers: [PlatformDocumentsService],
})
export class PlatformDocumentsModule {}
