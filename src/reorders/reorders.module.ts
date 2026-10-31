import { Module } from '@nestjs/common';
import { ReordersService } from './service/reorders.service';
import { ReordersController } from './controller/reorders.controller';
import { PrismaModule } from '@app/common';
import { BusinessMembershipGuard } from 'src/auth/guards/business-membership.guard';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { AuthModule } from 'src/auth/auth.module';

@Module({
  imports:[PrismaModule, AuthModule],
  controllers: [ReordersController],
  providers: [ReordersService, JwtAuthGuard, BusinessMembershipGuard],
  exports:[ReordersService]
})
export class ReordersModule {}
