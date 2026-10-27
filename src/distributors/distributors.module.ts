import { Module } from '@nestjs/common';
import { DistributorsService } from './service/distributors.service';
import { DistributorsController } from './controller/distributors.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';

@Module({
  imports: [
    PrismaModule, 
  ],
  controllers: [DistributorsController],
  providers: [DistributorsService],
})
export class DistributorsModule {}
