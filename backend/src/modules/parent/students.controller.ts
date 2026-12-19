import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { ParentService } from './parent.service';

@UseGuards(JwtAuthGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly parentService: ParentService) {}

  @Get(':id')
  getStudent(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.parentService.getStudentById(user, id);
  }
}
