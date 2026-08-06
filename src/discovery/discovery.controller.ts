import { Controller, Get, Param, ParseIntPipe, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { DiscoveryService } from './discovery.service';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { RequestWithOptionalUser, RequestWithUser } from '../common/request-with-user.interface';

@ApiTags('discovery')
@Controller('discovery')
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({ summary: 'Users holding places the caller also saved' })
  @Get('shared')
  findShared(@Request() req: RequestWithUser) {
    return this.discoveryService.findSharedPois(req.user.id);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Another user's public page" })
  @ApiResponse({ status: 404, description: 'No such user.' })
  @Get('users/:userId')
  findPublicProfile(
    @Request() req: RequestWithOptionalUser,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.discoveryService.findPublicProfile(userId, req.user?.id ?? null);
  }
}
