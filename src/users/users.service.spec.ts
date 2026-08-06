import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';

jest.mock('bcryptjs');

describe('UsersService', () => {
  let service: UsersService;

  const mockPrisma = {
    user: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const publicFields = { id: true, email: true, name: true, role: true };
  const profileFields = { ...publicFields, verified: true, createdAt: true };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should hash the password and never store it in clear text', async () => {
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashedPassword');
      mockPrisma.user.create.mockResolvedValue({ id: 1 });

      await service.create({
        email: 'test@example.com',
        password: 'password',
        name: 'Test',
        role: Role.USER,
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('password', 10);
      expect(mockPrisma.user.create).toHaveBeenCalledWith({
        data: {
          email: 'test@example.com',
          name: 'Test',
          role: Role.USER,
          password: 'hashedPassword',
        },
        select: publicFields,
      });
    });
  });

  describe('findAll', () => {
    it('should list users without their password', async () => {
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.findAll();

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith({ select: publicFields });
    });
  });

  describe('findOne', () => {
    it('should fetch a user by id without their password', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 1 });

      await service.findOne(1);

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: profileFields,
      });
    });
  });

  describe('findOneByEmail', () => {
    it('should fetch the full record, password included, for authentication', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 1, password: 'hashedPassword' });

      const result = await service.findOneByEmail('test@example.com');

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'test@example.com' },
      });
      expect(result).toHaveProperty('password');
    });
  });

  describe('update', () => {
    it('should update the user', async () => {
      mockPrisma.user.update.mockResolvedValue({ id: 1 });

      await service.update(1, { name: 'New name' });

      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { name: 'New name' },
      });
    });
  });

  describe('remove', () => {
    it('should delete the user', async () => {
      mockPrisma.user.delete.mockResolvedValue({ id: 1 });

      await service.remove(1);

      expect(mockPrisma.user.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    });
  });
});
