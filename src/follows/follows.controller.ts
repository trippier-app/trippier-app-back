import {
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FollowsService } from './follows.service';
import { RequestWithUser } from '../common/request-with-user.interface';

@ApiTags('follows')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('follows')
export class FollowsController {
  constructor(private readonly followsService: FollowsService) {}

  @ApiOperation({ summary: 'People the caller follows' })
  @Get('following')
  listFollowing(@Request() req: RequestWithUser) {
    return this.followsService.listFollowing(req.user.id);
  }

  @ApiOperation({ summary: 'People following the caller' })
  @Get('followers')
  listFollowers(@Request() req: RequestWithUser) {
    return this.followsService.listFollowers(req.user.id);
  }

  @ApiOperation({ summary: 'How the caller stands with another user' })
  @Get(':userId')
  relationship(@Request() req: RequestWithUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.followsService.relationship(req.user.id, userId);
  }

  @ApiOperation({ summary: 'Follow a user' })
  @ApiResponse({ status: 400, description: 'A user cannot follow themselves.' })
  @ApiResponse({ status: 404, description: 'No such user.' })
  @Post(':userId')
  follow(@Request() req: RequestWithUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.followsService.follow(req.user.id, userId);
  }

  @ApiOperation({ summary: 'Stop following a user' })
  @Delete(':userId')
  unfollow(@Request() req: RequestWithUser, @Param('userId', ParseIntPipe) userId: number) {
    return this.followsService.unfollow(req.user.id, userId);
  }
}
