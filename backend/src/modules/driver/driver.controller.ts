import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DriverService } from './driver.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('DRIVER')
@Controller('driver')
export class DriverController {
  constructor(private readonly driverService: DriverService) {}

  @Get('dashboard')
  getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getDashboard(user);
  }

  @Get('routes/:id/students')
  getRouteStudents(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') routeId: string,
  ) {
    return this.driverService.getAssignedRouteStudents(user, routeId);
  }
}
