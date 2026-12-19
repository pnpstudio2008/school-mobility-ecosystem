import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import {
  EndTripDto,
  RecordBatchEventsDto,
  RecordStudentEventDto,
  StartTripDto,
} from './trips.dto';
import { TripsService } from './trips.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Post('start')
  @Roles('DRIVER')
  start(@CurrentUser() user: AuthenticatedUser, @Body() dto: StartTripDto) {
    return this.tripsService.startTrip(user, dto);
  }

  @Get(':id')
  @Roles('DRIVER', 'SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN')
  getOne(@Param('id') id: string) {
    return this.tripsService.getTripHydration(id);
  }

  @Post(':id/events')
  @Roles('DRIVER', 'SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN')
  recordEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RecordStudentEventDto,
  ) {
    return this.tripsService.recordStudentEvent(user, id, dto);
  }

  @Post(':id/events/batch')
  @Roles('DRIVER')
  recordBatch(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RecordBatchEventsDto,
  ) {
    return this.tripsService.recordBatchEvents(user, id, dto);
  }

  @Post(':id/end')
  @Roles('DRIVER', 'SCHOOL_ADMIN', 'SUPER_ADMIN')
  end(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: EndTripDto,
  ) {
    return this.tripsService.endTrip(user, id, dto);
  }
}
