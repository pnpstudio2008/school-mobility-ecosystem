import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateVehicleDto {
  @IsString()
  registrationNumber!: string;

  @IsIn(['SCHOOL_BUS', 'PRIVATE_VAN'])
  category!: 'SCHOOL_BUS' | 'PRIVATE_VAN';

  @IsString()
  model!: string;

  @IsInt()
  @Min(4)
  seatingCapacity!: number;

  @IsIn(['SCHOOL_OWNED', 'VENDOR_OWNED'])
  ownershipType!: 'SCHOOL_OWNED' | 'VENDOR_OWNED';

  @IsOptional()
  @IsUUID()
  assignedDriverId?: string;

  @IsOptional()
  documentInfo?: Record<string, any>;
}

export class UpdateVehicleDto {
  @IsOptional()
  @IsIn(['AVAILABLE', 'ON_TRIP', 'MAINTENANCE', 'INACTIVE'])
  availabilityStatus?: 'AVAILABLE' | 'ON_TRIP' | 'MAINTENANCE' | 'INACTIVE';

  @IsOptional()
  @IsUUID()
  assignedDriverId?: string;

  @IsOptional()
  @IsString()
  model?: string;
}

export class CreateDriverDto {
  @IsString()
  fullName!: string;

  @IsString()
  mobileNumber!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsString()
  licenseNumber!: string;

  @IsString()
  licenseValidity!: string;

  @IsOptional()
  @IsUUID()
  assignedVehicleId?: string;
}

export class RouteStopInputDto {
  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsString()
  stopName!: string;

  @IsInt()
  @Min(1)
  stopOrder!: number;

  @IsNumber()
  latitude!: number;

  @IsNumber()
  longitude!: number;

  @IsOptional()
  @IsInt()
  @Min(25)
  @Max(500)
  geofenceRadiusM?: number;

  @IsString()
  expectedArrivalTime!: string;
}

export class CreateRouteDto {
  @IsString()
  name!: string;

  @IsIn(['MORNING', 'AFTERNOON'])
  direction!: 'MORNING' | 'AFTERNOON';

  @IsString()
  startingPoint!: string;

  @IsString()
  destination!: string;

  @IsNumber()
  startLat!: number;

  @IsNumber()
  startLng!: number;

  @IsNumber()
  destLat!: number;

  @IsNumber()
  destLng!: number;

  @IsOptional()
  @IsUUID()
  assignedVehicleId?: string;

  @IsOptional()
  @IsUUID()
  assignedDriverId?: string;

  @IsOptional()
  @IsString()
  scheduledStartTime?: string;

  @IsOptional()
  @IsArray()
  operatingDays?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RouteStopInputDto)
  stops?: RouteStopInputDto[];
}

export class AssignStudentRoutesDto {
  @IsUUID()
  studentId!: string;

  @IsOptional()
  @IsUUID()
  morningRouteId?: string | null;

  @IsOptional()
  @IsUUID()
  afternoonRouteId?: string | null;

  @IsOptional()
  @IsUUID()
  morningStopId?: string | null;

  @IsOptional()
  @IsUUID()
  afternoonStopId?: string | null;
}
