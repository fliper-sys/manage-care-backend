import { Module } from '@nestjs/common';
import { ReordersService } from './reorders.service';
import { ReordersController } from './reorders.controller';

@Module({
  controllers: [ReordersController],
  providers: [ReordersService],
})
export class ReordersModule {}
