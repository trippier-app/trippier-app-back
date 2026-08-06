import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';
import { RequestWithOptionalUser, RequestWithUser } from '../common/request-with-user.interface';

describe('DiscoveryController', () => {
  let controller: DiscoveryController;

  const mockDiscoveryService = {
    findSharedPois: jest.fn(),
    findPublicProfile: jest.fn(),
  };

  const req = { user: { id: 1, email: 'a@example.com', role: Role.USER } } as RequestWithUser;
  const anonymous = { user: undefined } as RequestWithOptionalUser;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [DiscoveryController],
      providers: [{ provide: DiscoveryService, useValue: mockDiscoveryService }],
    }).compile();

    controller = module.get<DiscoveryController>(DiscoveryController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should look for shared places as the caller', () => {
    controller.findShared(req);
    expect(mockDiscoveryService.findSharedPois).toHaveBeenCalledWith(1);
  });

  it('should read a public profile as the signed-in caller', () => {
    controller.findPublicProfile(req, 2);
    expect(mockDiscoveryService.findPublicProfile).toHaveBeenCalledWith(2, 1);
  });

  it('should pass a null viewer when nobody is signed in', () => {
    controller.findPublicProfile(anonymous, 2);
    expect(mockDiscoveryService.findPublicProfile).toHaveBeenCalledWith(2, null);
  });
});
