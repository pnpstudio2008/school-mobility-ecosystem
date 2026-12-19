import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { ParentService } from './parent.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PARENT')
@Controller('parent')
export class ParentController {
  constructor(private readonly parentService: ParentService) {}

  @Get('children')
  getChildren(@CurrentUser() user: AuthenticatedUser) {
    return this.parentService.getChildrenDashboard(user);
  }

  @Get('history')
  getHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.parentService.getJourneyHistory(user);
  }
}
