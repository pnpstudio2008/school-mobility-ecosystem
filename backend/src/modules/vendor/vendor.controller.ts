import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import {
  AssignStudentRoutesDto,
  CreateDriverDto,
  CreateRouteDto,
  CreateVehicleDto,
  UpdateVehicleDto,
} from './vendor.dto';
import { VendorService } from './vendor.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('VENDOR', 'SUPER_ADMIN')
@Controller('vendor')
export class VendorController {
  constructor(private readonly vendorService: VendorService) {}

  @Get('fleet')
  getFleet(
    @CurrentUser() user: AuthenticatedUser,
    @Query('vendorId') vendorId?: string,
  ) {
    return this.vendorService.getFleetDashboard(user, vendorId);
  }

  @Post('vehicles')
  createVehicle(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateVehicleDto,
  ) {
    return this.vendorService.createVehicle(user, dto);
  }

  @Patch('vehicles/:id')
  updateVehicle(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    return this.vendorService.updateVehicle(user, id, dto);
  }

  @Post('drivers')
  createDriver(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateDriverDto,
  ) {
    return this.vendorService.createDriver(user, dto);
  }

  @Post('routes')
  createRoute(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRouteDto,
  ) {
    return this.vendorService.createRoute(user, dto);
  }

  @Post('allocations')
  assignStudentRoutes(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AssignStudentRoutesDto,
  ) {
    return this.vendorService.assignStudentRoutes(user, dto);
  }
}
