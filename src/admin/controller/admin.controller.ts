import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import { AdminService } from '../service/admin.service';

import {
  UpdateAdminUserDto,
  UpdateAdminBusinessDto,
  BusinessRestrictionDto,
  DeleteRecordDto,
  GrantSubscriptionDto,
  ApproveSubscriptionDto,
  DeclineSubscriptionDto,
  ApprovePaymentTransactionDto,
  BroadcastNotificationDto,
  CreateAdminEmailDto,
  UpdateAdminEmailDto,
  CreateInternalWorkerDto,
  UpdateInternalWorkerDto,
  ChangeInternalWorkerPasswordDto,
  CreateCompanyExpenseDto,
  AdminDateFilterDto,
  CreateAdminWorkItemDto,
  UpdateAdminWorkItemDto,
  WorkerWorkItemStatusDto,
  UpdateAdminSettingsDto,
} from '../dto/create-admin.dto';

// Adjust these imports to your existing authentication implementation.
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PlatformAdminGuard } from '../../auth/guards/platform-admin.guard';

@Controller('admin')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ─── Dashboard ─────────────────────────────────────

  @Get('dashboard')
  getDashboard() {
    return this.adminService.getDashboard();
  }

  // ─── Business management ───────────────────────────

  @Get('businesses/:id')
  getBusiness(@Param('id') id: string) {
    return this.adminService.getBusiness(id);
  }

  @Get('businesses/:id/daily-sales')
  getDailySales(
    @Param('id') id: string,
    @Query('date') date?: string,
  ) {
    return this.adminService.getDailySales(id, date);
  }

  @Patch('businesses/:id')
  updateBusiness(
    @Param('id') id: string,
    @Body() dto: UpdateAdminBusinessDto,
  ) {
    return this.adminService.updateBusiness(id, dto);
  }

  @Post('businesses/:id/restriction')
  restrictBusiness(
    @Param('id') id: string,
    @Body() dto: BusinessRestrictionDto,
    @Req() req: any,
  ) {
    return this.adminService.setBusinessRestriction(
      id,
      dto,
      req.user?.id,
    );
  }

  @Post('businesses/:id/delete')
  deleteBusiness(
    @Param('id') id: string,
    @Body() dto: DeleteRecordDto,
    @Req() req: any,
  ) {
    return this.adminService.deleteBusiness(
      id,
      req.user?.id,
      dto.reason,
    );
  }

  @Post('businesses/:id/restore')
  restoreBusiness(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.adminService.restoreBusiness(
      id,
      req.user?.id,
    );
  }

  @Post('businesses/:businessId/members/:userId/remove')
  removeBusinessMember(
    @Param('businessId') businessId: string,
    @Param('userId') userId: string,
  ) {
    return this.adminService.removeBusinessMember(
      businessId,
      userId,
    );
  }

  // ─── Business subscriptions ────────────────────────

  @Post('businesses/:id/grant-subscription')
  grantBusinessSubscription(
    @Param('id') id: string,
    @Body() dto: GrantSubscriptionDto,
    @Req() req: any,
  ) {
    return this.adminService.grantBusinessSubscription(
      id,
      dto,
      req.user?.id,
      req.app.get('io'),
    );
  }

  @Post('businesses/:id/decline-subscription')
  declineBusinessSubscription(
    @Param('id') id: string,
    @Body() dto: DeclineSubscriptionDto,
  ) {
    return this.adminService.declineBusinessSubscription(
      id,
      dto.reason,
    );
  }

  @Get('businesses/:id/subscriptions')
  getBusinessSubscriptions(@Param('id') id: string) {
    return this.adminService.getBusinessSubscriptions(id);
  }

  // ─── User management ───────────────────────────────

  @Get('users/:id')
  getUser(@Param('id') id: string) {
    return this.adminService.getUser(id);
  }

  @Patch('users/:id')
  updateUser(
    @Param('id') id: string,
    @Body() dto: UpdateAdminUserDto,
  ) {
    return this.adminService.updateUser(id, dto);
  }

  @Post('users/:id/delete')
  deleteUser(
    @Param('id') id: string,
    @Body() dto: DeleteRecordDto,
    @Req() req: any,
  ) {
    return this.adminService.deleteUser(
      id,
      req.user?.id,
      dto.reason,
    );
  }

  @Post('users/:id/restore')
  restoreUser(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.adminService.restoreUser(
      id,
      req.user?.id,
    );
  }

  // ─── Worker subscription grants ────────────────────

  @Post('workers/:id/subscription')
  grantWorkerSubscription(@Param('id') id: string) {
    return this.adminService.grantWorkerSubscription(id);
  }

  @Post('businesses/:businessId/workers/subscription')
  grantBusinessWorkersSubscription(
    @Param('businessId') businessId: string,
  ) {
    return this.adminService.grantBusinessWorkersSubscription(
      businessId,
    );
  }

  // ─── Subscription requests ─────────────────────────

  @Get('subscription-requests')
  getSubscriptionRequests() {
    return this.adminService.getSubscriptionRequests();
  }

  @Post('subscription-requests/:id/approve')
  approveSubscriptionRequest(
    @Param('id') id: string,
    @Body() dto: ApproveSubscriptionDto,
  ) {
    return this.adminService.approveSubscriptionRequest(
      id,
      dto.durationDays,
    );
  }

  @Post('subscription-requests/:id/decline')
  declineSubscriptionRequest(
    @Param('id') id: string,
    @Body() dto: DeclineSubscriptionDto,
  ) {
    return this.adminService.declineSubscriptionRequest(
      id,
      dto.reason,
    );
  }

  // ─── Payment transactions ──────────────────────────

  @Get('payments')
  getPayments(@Query() filters: AdminDateFilterDto) {
    return this.adminService.getPayments(filters);
  }

  @Post('payment-transactions/:id/approve')
  approvePaymentTransaction(
    @Param('id') id: string,
    @Body() dto: ApprovePaymentTransactionDto,
  ) {
    return this.adminService.approvePaymentTransaction(
      id,
      dto,
    );
  }

  @Post('payment-transactions/:id/decline')
  declinePaymentTransaction(
    @Param('id') id: string,
    @Body() dto: DeclineSubscriptionDto,
  ) {
    return this.adminService.declinePaymentTransaction(
      id,
      dto.reason,
    );
  }

  // ─── Notifications ─────────────────────────────────

  @Post('notifications/broadcast')
  @HttpCode(HttpStatus.CREATED)
  broadcastNotification(
    @Body() dto: BroadcastNotificationDto,
    @Req() req: any,
  ) {
    return this.adminService.broadcastNotification(
      dto,
      req.app.get('io'),
    );
  }

  @Get('notifications')
  listNotifications(@Query('unread') unread?: string) {
    return this.adminService.listAdminNotifications(unread === 'true');
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  markAllNotificationsRead() {
    return this.adminService.markAllAdminNotificationsRead();
  }

  @Delete('notifications/read')
  deleteReadNotifications() {
    return this.adminService.deleteReadAdminNotifications();
  }

  @Patch('notifications/:id/read')
  markNotificationRead(@Param('id') id: string) {
    return this.adminService.markAdminNotificationRead(id);
  }

  @Delete('notifications/:id')
  deleteNotification(@Param('id') id: string) {
    return this.adminService.deleteAdminNotification(id);
  }

  // ─── Admin email logs ──────────────────────────────

  @Get('emails')
  getEmails() {
    return this.adminService.getEmails();
  }

  @Post('emails')
  @HttpCode(HttpStatus.CREATED)
  createEmail(
    @Body() dto: CreateAdminEmailDto,
    @Req() req: any,
  ) {
    return this.adminService.createEmail(
      dto,
      req.user?.id,
    );
  }

  @Patch('emails/:id')
  updateEmail(
    @Param('id') id: string,
    @Body() dto: UpdateAdminEmailDto,
  ) {
    return this.adminService.updateEmail(id, dto);
  }

  // ─── Internal workers ──────────────────────────────

  @Get('internal-workers')
  getInternalWorkers() {
    return this.adminService.getInternalWorkers();
  }

  // Keep /me routes before any future :id routes.
  @Get('internal-workers/me')
  getMyInternalWorker(@Req() req: any) {
    return this.adminService.getMyInternalWorker(
      req.user.id,
    );
  }

  @Put('internal-workers/me/password')
  changeMyInternalWorkerPassword(
    @Req() req: any,
    @Body() dto: ChangeInternalWorkerPasswordDto,
  ) {
    return this.adminService.changeMyInternalWorkerPassword(
      req.user.id,
      dto,
    );
  }

  @Post('internal-workers')
  @HttpCode(HttpStatus.CREATED)
  createInternalWorker(
    @Body() dto: CreateInternalWorkerDto,
    @Req() req: any,
  ) {
    return this.adminService.createInternalWorker(
      dto,
      req.user?.id,
    );
  }

  @Put('internal-workers/:id')
  updateInternalWorker(
    @Param('id') id: string,
    @Body() dto: UpdateInternalWorkerDto,
    @Req() req: any,
  ) {
    return this.adminService.updateInternalWorker(
      id,
      dto,
      req.user?.id,
    );
  }

  // ─── Company expenses ──────────────────────────────

  @Get('company-expenses')
  getCompanyExpenses(
    @Query() filters: AdminDateFilterDto,
  ) {
    return this.adminService.getCompanyExpenses(filters);
  }

  @Post('company-expenses')
  @HttpCode(HttpStatus.CREATED)
  createCompanyExpense(
    @Body() dto: CreateCompanyExpenseDto,
    @Req() req: any,
  ) {
    return this.adminService.createCompanyExpense(
      dto,
      req.user?.id,
    );
  }

  // ─── Admin settings ────────────────────────────────

  @Get('settings')
  getSettings() {
    return this.adminService.getSettings();
  }

  @Put('settings')
  updateSettings(
    @Body() body: any,
    @Req() req: any,
  ) {
    // The original Express endpoint accepts the settings object
    // directly as req.body, rather than { settings: ... }.
    return this.adminService.updateSettings(
      body,
      req.user?.id,
    );
  }

  // ─── Work items ────────────────────────────────────

  @Get('work-items')
  getWorkItems() {
    return this.adminService.getWorkItems();
  }

  @Get('work-items/mine')
  getMyWorkItems(@Req() req: any) {
    return this.adminService.getMyWorkItems(
      req.user.id,
    );
  }

  @Post('work-items')
  @HttpCode(HttpStatus.CREATED)
  createWorkItem(
    @Body() dto: CreateAdminWorkItemDto,
    @Req() req: any,
  ) {
    return this.adminService.createWorkItem(
      dto,
      req.user?.id,
    );
  }

  @Patch('work-items/:id/worker-status')
  updateWorkerWorkItemStatus(
    @Param('id') id: string,
    @Body() dto: WorkerWorkItemStatusDto,
    @Req() req: any,
  ) {
    return this.adminService.updateWorkerWorkItemStatus(
      id,
      req.user.id,
      dto.status,
    );
  }

  @Patch('work-items/:id')
  updateWorkItem(
    @Param('id') id: string,
    @Body() dto: UpdateAdminWorkItemDto,
    @Req() req: any,
  ) {
    return this.adminService.updateWorkItem(
      id,
      dto,
      req.user?.id,
    );
  }
}