import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { FollowsController } from './follows.controller';
import { FollowsService } from './follows.service';
import { RequestWithUser } from '../common/request-with-user.interface';

describe('FollowsController', () => {
  let controller: FollowsController;

  const mockFollowsService = {
    listFollowing: jest.fn(),
    listFollowers: jest.fn(),
    relationship: jest.fn(),
    follow: jest.fn(),
    unfollow: jest.fn(),
  };

  const req = { user: { id: 1, email: 'a@example.com', role: Role.USER } } as RequestWithUser;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [FollowsController],
      providers: [{ provide: FollowsService, useValue: mockFollowsService }],
    }).compile();

    controller = module.get<FollowsController>(FollowsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should list who the caller follows', () => {
    controller.listFollowing(req);
    expect(mockFollowsService.listFollowing).toHaveBeenCalledWith(1);
  });

  it('should list who follows the caller', () => {
    controller.listFollowers(req);
    expect(mockFollowsService.listFollowers).toHaveBeenCalledWith(1);
  });

  it('should read the relationship with another user', () => {
    controller.relationship(req, 2);
    expect(mockFollowsService.relationship).toHaveBeenCalledWith(1, 2);
  });

  it('should follow a user as the caller', () => {
    controller.follow(req, 2);
    expect(mockFollowsService.follow).toHaveBeenCalledWith(1, 2);
  });

  it('should unfollow a user as the caller', () => {
    controller.unfollow(req, 2);
    expect(mockFollowsService.unfollow).toHaveBeenCalledWith(1, 2);
  });
});
