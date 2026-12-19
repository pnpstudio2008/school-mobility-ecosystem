import { Module } from '@nestjs/common';
import { ParentController } from './parent.controller';
import { ParentService } from './parent.service';
import { StudentsController } from './students.controller';

@Module({
  controllers: [ParentController, StudentsController],
  providers: [ParentService],
  exports: [ParentService],
})
export class ParentModule {}
