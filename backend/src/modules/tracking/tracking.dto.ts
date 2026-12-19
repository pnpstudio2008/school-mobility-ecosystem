import { IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class RecordLocationDto {
  @IsUUID()
  tripId!: string;

  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsOptional()
  @IsNumber()
  speedKmh?: number;

  @IsOptional()
  @IsNumber()
  heading?: number;

  @IsOptional()
  @IsNumber()
  accuracyM?: number;

  @IsOptional()
  @IsString()
  recordedAt?: string;
}
