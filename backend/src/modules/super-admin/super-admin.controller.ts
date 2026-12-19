import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { SuperAdminService } from './super-admin.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
@Controller('admin')
export class SuperAdminController {
  constructor(private readonly superAdminService: SuperAdminService) {}

  @Get('overview')
  overview() {
    return this.superAdminService.getOverview();
  }

  @Post('schools')
  createSchool(@CurrentUser() user: AuthenticatedUser, @Body() body: any) {
    return this.superAdminService.createSchool(user, body);
  }

  @Post('vendors')
  createVendor(@CurrentUser() user: AuthenticatedUser, @Body() body: any) {
    return this.superAdminService.createVendor(user, body);
  }

  @Post('users')
  provisionUser(@CurrentUser() user: AuthenticatedUser, @Body() body: any) {
    return this.superAdminService.provisionUser(user, body);
  }
}
