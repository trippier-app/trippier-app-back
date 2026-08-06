import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';
import { JwtService } from '@nestjs/jwt';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

jest.mock('bcryptjs');

describe('AuthService', () => {
  let service: AuthService;

  const mockUsersService = {
    findOneByEmail: jest.fn(),
    createUnverified: jest.fn(),
    setVerificationCode: jest.fn(),
    markVerified: jest.fn(),
    remove: jest.fn(),
  };

  const mockJwtService = {
    signAsync: jest.fn(),
  };

  const mockMailService = {
    sendOtpCode: jest.fn(),
  };

  const createdAt = new Date('2026-01-01T00:00:00Z');

  const verifiedUser = {
    id: 1,
    email: 'test@example.com',
    password: 'hashedPassword',
    name: 'Test',
    role: 'USER',
    verified: true,
    verificationCode: null,
    verificationCodeExpiresAt: null,
    createdAt,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: MailService, useValue: mockMailService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('should throw ConflictException if user already exists', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue({ id: 1, email: 'test@example.com' });

      await expect(service.register('test@example.com', 'password')).rejects.toThrow(
        ConflictException,
      );
      expect(mockUsersService.createUnverified).not.toHaveBeenCalled();
    });

    it('should create an unverified account and mail a six-digit code', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(null);
      mockUsersService.createUnverified.mockResolvedValue({ ...verifiedUser, verified: false });

      const result = await service.register('test@example.com', 'password', 'Test', '10.0.0.1');

      expect(result).toEqual({ status: 'verification_required', email: 'test@example.com' });
      expect(mockUsersService.createUnverified).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'test@example.com',
          password: 'password',
          name: 'Test',
          verificationCode: expect.stringMatching(/^\d{6}$/) as string,
        }),
      );
      expect(mockMailService.sendOtpCode).toHaveBeenCalledWith(
        'test@example.com',
        expect.stringMatching(/^\d{6}$/) as string,
        expect.any(Date),
        '10.0.0.1',
      );
    });

    it('should drop the account again when the code cannot be mailed', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(null);
      mockUsersService.createUnverified.mockResolvedValue({ ...verifiedUser, verified: false });
      mockMailService.sendOtpCode.mockRejectedValueOnce(new Error('smtp down'));

      await expect(service.register('test@example.com', 'password')).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(mockUsersService.remove).toHaveBeenCalledWith(1);
    });

    it('should hand back no token, so registering never signs anyone in', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(null);
      mockUsersService.createUnverified.mockResolvedValue({ ...verifiedUser, verified: false });

      const result = await service.register('test@example.com', 'password');

      expect(result).not.toHaveProperty('access_token');
      expect(mockJwtService.signAsync).not.toHaveBeenCalled();
    });
  });

  describe('verify', () => {
    const pending = {
      ...verifiedUser,
      verified: false,
      verificationCode: '048213',
      verificationCodeExpiresAt: new Date(Date.now() + 60_000),
    };

    it('should throw UnauthorizedException if the account is unknown', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(null);

      await expect(service.verify('test@example.com', '048213')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if the code does not match', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(pending);

      await expect(service.verify('test@example.com', '000000')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockUsersService.markVerified).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException once the code has expired', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue({
        ...pending,
        verificationCodeExpiresAt: new Date(Date.now() - 1),
      });

      await expect(service.verify('test@example.com', '048213')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if the account is already verified', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue({ ...pending, verified: true });

      await expect(service.verify('test@example.com', '048213')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should mark the account verified and return a session', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(pending);
      mockUsersService.markVerified.mockResolvedValue(verifiedUser);
      mockJwtService.signAsync.mockResolvedValue('token');

      const result = await service.verify('test@example.com', '048213');

      expect(mockUsersService.markVerified).toHaveBeenCalledWith(1);
      expect(result).toEqual({
        access_token: 'token',
        user: {
          id: 1,
          email: 'test@example.com',
          name: 'Test',
          role: 'USER',
          verified: true,
          createdAt,
        },
      });
    });
  });

  describe('resendCode', () => {
    it('should throw NotFoundException if the account is unknown', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(null);

      await expect(service.resendCode('test@example.com')).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException if the account is already verified', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(verifiedUser);

      await expect(service.resendCode('test@example.com')).rejects.toThrow(ConflictException);
      expect(mockMailService.sendOtpCode).not.toHaveBeenCalled();
    });

    it('should store a fresh code and mail it', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue({
        ...verifiedUser,
        verified: false,
        verificationCode: '111111',
      });

      const result = await service.resendCode('test@example.com', '10.0.0.1');

      expect(result).toEqual({ status: 'verification_required', email: 'test@example.com' });
      expect(mockUsersService.setVerificationCode).toHaveBeenCalledWith(
        1,
        expect.stringMatching(/^\d{6}$/) as string,
        expect.any(Date),
      );
      expect(mockMailService.sendOtpCode).toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('should throw UnauthorizedException if user not found', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(null);

      await expect(service.login('test@example.com', 'password')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if password does not match', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(verifiedUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login('test@example.com', 'password')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw ForbiddenException if the email was never verified', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue({ ...verifiedUser, verified: false });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(service.login('test@example.com', 'password')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should return access token and user info on success', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(verifiedUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      mockJwtService.signAsync.mockResolvedValue('token');

      const result = await service.login('test@example.com', 'password');

      expect(result).toEqual({
        access_token: 'token',
        user: {
          id: 1,
          email: 'test@example.com',
          name: 'Test',
          role: 'USER',
          verified: true,
          createdAt,
        },
      });
    });
  });
});
