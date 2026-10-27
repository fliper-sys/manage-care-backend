import { Module } from '@nestjs/common';
import { DrinkService } from './service/drink.service';
import { DrinkController } from './controller/drink.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';

@Module({
  imports: [
    PrismaModule,
  ],
  controllers: [DrinkController],
  providers: [DrinkService],
})
export class DrinkModule {}
