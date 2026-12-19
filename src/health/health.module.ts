import { Module } from '@nestjs/common';
import { PrismaModule } from '@app/common';
import { HealthController } from './health.controller';

@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
})
export class HealthModule {}
