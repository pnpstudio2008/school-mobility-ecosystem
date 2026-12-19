import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { RecordLocationDto } from './tracking.dto';
import { TrackingService } from './tracking.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Post('location')
  @Roles('DRIVER')
  recordLocation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordLocationDto,
  ) {
    return this.trackingService.recordLocation(user, dto);
  }

  @Get(':tripId')
  @Roles('PARENT', 'DRIVER', 'SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN')
  getTripTracking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId') tripId: string,
    @Query('studentId') studentId?: string,
  ) {
    return this.trackingService.getTripTracking(user, tripId, studentId);
  }
}
