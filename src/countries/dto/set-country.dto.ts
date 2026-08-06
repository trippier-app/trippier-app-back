import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CountryVisit } from '@prisma/client';

export class SetCountryDto {
  @ApiProperty({ enum: CountryVisit, example: CountryVisit.DONE })
  @IsEnum(CountryVisit)
  status: CountryVisit;
}
