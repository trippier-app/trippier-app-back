import {
  Body,
  Controller,
  Post,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  NotFoundException,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendDto } from './dto/resend.dto';
import { VerifyDto } from './dto/verify.dto';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { RequestWithUser } from '../common/request-with-user.interface';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private usersService: UsersService,
  ) {}

  @ApiOperation({ summary: 'Login user' })
  @ApiResponse({ status: 200, description: 'Return JWT access token and user info.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'Email not verified.' })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto.email, loginDto.password);
  }

  @ApiOperation({ summary: 'Register new user and mail a verification code' })
  @ApiResponse({ status: 201, description: 'Account created, awaiting verification.' })
  @ApiResponse({ status: 409, description: 'Email already exists.' })
  @Post('register')
  register(@Body() registerDto: RegisterDto, @Ip() ip: string) {
    return this.authService.register(registerDto.email, registerDto.password, registerDto.name, ip);
  }

  @ApiOperation({ summary: 'Confirm an email with its verification code' })
  @ApiResponse({ status: 200, description: 'Return JWT access token and user info.' })
  @ApiResponse({ status: 401, description: 'Invalid or expired verification code.' })
  @HttpCode(HttpStatus.OK)
  @Post('verify')
  verify(@Body() verifyDto: VerifyDto) {
    return this.authService.verify(verifyDto.email, verifyDto.code);
  }

  @ApiOperation({ summary: 'Mail a fresh verification code' })
  @ApiResponse({ status: 200, description: 'Code sent again.' })
  @ApiResponse({ status: 404, description: 'No account for this email.' })
  @ApiResponse({ status: 409, description: 'Email already verified.' })
  @HttpCode(HttpStatus.OK)
  @Post('resend')
  resend(@Body() resendDto: ResendDto, @Ip() ip: string) {
    return this.authService.resendCode(resendDto.email, ip);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ status: 200, description: 'Return current user profile.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  async getProfile(@Request() req: RequestWithUser) {
    const user = await this.usersService.findOne(req.user.id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }
}
