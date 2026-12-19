import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { CreateEmergencyDto, UpdateEmergencyStatusDto } from './emergencies.dto';
import { EmergenciesService } from './emergencies.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('emergencies')
export class EmergenciesController {
  constructor(private readonly emergenciesService: EmergenciesService) {}

  @Post()
  @Roles('DRIVER', 'SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN')
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateEmergencyDto) {
    return this.emergenciesService.create(user, dto);
  }

  @Get()
  @Roles('DRIVER', 'SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.emergenciesService.list(user);
  }

  @Patch(':id/status')
  @Roles('SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN')
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateEmergencyStatusDto,
  ) {
    return this.emergenciesService.updateStatus(user, id, dto);
  }
}
