import { Module } from '@nestjs/common';
import { ReordersService } from './service/reorders.service';
import { ReordersController } from './controller/reorders.controller';
import { PrismaModule } from '@app/common';

@Module({
  imports:[PrismaModule],
  controllers: [ReordersController],
  providers: [ReordersService],
  exports:[ReordersService]
})
export class ReordersModule {}
