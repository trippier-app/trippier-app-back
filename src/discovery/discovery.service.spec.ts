import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { CountryVisit, MapVisibility } from '@prisma/client';
import { DiscoveryService } from './discovery.service';
import { PrismaService } from '../prisma/prisma.service';
import { visibleMapsWhere } from '../common/visibility';

describe('DiscoveryService', () => {
  let service: DiscoveryService;

  const mockPrisma = {
    mapPoi: {
      findMany: jest.fn(),
    },
    map: {
      findMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    countryStatus: {
      findMany: jest.fn(),
    },
    follow: {
      findMany: jest.fn(),
    },
  };

  const me = 1;
  const ada = { id: 2, name: 'Ada' };
  const linus = { id: 3, name: 'Linus' };

  const eiffel = { id: 'poi_eiffel', name: 'Eiffel Tower' };
  const louvre = { id: 'poi_louvre', name: 'Louvre' };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [DiscoveryService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get<DiscoveryService>(DiscoveryService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findSharedPois', () => {
    it('should return nothing when the caller saved no place', async () => {
      mockPrisma.mapPoi.findMany.mockResolvedValueOnce([]);

      await expect(service.findSharedPois(me)).resolves.toEqual([]);
      expect(mockPrisma.mapPoi.findMany).toHaveBeenCalledTimes(1);
    });

    it('should only look at maps the caller may see, and never their own', async () => {
      mockPrisma.mapPoi.findMany
        .mockResolvedValueOnce([{ poiId: eiffel.id }])
        .mockResolvedValueOnce([]);

      await service.findSharedPois(me);

      expect(mockPrisma.mapPoi.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            poiId: { in: [eiffel.id] },
            map: { AND: [{ userId: { not: me } }, visibleMapsWhere(me)] },
          },
        }),
      );
    });

    it('should group the overlap by user and count distinct places', async () => {
      mockPrisma.mapPoi.findMany.mockResolvedValueOnce([
        { poiId: eiffel.id },
        { poiId: louvre.id },
      ]);
      mockPrisma.mapPoi.findMany.mockResolvedValueOnce([
        {
          poi: eiffel,
          map: {
            id: 10,
            title: 'Paris',
            icon: '🇫🇷',
            visibility: MapVisibility.PUBLIC,
            user: ada,
          },
        },
        {
          poi: louvre,
          map: {
            id: 10,
            title: 'Paris',
            icon: '🇫🇷',
            visibility: MapVisibility.PUBLIC,
            user: ada,
          },
        },
        {
          poi: eiffel,
          map: {
            id: 20,
            title: 'Europe',
            icon: null,
            visibility: MapVisibility.FRIENDS,
            user: linus,
          },
        },
      ]);

      const matches = await service.findSharedPois(me);

      expect(matches).toHaveLength(2);
      expect(matches[0]).toEqual({
        user: ada,
        sharedPoiCount: 2,
        maps: [
          {
            id: 10,
            title: 'Paris',
            icon: '🇫🇷',
            visibility: MapVisibility.PUBLIC,
            pois: [eiffel, louvre],
          },
        ],
      });
      expect(matches[1].user).toEqual(linus);
      expect(matches[1].sharedPoiCount).toBe(1);
    });

    it('should count a place once even when it sits in several of their maps', async () => {
      mockPrisma.mapPoi.findMany.mockResolvedValueOnce([{ poiId: eiffel.id }]);
      mockPrisma.mapPoi.findMany.mockResolvedValueOnce([
        {
          poi: eiffel,
          map: { id: 10, title: 'Paris', icon: null, visibility: MapVisibility.PUBLIC, user: ada },
        },
        {
          poi: eiffel,
          map: { id: 11, title: 'Trips', icon: null, visibility: MapVisibility.PUBLIC, user: ada },
        },
      ]);

      const [match] = await service.findSharedPois(me);

      expect(match.sharedPoiCount).toBe(1);
      expect(match.maps).toHaveLength(2);
    });

    it('should rank the richest overlap first', async () => {
      mockPrisma.mapPoi.findMany.mockResolvedValueOnce([
        { poiId: eiffel.id },
        { poiId: louvre.id },
      ]);
      mockPrisma.mapPoi.findMany.mockResolvedValueOnce([
        {
          poi: eiffel,
          map: { id: 20, title: 'A', icon: null, visibility: MapVisibility.PUBLIC, user: linus },
        },
        {
          poi: eiffel,
          map: { id: 10, title: 'B', icon: null, visibility: MapVisibility.PUBLIC, user: ada },
        },
        {
          poi: louvre,
          map: { id: 10, title: 'B', icon: null, visibility: MapVisibility.PUBLIC, user: ada },
        },
      ]);

      const matches = await service.findSharedPois(me);

      expect(matches.map(match => match.user.id)).toEqual([ada.id, linus.id]);
    });
  });

  describe('findPublicProfile', () => {
    it('should throw NotFoundException for an unknown account', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findPublicProfile(99, me)).rejects.toThrow(NotFoundException);
    });

    it('should narrow their maps to what the viewer may see', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...ada, createdAt: new Date('2026-01-01') });
      mockPrisma.countryStatus.findMany.mockResolvedValue([]);
      mockPrisma.map.findMany.mockResolvedValue([]);
      mockPrisma.follow.findMany.mockResolvedValue([]);

      await service.findPublicProfile(ada.id, me);

      expect(mockPrisma.map.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [{ userId: ada.id }, visibleMapsWhere(me)] },
        }),
      );
    });

    it('should show an anonymous caller published maps only, and no relationship', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...ada, createdAt: new Date('2026-01-01') });
      mockPrisma.countryStatus.findMany.mockResolvedValue([]);
      mockPrisma.map.findMany.mockResolvedValue([]);

      const profile = await service.findPublicProfile(ada.id, null);

      expect(mockPrisma.map.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [{ userId: ada.id }, { visibility: MapVisibility.PUBLIC }] },
        }),
      );
      expect(profile.relationship).toBeNull();
      expect(mockPrisma.follow.findMany).not.toHaveBeenCalled();
    });

    it('should never expose the account email', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...ada, createdAt: new Date('2026-01-01') });
      mockPrisma.countryStatus.findMany.mockResolvedValue([]);
      mockPrisma.map.findMany.mockResolvedValue([]);

      const profile = await service.findPublicProfile(ada.id, null);

      expect(JSON.stringify(profile)).not.toContain('email');
      const [call] = mockPrisma.user.findUnique.mock.calls[0] as [{ select: unknown }];
      expect(JSON.stringify(call.select)).not.toContain('email');
    });

    it('should carry the countries and flatten the map POI counts', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...ada, createdAt: new Date('2026-01-01') });
      mockPrisma.countryStatus.findMany.mockResolvedValue([
        { userId: ada.id, countryCode: 'FR', status: CountryVisit.DONE, updatedAt: new Date() },
      ]);
      mockPrisma.map.findMany.mockResolvedValue([
        {
          id: 10,
          title: 'Paris',
          icon: '🇫🇷',
          visibility: MapVisibility.PUBLIC,
          _count: { pois: 4 },
        },
      ]);
      mockPrisma.follow.findMany.mockResolvedValue([{ followerId: me }, { followerId: ada.id }]);

      const profile = await service.findPublicProfile(ada.id, me);

      expect(profile.countries).toHaveLength(1);
      expect(profile.maps).toEqual([
        { id: 10, title: 'Paris', icon: '🇫🇷', visibility: MapVisibility.PUBLIC, poiCount: 4 },
      ]);
      expect(profile.relationship).toEqual({ following: true, followedBy: true, friends: true });
    });

    it('should report a one-way follow as not friends', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...ada, createdAt: new Date('2026-01-01') });
      mockPrisma.countryStatus.findMany.mockResolvedValue([]);
      mockPrisma.map.findMany.mockResolvedValue([]);
      mockPrisma.follow.findMany.mockResolvedValue([{ followerId: me }]);

      const profile = await service.findPublicProfile(ada.id, me);

      expect(profile.relationship).toEqual({
        following: true,
        followedBy: false,
        friends: false,
      });
    });
  });
});
