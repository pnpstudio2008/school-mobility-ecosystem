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
import { CreateStudentDto, UpdateStudentDto } from './school.dto';
import { SchoolService } from './school.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SCHOOL_ADMIN', 'SUPER_ADMIN')
@Controller('school')
export class SchoolController {
  constructor(private readonly schoolService: SchoolService) {}

  @Get('dashboard')
  getDashboard(
    @CurrentUser() user: AuthenticatedUser,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolService.getDashboard(user, schoolId);
  }

  @Get('students')
  listStudents(@CurrentUser() user: AuthenticatedUser) {
    return this.schoolService.listStudents(user);
  }

  @Post('students')
  createStudent(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudentDto,
  ) {
    return this.schoolService.createStudent(user, dto);
  }

  @Patch('students/:id')
  updateStudent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.schoolService.updateStudent(user, id, dto);
  }

  @Get('reports')
  getReports(
    @CurrentUser() user: AuthenticatedUser,
    @Query('type') type?: string,
    @Query('date') date?: string,
  ) {
    return this.schoolService.getReports(user, type, date);
  }
}
