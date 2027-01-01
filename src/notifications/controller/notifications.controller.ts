import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { NotificationsService } from '../service/notifications.service';
import {
  PushPreferencesDto,
  RegisterDeviceDto,
  SendNotificationDto,
} from '../dto/notifications.dto';

type AuthedRequest = Request & { user: { id: string } };

@Controller('push')
export class PushController {
  constructor(private readonly service: NotificationsService) {}

  @Post('register')
  register(@Req() req: AuthedRequest, @Body() dto: RegisterDeviceDto) {
    return this.service.registerDevice(req.user.id, dto);
  }

  @Get('devices')
  devices(@Req() req: AuthedRequest) {
    return this.service.listDevices(req.user.id);
  }

  @Delete('device/:deviceId')
  unregister(@Req() req: AuthedRequest, @Param('deviceId') deviceId: string) {
    return this.service.unregisterDevice(req.user.id, deviceId);
  }

  @Put('preferences')
  preferences(@Req() req: AuthedRequest, @Body() dto: PushPreferencesDto) {
    return this.service.setPushEnabled(req.user.id, dto.push_enabled);
  }

  @Post('send')
  @HttpCode(201)
  send(@Req() req: AuthedRequest, @Body() dto: SendNotificationDto) {
    return this.service.send(req.user.id, dto);
  }
}

// Static segments (unread, read-all) are declared before the :param routes.
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get('unread/:userId')
  unread(
    @Req() req: AuthedRequest,
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.unread(req.user.id, userId, parseInt(limit ?? '', 10));
  }

  @Put('read-all/:userId')
  readAll(@Req() req: AuthedRequest, @Param('userId') userId: string) {
    return this.service.markAllRead(req.user.id, userId);
  }

  @Put(':id/read')
  read(@Req() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.service.markRead(req.user.id, id);
  }

  @Get(':userId')
  list(
    @Req() req: AuthedRequest,
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.service.list(req.user.id, userId, {
      limit: parseInt(limit ?? '', 10),
      offset: parseInt(offset ?? '', 10),
      unreadOnly: unreadOnly === 'true',
    });
  }

  @Delete(':id')
  remove(@Req() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.service.remove(req.user.id, id);
  }
}
