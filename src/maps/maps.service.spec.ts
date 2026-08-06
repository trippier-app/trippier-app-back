import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { MapsService } from './maps.service';
import { PrismaService } from '../prisma/prisma.service';
import { AddPoiDto } from './dto/add-poi.dto';
import { MapVisibility, Prisma } from '@prisma/client';
import { visibleMapsWhere } from '../common/visibility';

describe('MapsService', () => {
  let service: MapsService;

  const mockPrisma = {
    map: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    mapPoi: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    pointOfInterest: {
      upsert: jest.fn(),
    },
    follow: {
      count: jest.fn(),
    },
    mapAllowedUser: {
      count: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  const ownerId = 1;
  const otherUserId = 2;
  const mapId = 10;
  const poiId = 'ChIJ_eiffel';

  const privateMap = {
    id: mapId,
    title: 'Paris',
    icon: '🇫🇷',
    description: null,
    visibility: MapVisibility.PRIVATE,
    userId: ownerId,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  };
  const publicMap = { ...privateMap, visibility: MapVisibility.PUBLIC };

  const rawPoi = {
    id: poiId,
    name: 'Eiffel Tower',
    lat: 48.8584,
    lng: 2.2945,
    thumbnail: 'thumb.jpg',
  };

  const mapWithPois = {
    ...privateMap,
    pois: [{ personalDescription: 'Great view', poi: rawPoi }],
    user: { id: ownerId, name: 'A', email: 'a@example.com' },
  };

  const prismaError = (code: string) => Object.assign(new Error(code), { code });

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MapsService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<MapsService>(MapsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should flatten POIs to the public shape', async () => {
      mockPrisma.map.findMany.mockResolvedValue([
        {
          ...privateMap,
          allowedUsers: [],
          pois: [
            {
              poi: { ...rawPoi, rating: 4.7, userRatingsTotal: 25000 },
            },
          ],
        },
      ]);

      const [map] = await service.findAll(ownerId);
      expect(map.pois).toEqual([
        {
          place_id: poiId,
          name: 'Eiffel Tower',
          lat: 48.8584,
          lng: 2.2945,
          rating: 4.7,
          user_ratings_total: 25000,
        },
      ]);
    });
  });

  describe('create', () => {
    it('should attach the new map to its owner', async () => {
      mockPrisma.map.create.mockResolvedValue(privateMap);

      await service.create(ownerId, { title: 'Paris', visibility: MapVisibility.PUBLIC });

      expect(mockPrisma.map.create).toHaveBeenCalledWith({
        data: {
          title: 'Paris',
          visibility: MapVisibility.PUBLIC,
          userId: ownerId,
          allowedUsers: undefined,
        },
      });
    });
  });

  describe('findUserVisibleMaps', () => {
    it('should narrow the query to what the viewer may see', async () => {
      mockPrisma.map.findMany.mockResolvedValue([]);

      await service.findUserVisibleMaps(ownerId, otherUserId);

      expect(mockPrisma.map.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [{ userId: ownerId }, visibleMapsWhere(otherUserId)] },
        }),
      );
    });

    it('should let an anonymous caller see published maps only', async () => {
      mockPrisma.map.findMany.mockResolvedValue([]);

      await service.findUserVisibleMaps(ownerId, null);

      expect(mockPrisma.map.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [{ userId: ownerId }, { visibility: MapVisibility.PUBLIC }] },
        }),
      );
    });
  });

  describe('update', () => {
    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.update(mapId, ownerId, { title: 'Paris 2' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException if the user does not own the map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      await expect(service.update(mapId, otherUserId, { title: 'Paris 2' })).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrisma.map.update).not.toHaveBeenCalled();
    });

    it('should update the map of its owner', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.map.update.mockResolvedValue({ ...privateMap, title: 'Paris 2' });

      await service.update(mapId, ownerId, { title: 'Paris 2' });

      expect(mockPrisma.map.update).toHaveBeenCalledWith({
        where: { id: mapId },
        data: { title: 'Paris 2' },
      });
    });
  });

  describe('remove', () => {
    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.remove(mapId, ownerId)).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if the user does not own the map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      await expect(service.remove(mapId, otherUserId)).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.map.delete).not.toHaveBeenCalled();
    });

    it('should delete the map of its owner', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.map.delete.mockResolvedValue(privateMap);

      await service.remove(mapId, ownerId);

      expect(mockPrisma.map.delete).toHaveBeenCalledWith({ where: { id: mapId } });
    });
  });

  describe('findOne', () => {
    const stringifiedPoi = {
      ...rawPoi,
      lat: '48.8584',
      lng: '2.2945',
      place_id: poiId,
      personalDescription: 'Great view',
    };

    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.findOne(mapId, ownerId)).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on a private map of another user', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(mapWithPois);
      await expect(service.findOne(mapId, otherUserId)).rejects.toThrow(ForbiddenException);
    });

    it('should return the stringified POIs to the owner', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(mapWithPois);
      const result = await service.findOne(mapId, ownerId);
      expect(result.pois).toEqual([stringifiedPoi]);
    });

    it('should return the POIs of a public map to another user', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...mapWithPois,
        visibility: MapVisibility.PUBLIC,
      });
      const result = await service.findOne(mapId, otherUserId);
      expect(result.pois).toEqual([stringifiedPoi]);
    });
  });

  describe('findUserVisibleMap', () => {
    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.findUserVisibleMap(ownerId, mapId, otherUserId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException if the map belongs to another user', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...mapWithPois,
        visibility: MapVisibility.PUBLIC,
      });
      await expect(service.findUserVisibleMap(otherUserId, mapId, otherUserId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should hide a PRIVATE map from anyone but its owner', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(mapWithPois);
      await expect(service.findUserVisibleMap(ownerId, mapId, otherUserId)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should hide a FRIENDS map from a one-way follower', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...mapWithPois,
        visibility: MapVisibility.FRIENDS,
      });
      mockPrisma.follow.count.mockResolvedValue(1);
      await expect(service.findUserVisibleMap(ownerId, mapId, otherUserId)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should show a FRIENDS map once the follow is reciprocal', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...mapWithPois,
        visibility: MapVisibility.FRIENDS,
      });
      mockPrisma.follow.count.mockResolvedValue(2);
      await expect(service.findUserVisibleMap(ownerId, mapId, otherUserId)).resolves.toBeDefined();
    });

    it('should hide a SELECTED map from someone off the list', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...mapWithPois,
        visibility: MapVisibility.SELECTED,
      });
      mockPrisma.mapAllowedUser.count.mockResolvedValue(0);
      await expect(service.findUserVisibleMap(ownerId, mapId, otherUserId)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should show a SELECTED map to someone on the list', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...mapWithPois,
        visibility: MapVisibility.SELECTED,
      });
      mockPrisma.mapAllowedUser.count.mockResolvedValue(1);
      await expect(service.findUserVisibleMap(ownerId, mapId, otherUserId)).resolves.toBeDefined();
    });

    it('should show a PRIVATE map to its own owner', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(mapWithPois);
      await expect(service.findUserVisibleMap(ownerId, mapId, ownerId)).resolves.toBeDefined();
    });

    it('should return the stringified POIs of a public map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...mapWithPois,
        visibility: MapVisibility.PUBLIC,
      });
      const result = await service.findUserVisibleMap(ownerId, mapId, otherUserId);
      expect(result.pois).toEqual([
        {
          ...rawPoi,
          lat: '48.8584',
          lng: '2.2945',
          place_id: poiId,
          personalDescription: 'Great view',
        },
      ]);
    });
  });

  describe('addPoi', () => {
    const addPoiDto: AddPoiDto = {
      place_id: poiId,
      name: 'Eiffel Tower',
      lat: 48.8584,
      lng: 2.2945,
    };

    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.addPoi(mapId, ownerId, addPoiDto)).rejects.toThrow(NotFoundException);
      expect(mockPrisma.pointOfInterest.upsert).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException if the user does not own the map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      await expect(service.addPoi(mapId, otherUserId, addPoiDto)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrisma.pointOfInterest.upsert).not.toHaveBeenCalled();
    });

    it('should upsert the POI, link it to the map and return the map', async () => {
      mockPrisma.map.findUnique
        .mockResolvedValueOnce(privateMap)
        .mockResolvedValueOnce(mapWithPois);
      mockPrisma.pointOfInterest.upsert.mockResolvedValue(rawPoi);
      mockPrisma.mapPoi.create.mockResolvedValue({ mapId, poiId });

      const result = await service.addPoi(mapId, ownerId, addPoiDto);

      expect(mockPrisma.pointOfInterest.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: poiId } }),
      );
      expect(mockPrisma.mapPoi.create).toHaveBeenCalledWith({ data: { mapId, poiId } });
      expect(result.pois).toEqual([
        {
          ...rawPoi,
          lat: '48.8584',
          lng: '2.2945',
          place_id: poiId,
          personalDescription: 'Great view',
        },
      ]);
    });

    it('should ignore a duplicate link (P2002) and still return the map', async () => {
      mockPrisma.map.findUnique
        .mockResolvedValueOnce(privateMap)
        .mockResolvedValueOnce(mapWithPois);
      mockPrisma.pointOfInterest.upsert.mockResolvedValue(rawPoi);
      mockPrisma.mapPoi.create.mockRejectedValue(prismaError('P2002'));

      await expect(service.addPoi(mapId, ownerId, addPoiDto)).resolves.toMatchObject({ id: mapId });
    });

    it('should rethrow any other Prisma error', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.pointOfInterest.upsert.mockResolvedValue(rawPoi);
      mockPrisma.mapPoi.create.mockRejectedValue(prismaError('P2003'));

      await expect(service.addPoi(mapId, ownerId, addPoiDto)).rejects.toThrow('P2003');
    });
  });

  describe('updatePoi', () => {
    const updatePoiDto = { personalDescription: 'My note' };

    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.updatePoi(mapId, poiId, ownerId, updatePoiDto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException if the user does not own the map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      await expect(service.updatePoi(mapId, poiId, otherUserId, updatePoiDto)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrisma.mapPoi.update).not.toHaveBeenCalled();
    });

    it('should update the personal description and return the stringified POI', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.mapPoi.update.mockResolvedValue({
        personalDescription: 'My note',
        poi: rawPoi,
      });

      const result = await service.updatePoi(mapId, poiId, ownerId, updatePoiDto);

      expect(mockPrisma.mapPoi.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { mapId_poiId: { mapId, poiId } },
          data: { personalDescription: 'My note' },
        }),
      );
      expect(result).toEqual({
        ...rawPoi,
        lat: '48.8584',
        lng: '2.2945',
        place_id: poiId,
        personalDescription: 'My note',
      });
    });

    it('should throw NotFoundException if the POI is not in the map (P2025)', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.mapPoi.update.mockRejectedValue(prismaError('P2025'));

      await expect(service.updatePoi(mapId, poiId, ownerId, updatePoiDto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should rethrow any other Prisma error', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.mapPoi.update.mockRejectedValue(prismaError('P2003'));

      await expect(service.updatePoi(mapId, poiId, ownerId, updatePoiDto)).rejects.toThrow('P2003');
    });
  });

  describe('removePoi', () => {
    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.removePoi(mapId, poiId, ownerId)).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if the user does not own the map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      await expect(service.removePoi(mapId, poiId, otherUserId)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrisma.mapPoi.delete).not.toHaveBeenCalled();
    });

    it('should unlink the POI and return the refreshed map', async () => {
      mockPrisma.map.findUnique
        .mockResolvedValueOnce(privateMap)
        .mockResolvedValueOnce({ ...mapWithPois, pois: [] });
      mockPrisma.mapPoi.delete.mockResolvedValue({ mapId, poiId });

      const result = await service.removePoi(mapId, poiId, ownerId);

      expect(mockPrisma.mapPoi.delete).toHaveBeenCalledWith({
        where: { mapId_poiId: { mapId, poiId } },
      });
      expect(result.pois).toEqual([]);
    });

    it('should throw NotFoundException if the POI is not in the map (P2025)', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.mapPoi.delete.mockRejectedValue(prismaError('P2025'));

      await expect(service.removePoi(mapId, poiId, ownerId)).rejects.toThrow(NotFoundException);
    });

    it('should rethrow any other Prisma error', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.mapPoi.delete.mockRejectedValue(prismaError('P2003'));

      await expect(service.removePoi(mapId, poiId, ownerId)).rejects.toThrow('P2003');
    });
  });

  describe('findPoiDetails', () => {
    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(service.findPoiDetails(mapId, poiId, ownerId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException on a private map of another user', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      await expect(service.findPoiDetails(mapId, poiId, otherUserId)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow another user on a public map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      mockPrisma.mapPoi.findUnique.mockResolvedValue({
        personalDescription: 'Great view',
        poi: rawPoi,
      });

      const result = await service.findPoiDetails(mapId, poiId, otherUserId);
      expect(result).toEqual({
        ...rawPoi,
        lat: '48.8584',
        lng: '2.2945',
        place_id: poiId,
        personalDescription: 'Great view',
      });
    });

    it('should throw NotFoundException if the POI is not linked to the map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      mockPrisma.mapPoi.findUnique.mockResolvedValue(null);

      await expect(service.findPoiDetails(mapId, poiId, ownerId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findUserVisibleMapPoiDetails', () => {
    it('should throw NotFoundException if the map does not exist', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(null);
      await expect(
        service.findUserVisibleMapPoiDetails(ownerId, mapId, poiId, otherUserId),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if the map belongs to another user', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      await expect(
        service.findUserVisibleMapPoiDetails(otherUserId, mapId, poiId, otherUserId),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on a PRIVATE map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(privateMap);
      await expect(
        service.findUserVisibleMapPoiDetails(ownerId, mapId, poiId, otherUserId),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException on a FRIENDS map without a reciprocal follow', async () => {
      mockPrisma.map.findUnique.mockResolvedValue({
        ...publicMap,
        visibility: MapVisibility.FRIENDS,
      });
      mockPrisma.follow.count.mockResolvedValue(1);
      await expect(
        service.findUserVisibleMapPoiDetails(ownerId, mapId, poiId, otherUserId),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return the stringified POI of a public map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      mockPrisma.mapPoi.findUnique.mockResolvedValue({
        personalDescription: null,
        poi: rawPoi,
      });

      const result = await service.findUserVisibleMapPoiDetails(ownerId, mapId, poiId, otherUserId);
      expect(result).toEqual({
        ...rawPoi,
        lat: '48.8584',
        lng: '2.2945',
        place_id: poiId,
        personalDescription: null,
      });
    });

    it('should throw NotFoundException if the POI is not linked to the map', async () => {
      mockPrisma.map.findUnique.mockResolvedValue(publicMap);
      mockPrisma.mapPoi.findUnique.mockResolvedValue(null);

      await expect(
        service.findUserVisibleMapPoiDetails(ownerId, mapId, poiId, otherUserId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findNearbyPois', () => {
    it.each([
      ['latitude out of range', 91, 2.2945, 1],
      ['longitude out of range', 48.8584, -181, 1],
      ['null radius', 48.8584, 2.2945, 0],
      ['radius above 100km', 48.8584, 2.2945, 101],
    ])('should reject %s', async (_label, lat, lng, radius) => {
      await expect(service.findNearbyPois(ownerId, lat, lng, radius)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('should default the radius to 1km', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([]);
      await service.findNearbyPois(ownerId, 48.8584, 2.2945);

      const [sql] = mockPrisma.$queryRaw.mock.calls[0] as [Prisma.Sql];
      expect(sql.values[sql.values.length - 1]).toBe(1);
    });

    it('should expose place_id and sort the POIs by distance', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([
        { ...rawPoi, id: 'far', distance: '2.5' },
        { ...rawPoi, id: 'near', distance: '0.4' },
      ]);

      const result = await service.findNearbyPois(ownerId, 48.8584, 2.2945, 5);
      expect(result.map(poi => poi.place_id)).toEqual(['near', 'far']);
      expect(result[0].distance).toBe(0.4);
    });
  });
});
