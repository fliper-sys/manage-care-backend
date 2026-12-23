import { PrismaModule } from '@app/common';
import { Module } from '@nestjs/common';
import { BusinessesController } from './controller/businesses.controller';
import { SessionController } from './controller/session.controller';
import { BusinessesService } from './service/businesses.service';

@Module({
  imports: [PrismaModule],
  controllers: [BusinessesController, SessionController],
  providers: [BusinessesService],
  exports: [BusinessesService],
})
export class BusinessesModule {}
