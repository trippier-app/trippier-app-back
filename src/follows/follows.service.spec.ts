import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { FollowsService } from './follows.service';
import { PrismaService } from '../prisma/prisma.service';

describe('FollowsService', () => {
  let service: FollowsService;

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
    },
    follow: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  const me = 1;
  const them = 2;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [FollowsService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get<FollowsService>(FollowsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('follow', () => {
    it('should refuse a user following themselves', async () => {
      await expect(service.follow(me, me)).rejects.toThrow(BadRequestException);
      expect(mockPrisma.follow.upsert).not.toHaveBeenCalled();
    });

    it('should refuse following an account that does not exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.follow(me, them)).rejects.toThrow(NotFoundException);
      expect(mockPrisma.follow.upsert).not.toHaveBeenCalled();
    });

    it('should record the follow and report a one-way relationship', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: them });
      mockPrisma.follow.findMany.mockResolvedValue([{ followerId: me }]);

      await expect(service.follow(me, them)).resolves.toEqual({
        following: true,
        followedBy: false,
        friends: false,
      });
      expect(mockPrisma.follow.upsert).toHaveBeenCalledWith({
        where: { followerId_followingId: { followerId: me, followingId: them } },
        update: {},
        create: { followerId: me, followingId: them },
      });
    });

    it('should be idempotent, upserting rather than failing on a repeat', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: them });
      mockPrisma.follow.findMany.mockResolvedValue([{ followerId: me }]);

      await service.follow(me, them);
      await service.follow(me, them);

      expect(mockPrisma.follow.upsert).toHaveBeenCalledTimes(2);
    });

    it('should report friends once the follow is returned', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: them });
      mockPrisma.follow.findMany.mockResolvedValue([{ followerId: me }, { followerId: them }]);

      await expect(service.follow(me, them)).resolves.toEqual({
        following: true,
        followedBy: true,
        friends: true,
      });
    });
  });

  describe('unfollow', () => {
    it('should drop the row and report the relationship left', async () => {
      mockPrisma.follow.findMany.mockResolvedValue([{ followerId: them }]);

      await expect(service.unfollow(me, them)).resolves.toEqual({
        following: false,
        followedBy: true,
        friends: false,
      });
      expect(mockPrisma.follow.deleteMany).toHaveBeenCalledWith({
        where: { followerId: me, followingId: them },
      });
    });

    it('should not fail when there was nothing to drop', async () => {
      mockPrisma.follow.findMany.mockResolvedValue([]);

      await expect(service.unfollow(me, them)).resolves.toEqual({
        following: false,
        followedBy: false,
        friends: false,
      });
    });
  });

  describe('lists', () => {
    it('should unwrap the people a user follows', async () => {
      mockPrisma.follow.findMany.mockResolvedValue([{ following: { id: them, name: 'Ada' } }]);

      await expect(service.listFollowing(me)).resolves.toEqual([{ id: them, name: 'Ada' }]);
      expect(mockPrisma.follow.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { followerId: me } }),
      );
    });

    it('should unwrap the people following a user', async () => {
      mockPrisma.follow.findMany.mockResolvedValue([{ follower: { id: them, name: 'Ada' } }]);

      await expect(service.listFollowers(me)).resolves.toEqual([{ id: them, name: 'Ada' }]);
      expect(mockPrisma.follow.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { followingId: me } }),
      );
    });

    it('should never expose an email through either list', async () => {
      mockPrisma.follow.findMany.mockResolvedValue([]);

      await service.listFollowers(me);

      const [call] = mockPrisma.follow.findMany.mock.calls[0] as [{ select: unknown }];
      expect(JSON.stringify(call.select)).not.toContain('email');
    });
  });

  describe('relationship', () => {
    it('should read neither direction when there is no row', async () => {
      mockPrisma.follow.findMany.mockResolvedValue([]);

      await expect(service.relationship(me, them)).resolves.toEqual({
        following: false,
        followedBy: false,
        friends: false,
      });
    });

    it('should read the incoming direction alone', async () => {
      mockPrisma.follow.findMany.mockResolvedValue([{ followerId: them }]);

      await expect(service.relationship(me, them)).resolves.toEqual({
        following: false,
        followedBy: true,
        friends: false,
      });
    });
  });

  describe('areFriends', () => {
    it('should hold only when both directions exist', async () => {
      mockPrisma.follow.count.mockResolvedValue(2);
      await expect(service.areFriends(me, them)).resolves.toBe(true);

      mockPrisma.follow.count.mockResolvedValue(1);
      await expect(service.areFriends(me, them)).resolves.toBe(false);
    });
  });
});
