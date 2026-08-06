import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { RequestWithUser } from '../common/request-with-user.interface';

describe('AuthController', () => {
  let controller: AuthController;

  const mockAuthService = {
    login: jest.fn(),
    register: jest.fn(),
    verify: jest.fn(),
    resendCode: jest.fn(),
  };

  const mockUsersService = {
    findOne: jest.fn(),
  };

  const req = { user: { id: 1, email: 'a@example.com', role: Role.USER } } as RequestWithUser;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: UsersService, useValue: mockUsersService },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should log a user in', () => {
    mockAuthService.login.mockReturnValue('session');

    const result = controller.login({ email: 'a@example.com', password: 'password' });

    expect(result).toBe('session');
    expect(mockAuthService.login).toHaveBeenCalledWith('a@example.com', 'password');
  });

  it('should register a user and pass the caller ip on to the email', () => {
    mockAuthService.register.mockReturnValue('pending');

    const result = controller.register(
      { email: 'a@example.com', password: 'password', name: 'Test' },
      '10.0.0.1',
    );

    expect(result).toBe('pending');
    expect(mockAuthService.register).toHaveBeenCalledWith(
      'a@example.com',
      'password',
      'Test',
      '10.0.0.1',
    );
  });

  it('should verify an email with its code', () => {
    mockAuthService.verify.mockReturnValue('session');

    const result = controller.verify({ email: 'a@example.com', code: '048213' });

    expect(result).toBe('session');
    expect(mockAuthService.verify).toHaveBeenCalledWith('a@example.com', '048213');
  });

  it('should resend a verification code', () => {
    mockAuthService.resendCode.mockReturnValue('pending');

    const result = controller.resend({ email: 'a@example.com' }, '10.0.0.1');

    expect(result).toBe('pending');
    expect(mockAuthService.resendCode).toHaveBeenCalledWith('a@example.com', '10.0.0.1');
  });

  describe('getProfile', () => {
    it('should return the profile of the authenticated user', async () => {
      mockUsersService.findOne.mockResolvedValue({ id: 1, email: 'a@example.com' });

      await expect(controller.getProfile(req)).resolves.toEqual({ id: 1, email: 'a@example.com' });
      expect(mockUsersService.findOne).toHaveBeenCalledWith(1);
    });

    it('should throw NotFoundException if the user no longer exists', async () => {
      mockUsersService.findOne.mockResolvedValue(null);

      await expect(controller.getProfile(req)).rejects.toThrow(NotFoundException);
    });
  });
});
