import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { RequestWithUser } from '../common/request-with-user.interface';

describe('UsersController', () => {
  let controller: UsersController;

  const mockUsersService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const req = { user: { id: 1, email: 'a@example.com', role: Role.USER } } as RequestWithUser;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should create a user', async () => {
    const dto = { email: 'test@example.com', password: 'password' };
    await controller.create(dto);
    expect(mockUsersService.create).toHaveBeenCalledWith(dto);
  });

  it('should list users', async () => {
    await controller.findAll();
    expect(mockUsersService.findAll).toHaveBeenCalled();
  });

  describe('findOne', () => {
    it('should return the profile of the caller', async () => {
      await controller.findOne('1', req);
      expect(mockUsersService.findOne).toHaveBeenCalledWith(1);
    });

    it('should throw ForbiddenException when reading another profile', () => {
      expect(() => controller.findOne('2', req)).toThrow(ForbiddenException);
      expect(mockUsersService.findOne).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should update the profile of the caller', async () => {
      await controller.update('1', { name: 'New name' }, req);
      expect(mockUsersService.update).toHaveBeenCalledWith(1, { name: 'New name' });
    });

    it('should throw ForbiddenException when updating another profile', () => {
      expect(() => controller.update('2', { name: 'New name' }, req)).toThrow(ForbiddenException);
      expect(mockUsersService.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should delete the account of the caller', async () => {
      await controller.remove('1', req);
      expect(mockUsersService.remove).toHaveBeenCalledWith(1);
    });

    it('should throw ForbiddenException when deleting another account', () => {
      expect(() => controller.remove('2', req)).toThrow(ForbiddenException);
      expect(mockUsersService.remove).not.toHaveBeenCalled();
    });
  });
});
