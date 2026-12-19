import { IsIn, IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';

export const EMERGENCY_TYPES = [
  'VEHICLE_BREAKDOWN',
  'GPS_FAILURE',
  'INTERNET_FAILURE',
  'STUDENT_ABSENT',
  'STUDENT_NOT_AT_STOP',
  'INCORRECT_CONFIRMATION',
  'ROUTE_DEVIATION',
  'UNRESOLVED_STUDENT',
  'SOS',
] as const;

export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

export class CreateEmergencyDto {
  @IsOptional()
  @IsUUID()
  tripId?: string;

  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsIn(EMERGENCY_TYPES)
  emergencyType!: (typeof EMERGENCY_TYPES)[number];

  @IsOptional()
  @IsIn(SEVERITIES)
  severity?: (typeof SEVERITIES)[number];

  @IsString()
  description!: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}

export class UpdateEmergencyStatusDto {
  @IsIn(['ACKNOWLEDGED', 'RESOLVED'])
  status!: 'ACKNOWLEDGED' | 'RESOLVED';

  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}
