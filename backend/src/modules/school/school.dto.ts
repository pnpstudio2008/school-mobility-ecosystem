import { IsBoolean, IsEmail, IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateStudentDto {
  @IsString()
  admissionNumber!: string;

  @IsString()
  fullName!: string;

  @IsString()
  className!: string;

  @IsString()
  section!: string;

  @IsOptional()
  @IsBoolean()
  transportEligible?: boolean;

  @IsString()
  pickupAddress!: string;

  @IsNumber()
  pickupLat!: number;

  @IsNumber()
  pickupLng!: number;

  @IsString()
  dropAddress!: string;

  @IsNumber()
  dropLat!: number;

  @IsNumber()
  dropLng!: number;

  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @IsOptional()
  @IsString()
  guardianName?: string;

  @IsOptional()
  @IsString()
  guardianPhone?: string;

  @IsOptional()
  @IsEmail()
  guardianEmail?: string;

  @IsOptional()
  @IsString()
  guardianRelationship?: string;
}

export class UpdateStudentDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  className?: string;

  @IsOptional()
  @IsString()
  section?: string;

  @IsOptional()
  @IsBoolean()
  transportEligible?: boolean;

  @IsOptional()
  @IsString()
  pickupAddress?: string;

  @IsOptional()
  @IsNumber()
  pickupLat?: number;

  @IsOptional()
  @IsNumber()
  pickupLng?: number;

  @IsOptional()
  @IsString()
  dropAddress?: string;

  @IsOptional()
  @IsNumber()
  dropLat?: number;

  @IsOptional()
  @IsNumber()
  dropLng?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
