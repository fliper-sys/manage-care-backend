import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Req,
} from '@nestjs/common';

import { SubscriptionsService } from '../service/subscriptions.service';

import { ActivateSubscriptionDto } from '../dto/create-subscription.dto';
import { SyncSubscriptionDto } from '../dto/create-subscription.dto';
import { SubscriptionActionDto } from '../dto/create-subscription.dto';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  // --------------------------------------------------
  // GET BUSINESS SUBSCRIPTION
  // GET /subscriptions/business/:businessId
  // --------------------------------------------------

  @Get('business/:businessId')
  async getBusinessSubscription(
    @Req() req: any,
    @Param('businessId') businessId: string,
  ) {
    return this.subscriptionsService.getBusinessSubscription(
      req.user.id,
      businessId,
    );
  }

  // --------------------------------------------------
  // GET USER SUBSCRIPTION
  // GET /subscriptions/user/:userId
  // --------------------------------------------------

  @Get('user/:userId')
  async getUserSubscription(
    @Req() req: any,
    @Param('userId') userId: string,
  ) {
    return this.subscriptionsService.getUserSubscription(
      req.user.id,
      userId,
    );
  }

  // --------------------------------------------------
  // ACTIVATE SUBSCRIPTION
  // POST /subscriptions/activate
  // --------------------------------------------------

  @Post('activate')
  async activateSubscription(
    @Req() req: any,
    @Body() dto: ActivateSubscriptionDto,
  ) {
    return this.subscriptionsService.activateSubscription(
      req.user.id,
      dto,
    );
  }

  // --------------------------------------------------
  // SYNC BUSINESS SUBSCRIPTION
  // POST /subscriptions/business/:businessId/sync
  // --------------------------------------------------

  @Post('business/:businessId/sync')
  async syncSubscriptionToBusiness(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Body() dto: SyncSubscriptionDto,
  ) {
    return this.subscriptionsService.syncSubscriptionToBusiness(
      req.user.id,
      businessId,
      dto,
    );
  }

  // --------------------------------------------------
  // EXPIRE SUBSCRIPTION
  // POST /subscriptions/expire
  // --------------------------------------------------

  @Post('expire')
  async expireSubscription(
    @Req() req: any,
    @Body() dto: SubscriptionActionDto,
  ) {
    return this.subscriptionsService.expireSubscription(
      req.user.id,
      dto,
    );
  }

  // --------------------------------------------------
  // CANCEL SUBSCRIPTION
  // POST /subscriptions/cancel
  // --------------------------------------------------

  @Post('cancel')
  async cancelSubscription(
    @Req() req: any,
    @Body() dto: SubscriptionActionDto,
  ) {
    return this.subscriptionsService.cancelSubscription(
      req.user.id,
      dto,
    );
  }

  // --------------------------------------------------
  // VALIDATE SUBSCRIPTION
  // POST /subscriptions/validate
  // --------------------------------------------------

  @Post('validate')
  async validateSubscription(
    @Req() req: any,
    @Body() dto: SubscriptionActionDto,
  ) {
    return this.subscriptionsService.validateSubscription(
      req.user.id,
      dto,
    );
  }

  // --------------------------------------------------
  // SUBSCRIPTION HISTORY
  // GET /subscriptions/history
  // --------------------------------------------------

  @Get('history')
  async getSubscriptionHistory(
    @Req() req: any,
    @Query('businessId') businessId?: string,
    @Query('userId') userId?: string,
  ) {
    return this.subscriptionsService.getSubscriptionHistory(
      req.user.id,
      businessId,
      userId,
    );
  }

  // --------------------------------------------------
  // SUBSCRIPTION EVENTS
  // GET /subscriptions/events
  // --------------------------------------------------

  @Get('events')
  async getSubscriptionEvents(
    @Req() req: any,
    @Query('userId') userId?: string,
    @Query('businessId') businessId?: string,
  ) {
    return this.subscriptionsService.getSubscriptionEvents(
      req.user.id,
      userId,
      businessId,
    );
  }
}