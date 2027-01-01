import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/decorators/public.decorator';
import { PlatformAdminGuard } from '../../auth/guards/platform-admin.guard';
import { MarketerGuard } from '../marketer.guard';
import { MarketersService } from '../service/marketers.service';
import {
  AdjustBalanceDto,
  ApproveReferralDto,
  ChangePasswordDto,
  CreateMarketerDto,
  CreditRewardDto,
  MarketerLoginDto,
  RegisterReferredBusinessDto,
  RegisterReferredUserDto,
  RejectReferralDto,
  RewardConfigDto,
  SetPasswordDto,
  UpdateMarketerDto,
} from '../dto/marketers.dto';

@Controller('marketers')
export class MarketersController {
  constructor(private readonly service: MarketersService) {}

  // ---- public
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: MarketerLoginDto) {
    return this.service.login(dto.email, dto.password);
  }

  // ---- the signed-in marketer
  @UseGuards(MarketerGuard)
  @Get('me')
  me(@Req() req: any) {
    return this.service.get(req.user.id);
  }

  @UseGuards(MarketerGuard)
  @Get('me/referrals')
  async myReferrals(@Req() req: any) {
    return this.service.referralsFor(req.user.email);
  }

  @UseGuards(MarketerGuard)
  @Post('me/password')
  @HttpCode(200)
  changeMyPassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    return this.service.changePassword(
      req.user.id,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @UseGuards(MarketerGuard)
  @Post('me/register-user')
  registerUser(@Req() req: any, @Body() dto: RegisterReferredUserDto) {
    return this.service.registerUser(req.user.id, dto);
  }

  @UseGuards(MarketerGuard)
  @Post('me/register-business')
  registerBusiness(@Req() req: any, @Body() dto: RegisterReferredBusinessDto) {
    return this.service.registerBusiness(req.user.id, dto);
  }

  // ---- platform admin
  @UseGuards(PlatformAdminGuard)
  @Get('overview')
  overview() {
    return this.service.overview();
  }

  @UseGuards(PlatformAdminGuard)
  @Get('reward-config')
  config() {
    return this.service.config();
  }

  @UseGuards(PlatformAdminGuard)
  @Put('reward-config')
  setConfig(@Req() req: any, @Body() dto: RewardConfigDto) {
    return this.service.setConfig(dto, req.user.id);
  }

  @UseGuards(PlatformAdminGuard)
  @Get('referrals')
  referrals(@Query('marketerEmail') marketerEmail: string) {
    return this.service.referralsFor(marketerEmail ?? '');
  }

  @UseGuards(PlatformAdminGuard)
  @Post('referrals/:id/approve')
  @HttpCode(200)
  approve(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveReferralDto,
  ) {
    return this.service.approveReferral(id, dto.commissionAmount, req.user.id);
  }

  @UseGuards(PlatformAdminGuard)
  @Post('referrals/:id/reject')
  @HttpCode(200)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectReferralDto) {
    return this.service.rejectReferral(id, dto.reason);
  }

  @UseGuards(PlatformAdminGuard)
  @Post('rewards/credit')
  @HttpCode(200)
  credit(@Req() req: any, @Body() dto: CreditRewardDto) {
    return this.service.creditReward(dto, req.user.id);
  }

  @UseGuards(PlatformAdminGuard)
  @Get()
  list() {
    return this.service.list();
  }

  @UseGuards(PlatformAdminGuard)
  @Post()
  create(@Body() dto: CreateMarketerDto) {
    return this.service.create(dto);
  }

  @UseGuards(PlatformAdminGuard)
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMarketerDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(PlatformAdminGuard)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }

  @UseGuards(PlatformAdminGuard)
  @Post(':id/password')
  @HttpCode(200)
  setPassword(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetPasswordDto) {
    return this.service.setPassword(id, dto.newPassword);
  }

  @UseGuards(PlatformAdminGuard)
  @Post(':id/balance')
  @HttpCode(200)
  balance(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdjustBalanceDto) {
    return this.service.adjustBalance(id, dto);
  }
}
