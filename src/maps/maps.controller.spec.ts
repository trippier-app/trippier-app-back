import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { MapsController } from './maps.controller';
import { MapsService } from './maps.service';
import { AddPoiDto } from './dto/add-poi.dto';
import { RequestWithOptionalUser, RequestWithUser } from '../common/request-with-user.interface';

describe('MapsController', () => {
  let controller: MapsController;

  const mockMapsService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    addPoi: jest.fn(),
    updatePoi: jest.fn(),
    removePoi: jest.fn(),
    findPoiDetails: jest.fn(),
    findNearbyPois: jest.fn(),
    findUserVisibleMaps: jest.fn(),
    findUserVisibleMap: jest.fn(),
    findUserVisibleMapPoiDetails: jest.fn(),
  };

  const userId = 1;
  const mapId = 10;
  const poiId = 'ChIJ_eiffel';
  const req = { user: { id: userId, email: 'a@example.com', role: Role.USER } } as RequestWithUser;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MapsController],
      providers: [
        {
          provide: MapsService,
          useValue: mockMapsService,
        },
      ],
    }).compile();

    controller = module.get<MapsController>(MapsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findNearby', () => {
    it('should parse the coordinates and the radius', async () => {
      await controller.findNearby(req, '48.8584', '2.2945', '5');
      expect(mockMapsService.findNearbyPois).toHaveBeenCalledWith(userId, 48.8584, 2.2945, 5);
    });

    it('should leave the radius undefined when it is not provided', async () => {
      await controller.findNearby(req, '48.8584', '2.2945');
      expect(mockMapsService.findNearbyPois).toHaveBeenCalledWith(
        userId,
        48.8584,
        2.2945,
        undefined,
      );
    });

    it.each([
      ['latitude', 'not-a-number', '2.2945', undefined],
      ['longitude', '48.8584', 'not-a-number', undefined],
      ['radius', '48.8584', '2.2945', 'not-a-number'],
    ])('should reject a non-numeric %s', async (_label, lat, lng, radius) => {
      await expect(controller.findNearby(req, lat, lng, radius)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockMapsService.findNearbyPois).not.toHaveBeenCalled();
    });
  });

  describe("other users' maps", () => {
    const anonymous = { user: undefined } as RequestWithOptionalUser;
    const signedIn = {
      user: { id: 7, email: 'g@example.com', role: Role.USER },
    } as RequestWithOptionalUser;

    it("should list another user's maps for a signed-in caller", async () => {
      await controller.findUserVisibleMaps(signedIn, 2);
      expect(mockMapsService.findUserVisibleMaps).toHaveBeenCalledWith(2, 7);
    });

    it('should pass a null viewer when nobody is signed in', async () => {
      await controller.findUserVisibleMaps(anonymous, 2);
      expect(mockMapsService.findUserVisibleMaps).toHaveBeenCalledWith(2, null);
    });

    it('should read one of their maps', async () => {
      await controller.findUserVisibleMap(signedIn, 2, mapId);
      expect(mockMapsService.findUserVisibleMap).toHaveBeenCalledWith(2, mapId, 7);
    });

    it('should read a POI of one of their maps', async () => {
      await controller.findUserVisibleMapPoiDetails(signedIn, 2, mapId, poiId);
      expect(mockMapsService.findUserVisibleMapPoiDetails).toHaveBeenCalledWith(2, mapId, poiId, 7);
    });
  });

  describe('map routes', () => {
    it('should create a map for the caller', async () => {
      const dto = { title: 'Paris' };
      await controller.create(req, dto);
      expect(mockMapsService.create).toHaveBeenCalledWith(userId, dto);
    });

    it('should list the maps of the caller', async () => {
      await controller.findAll(req);
      expect(mockMapsService.findAll).toHaveBeenCalledWith(userId);
    });

    it('should read a map', async () => {
      await controller.findOne(req, mapId);
      expect(mockMapsService.findOne).toHaveBeenCalledWith(mapId, userId);
    });

    it('should update a map', async () => {
      const dto = { title: 'Paris 2' };
      await controller.update(req, mapId, dto);
      expect(mockMapsService.update).toHaveBeenCalledWith(mapId, userId, dto);
    });

    it('should delete a map', async () => {
      await controller.remove(req, mapId);
      expect(mockMapsService.remove).toHaveBeenCalledWith(mapId, userId);
    });
  });

  describe('POI routes', () => {
    it('should add a POI to a map', async () => {
      const dto: AddPoiDto = {
        place_id: poiId,
        name: 'Eiffel Tower',
        lat: 48.8584,
        lng: 2.2945,
      };
      await controller.addPoi(req, mapId, dto);
      expect(mockMapsService.addPoi).toHaveBeenCalledWith(mapId, userId, dto);
    });

    it('should update a POI of a map', async () => {
      const dto = { personalDescription: 'My note' };
      await controller.updatePoi(req, mapId, poiId, dto);
      expect(mockMapsService.updatePoi).toHaveBeenCalledWith(mapId, poiId, userId, dto);
    });

    it('should read the details of a POI', async () => {
      await controller.getPoiDetails(req, mapId, poiId);
      expect(mockMapsService.findPoiDetails).toHaveBeenCalledWith(mapId, poiId, userId);
    });

    it('should remove a POI from a map', async () => {
      await controller.removePoi(req, mapId, poiId);
      expect(mockMapsService.removePoi).toHaveBeenCalledWith(mapId, poiId, userId);
    });
  });
});
