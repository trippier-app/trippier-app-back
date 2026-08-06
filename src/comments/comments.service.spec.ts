import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CommentsService } from './comments.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCommentDto } from './dto/create-comment.dto';

describe('CommentsService', () => {
  let service: CommentsService;

  const mockPrisma = {
    comment: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    pointOfInterest: {
      upsert: jest.fn(),
    },
  };

  const authorId = 1;
  const otherUserId = 2;
  const poiId = 'ChIJ_eiffel';

  const createCommentDto: CreateCommentDto = {
    text: 'Lovely spot',
    isPublic: true,
    poiId,
    poiName: 'Eiffel Tower',
    poiLat: 48.8584,
    poiLng: 2.2945,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentsService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<CommentsService>(CommentsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should upsert the POI and create the comment', async () => {
      mockPrisma.comment.create.mockResolvedValue({ id: 1 });

      await service.create(authorId, createCommentDto);

      expect(mockPrisma.comment.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.pointOfInterest.upsert).toHaveBeenCalledWith({
        where: { id: poiId },
        update: {},
        create: {
          id: poiId,
          name: 'Eiffel Tower',
          lat: 48.8584,
          lng: 2.2945,
        },
      });
      expect(mockPrisma.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            text: 'Lovely spot',
            isPublic: true,
            userId: authorId,
            poiId,
            parentId: undefined,
          },
        }),
      );
    });

    it('should throw NotFoundException if the parent comment does not exist', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue(null);

      await expect(service.create(authorId, { ...createCommentDto, parentId: 99 })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrisma.comment.create).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException when replying to a private note', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 99, isPublic: false });

      await expect(service.create(authorId, { ...createCommentDto, parentId: 99 })).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrisma.comment.create).not.toHaveBeenCalled();
    });

    it('should create a reply to a public comment', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 99, isPublic: true });
      mockPrisma.comment.create.mockResolvedValue({ id: 100 });

      await service.create(authorId, { ...createCommentDto, parentId: 99 });

      expect(mockPrisma.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ parentId: 99 }) as unknown,
        }),
      );
    });
  });

  describe('findByPoi', () => {
    it('should only expose public visible comments to an anonymous reader', async () => {
      mockPrisma.comment.findMany.mockResolvedValue([]);

      await service.findByPoi(poiId);

      expect(mockPrisma.comment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { poiId, OR: [{ isPublic: true, hidden: false }] },
        }),
      );
    });

    it('should also expose the private notes of the reader', async () => {
      mockPrisma.comment.findMany.mockResolvedValue([]);

      await service.findByPoi(poiId, authorId);

      expect(mockPrisma.comment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            poiId,
            OR: [
              { isPublic: true, hidden: false },
              { userId: authorId, isPublic: false },
            ],
          },
        }),
      );
    });

    it("should sort the reader's own public comments first", async () => {
      mockPrisma.comment.findMany.mockResolvedValue([
        { id: 1, userId: otherUserId, isPublic: true },
        { id: 2, userId: authorId, isPublic: true },
      ]);

      const result = await service.findByPoi(poiId, authorId);
      expect(result.map(comment => comment.id)).toEqual([2, 1]);
    });

    it("should keep the reader's own public comment on top when it already is", async () => {
      mockPrisma.comment.findMany.mockResolvedValue([
        { id: 1, userId: authorId, isPublic: true },
        { id: 2, userId: otherUserId, isPublic: true },
      ]);

      const result = await service.findByPoi(poiId, authorId);
      expect(result.map(comment => comment.id)).toEqual([1, 2]);
    });

    it('should keep the prisma order for an anonymous reader', async () => {
      mockPrisma.comment.findMany.mockResolvedValue([
        { id: 1, userId: otherUserId, isPublic: true },
        { id: 2, userId: authorId, isPublic: true },
      ]);

      const result = await service.findByPoi(poiId);
      expect(result.map(comment => comment.id)).toEqual([1, 2]);
    });
  });

  describe('update', () => {
    it('should throw NotFoundException if the comment does not exist', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue(null);

      await expect(service.update(1, authorId, Role.USER, { text: 'edit' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException when editing the comment of another user', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 1, userId: otherUserId });

      await expect(service.update(1, authorId, Role.USER, { text: 'edit' })).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrisma.comment.update).not.toHaveBeenCalled();
    });

    it('should not let an admin edit the comment of another user', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 1, userId: otherUserId });

      await expect(service.update(1, authorId, Role.ADMIN, { text: 'edit' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should update the text and visibility of an own comment', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 1, userId: authorId });
      mockPrisma.comment.update.mockResolvedValue({ id: 1, text: 'edit' });

      await service.update(1, authorId, Role.USER, { text: 'edit', isPublic: false });

      expect(mockPrisma.comment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1 },
          data: { text: 'edit', isPublic: false },
        }),
      );
    });
  });

  describe('remove', () => {
    it('should throw NotFoundException if the comment does not exist', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue(null);

      await expect(service.remove(1, authorId, Role.USER)).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when deleting the comment of another user', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 1, userId: otherUserId });

      await expect(service.remove(1, authorId, Role.USER)).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.comment.delete).not.toHaveBeenCalled();
    });

    it('should let an admin delete the comment of another user', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 1, userId: otherUserId });
      mockPrisma.comment.delete.mockResolvedValue({ id: 1 });

      await service.remove(1, authorId, Role.ADMIN);

      expect(mockPrisma.comment.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    });

    it('should delete an own comment', async () => {
      mockPrisma.comment.findUnique.mockResolvedValue({ id: 1, userId: authorId });
      mockPrisma.comment.delete.mockResolvedValue({ id: 1 });

      await service.remove(1, authorId, Role.USER);

      expect(mockPrisma.comment.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    });
  });
});
