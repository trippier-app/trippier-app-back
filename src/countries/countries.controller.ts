import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CountriesService } from './countries.service';
import { SetCountryDto } from './dto/set-country.dto';
import { RequestWithUser } from '../common/request-with-user.interface';

@ApiTags('countries')
@Controller('countries')
export class CountriesController {
  constructor(private readonly countriesService: CountriesService) {}

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Countries the caller has flagged' })
  @Get()
  findMine(@Request() req: RequestWithUser) {
    return this.countriesService.findAll(req.user.id);
  }

  @ApiOperation({ summary: 'Countries another user has flagged; every account is public' })
  @Get('user/:userId')
  findForUser(@Param('userId', ParseIntPipe) userId: number) {
    return this.countriesService.findAll(userId);
  }

  @ApiOperation({ summary: 'How many people flagged a country, in each state' })
  @ApiResponse({ status: 400, description: 'Country code is not ISO 3166-1 alpha-2.' })
  @Get('stats/:code')
  stats(@Param('code') code: string) {
    return this.countriesService.stats(code);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Flag a country as wanted or done' })
  @ApiResponse({ status: 400, description: 'Country code is not ISO 3166-1 alpha-2.' })
  @Put(':code')
  set(
    @Request() req: RequestWithUser,
    @Param('code') code: string,
    @Body() setCountryDto: SetCountryDto,
  ) {
    return this.countriesService.set(req.user.id, code, setCountryDto.status);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: "Clear a country's flag" })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':code')
  clear(@Request() req: RequestWithUser, @Param('code') code: string) {
    return this.countriesService.clear(req.user.id, code);
  }
}
