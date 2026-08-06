import { IsString, IsOptional, IsEnum, IsArray, IsInt } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MapVisibility } from '@prisma/client';

export class CreateMapDto {
  @ApiProperty({ example: 'My Trip to Paris' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ example: '🇫🇷' })
  @IsString()
  @IsOptional()
  icon?: string;

  @ApiPropertyOptional({ example: 'A wonderful journey...' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ enum: MapVisibility, default: MapVisibility.PRIVATE })
  @IsEnum(MapVisibility)
  @IsOptional()
  visibility?: MapVisibility;

  @ApiPropertyOptional({ example: [2, 7], description: 'Only read when visibility is SELECTED' })
  @IsArray()
  @IsInt({ each: true })
  @IsOptional()
  allowedUserIds?: number[];
}
