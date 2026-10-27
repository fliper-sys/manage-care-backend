import { Module } from '@nestjs/common';
import { InvoicesService } from './service/invoices.service';
import { InvoicesController } from './controller/invoices.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';

@Module({
  imports: [
    PrismaModule,
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
