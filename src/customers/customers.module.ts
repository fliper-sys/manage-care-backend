import { Module } from '@nestjs/common';
import { CustomersService } from './service/customers.service';
import { CustomersController } from './controller/customers.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';

@Module({
  imports: [
    PrismaModule, 
  ],
  controllers: [CustomersController],
  providers: [CustomersService],
})
export class CustomersModule {}
