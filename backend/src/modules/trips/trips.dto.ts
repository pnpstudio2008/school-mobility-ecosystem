import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export const STUDENT_EVENT_TYPES = [
  'PICKED_UP',
  'NOT_COMING',
  'SELF',
  'DROPPED_AT_SCHOOL',
  'PICKED_FROM_SCHOOL',
  'DROPPED_AT_HOME',
  'PENDING',
  'EXCEPTION',
  'CORRECTION',
] as const;

export const CONFIRMATION_SOURCES = [
  'GEOFENCE_AUTO',
  'MANUAL',
  'SYSTEM',
  'ADMIN_CORRECTION',
] as const;

export const SYNC_STATUSES = ['SYNCED', 'OFFLINE_SYNCED'] as const;

export class StartTripDto {
  @IsUUID()
  routeId!: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsNumber()
  accuracyM?: number;
}

export class RecordStudentEventDto {
  @IsUUID()
  studentId!: string;

  @IsIn(STUDENT_EVENT_TYPES)
  eventType!: (typeof STUDENT_EVENT_TYPES)[number];

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsIn(CONFIRMATION_SOURCES)
  confirmationSource?: (typeof CONFIRMATION_SOURCES)[number];

  @IsOptional()
  @IsIn(SYNC_STATUSES)
  syncStatus?: (typeof SYNC_STATUSES)[number];

  @IsOptional()
  @IsString()
  eventTimestamp?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  supersedesEventId?: string;

  @IsOptional()
  @IsIn(STUDENT_EVENT_TYPES)
  correctedStatus?: (typeof STUDENT_EVENT_TYPES)[number];
}

export class RecordBatchEventsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordStudentEventDto)
  events!: RecordStudentEventDto[];
}

export class EndTripDto {
  @IsOptional()
  @IsBoolean()
  forceException?: boolean;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}
