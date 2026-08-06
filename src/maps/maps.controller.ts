import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  ParseIntPipe,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { MapsService } from './maps.service';
import { CreateMapDto } from './dto/create-map.dto';
import { UpdateMapDto } from './dto/update-map.dto';
import { AddPoiDto } from './dto/add-poi.dto';
import { UpdatePoiDto } from './dto/update-poi.dto';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Map } from '@prisma/client';
import { RequestWithOptionalUser, RequestWithUser } from '../common/request-with-user.interface';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';

@ApiTags('maps')
@Controller('maps')
export class MapsController {
  constructor(private readonly mapsService: MapsService) {}

  @Get('nearby')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Get all saved POIs near a location' })
  async findNearby(
    @Request() req: RequestWithUser,
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('radius') radius?: string,
  ) {
    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    const parsedRadius = radius ? parseFloat(radius) : undefined;
    if (
      isNaN(parsedLat) ||
      isNaN(parsedLng) ||
      (parsedRadius !== undefined && isNaN(parsedRadius))
    ) {
      throw new BadRequestException('lat, lng, and radius must be valid numbers');
    }
    return await this.mapsService.findNearbyPois(req.user.id, parsedLat, parsedLng, parsedRadius);
  }

  @Get('other/:userid')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get another user's maps that the caller may see" })
  async findUserVisibleMaps(
    @Request() req: RequestWithOptionalUser,
    @Param('userid', ParseIntPipe) userId: number,
  ) {
    return await this.mapsService.findUserVisibleMaps(userId, req.user?.id ?? null);
  }

  @Get('other/:userid/:mapid')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get one of another user's maps, if the caller may see it" })
  async findUserVisibleMap(
    @Request() req: RequestWithOptionalUser,
    @Param('userid', ParseIntPipe) userId: number,
    @Param('mapid', ParseIntPipe) mapId: number,
  ) {
    return await this.mapsService.findUserVisibleMap(userId, mapId, req.user?.id ?? null);
  }

  @Get('other/:userid/:mapid/pois/:poiId')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get one POI of another user's map, if the caller may see it" })
  async findUserVisibleMapPoiDetails(
    @Request() req: RequestWithOptionalUser,
    @Param('userid', ParseIntPipe) userId: number,
    @Param('mapid', ParseIntPipe) mapId: number,
    @Param('poiId') poiId: string,
  ) {
    return await this.mapsService.findUserVisibleMapPoiDetails(
      userId,
      mapId,
      poiId,
      req.user?.id ?? null,
    );
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Create a new map (Owner only)' })
  async create(@Request() req: RequestWithUser, @Body() createMapDto: CreateMapDto) {
    return await this.mapsService.create(req.user.id, createMapDto);
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Get all maps for the current user (Owner only)' })
  async findAll(@Request() req: RequestWithUser): Promise<
    (Pick<
      Map,
      'id' | 'title' | 'icon' | 'description' | 'visibility' | 'createdAt' | 'updatedAt'
    > & {
      allowedUserIds: number[];
      pois: {
        place_id: string;
        name: string;
        lat: number;
        lng: number;
        rating: number | null;
        user_ratings_total: number | null;
      }[];
    })[]
  > {
    return await this.mapsService.findAll(req.user.id);
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Get a specific map details (Owner or Public)' })
  async findOne(@Request() req: RequestWithUser, @Param('id', ParseIntPipe) id: number) {
    return await this.mapsService.findOne(id, req.user.id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Update a map (Owner only)' })
  async update(
    @Request() req: RequestWithUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateMapDto: UpdateMapDto,
  ) {
    return await this.mapsService.update(id, req.user.id, updateMapDto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Delete a map (Owner only)' })
  async remove(@Request() req: RequestWithUser, @Param('id', ParseIntPipe) id: number) {
    return await this.mapsService.remove(id, req.user.id);
  }

  @Post(':id/pois')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Add a POI to a map (Owner only)' })
  async addPoi(
    @Request() req: RequestWithUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() addPoiDto: AddPoiDto,
  ) {
    return await this.mapsService.addPoi(id, req.user.id, addPoiDto);
  }

  @Patch(':id/pois/:poiId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({
    summary: 'Update a POI in a map (e.g. personal description) (Owner only)',
  })
  async updatePoi(
    @Request() req: RequestWithUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('poiId') poiId: string,
    @Body() updatePoiDto: UpdatePoiDto,
  ) {
    return await this.mapsService.updatePoi(id, poiId, req.user.id, updatePoiDto);
  }

  @Get(':id/pois/:poiId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({
    summary: 'Get details of a specific POI in a map (Owner or Public)',
  })
  async getPoiDetails(
    @Request() req: RequestWithUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('poiId') poiId: string,
  ) {
    return await this.mapsService.findPoiDetails(id, poiId, req.user.id);
  }

  @Delete(':id/pois/:poiId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Remove a POI from a map (Owner only)' })
  async removePoi(
    @Request() req: RequestWithUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('poiId') poiId: string,
  ) {
    return await this.mapsService.removePoi(id, poiId, req.user.id);
  }
}
