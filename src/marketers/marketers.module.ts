import { Module } from '@nestjs/common';
import { PrismaModule } from '@app/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformAdminGuard } from '../auth/guards/platform-admin.guard';
import { MarketersController } from './controller/marketers.controller';
import { MarketerGuard } from './marketer.guard';
import { MarketersService } from './service/marketers.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [MarketersController],
  providers: [MarketersService, MarketerGuard, PlatformAdminGuard],
})
export class MarketersModule {}
