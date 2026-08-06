import { MapVisibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { areFriends, canViewMap, visibleMapsWhere } from './visibility';

describe('visibility', () => {
  const owner = 1;
  const viewer = 2;
  const mapId = 10;

  const mockPrisma = {
    follow: { count: jest.fn() },
    mapAllowedUser: { count: jest.fn() },
  } as unknown as PrismaService;

  const follow = (mockPrisma as unknown as { follow: { count: jest.Mock } }).follow.count;
  const allowed = (mockPrisma as unknown as { mapAllowedUser: { count: jest.Mock } }).mapAllowedUser
    .count;

  /**
   * Builds a map in the given state.
   *
   * @param visibility - State to put the map in.
   * @returns The map as the resolver sees it.
   */
  const mapIn = (visibility: MapVisibility) => ({ id: mapId, userId: owner, visibility });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('areFriends', () => {
    it('should hold only when both follows exist', async () => {
      follow.mockResolvedValue(2);
      await expect(areFriends(mockPrisma, owner, viewer)).resolves.toBe(true);
    });

    it('should not hold on a single direction', async () => {
      follow.mockResolvedValue(1);
      await expect(areFriends(mockPrisma, owner, viewer)).resolves.toBe(false);
    });

    it('should not hold when neither direction exists', async () => {
      follow.mockResolvedValue(0);
      await expect(areFriends(mockPrisma, owner, viewer)).resolves.toBe(false);
    });
  });

  describe('visibleMapsWhere', () => {
    it('should let an anonymous caller reach published maps only', () => {
      expect(visibleMapsWhere(null)).toEqual({ visibility: MapVisibility.PUBLIC });
    });

    it('should cover ownership, publication and both grants for a viewer', () => {
      const where = visibleMapsWhere(viewer);

      expect(where.OR).toEqual([
        { userId: viewer },
        { visibility: MapVisibility.PUBLIC },
        {
          visibility: MapVisibility.FRIENDS,
          user: {
            followers: { some: { followerId: viewer } },
            following: { some: { followingId: viewer } },
          },
        },
        {
          visibility: MapVisibility.SELECTED,
          allowedUsers: { some: { userId: viewer } },
        },
      ]);
    });

    it('should demand the follow in both directions for FRIENDS', () => {
      const where = visibleMapsWhere(viewer);
      const friends = where.OR?.[2] as {
        user: { followers: unknown; following: unknown };
      };

      expect(friends.user.followers).toBeDefined();
      expect(friends.user.following).toBeDefined();
    });
  });

  describe('canViewMap', () => {
    it('should let the owner through whatever the state', async () => {
      for (const state of Object.values(MapVisibility)) {
        await expect(canViewMap(mockPrisma, mapIn(state), owner)).resolves.toBe(true);
      }
      expect(follow).not.toHaveBeenCalled();
      expect(allowed).not.toHaveBeenCalled();
    });

    it('should let anyone read a PUBLIC map, signed in or not', async () => {
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.PUBLIC), viewer)).resolves.toBe(true);
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.PUBLIC), null)).resolves.toBe(true);
    });

    it('should refuse a PRIVATE map to everyone else', async () => {
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.PRIVATE), viewer)).resolves.toBe(
        false,
      );
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.PRIVATE), null)).resolves.toBe(false);
    });

    it('should refuse a FRIENDS map on a one-way follow', async () => {
      follow.mockResolvedValue(1);
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.FRIENDS), viewer)).resolves.toBe(
        false,
      );
    });

    it('should allow a FRIENDS map once the follow is reciprocal', async () => {
      follow.mockResolvedValue(2);
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.FRIENDS), viewer)).resolves.toBe(
        true,
      );
    });

    it('should refuse a FRIENDS map to an anonymous caller without asking the database', async () => {
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.FRIENDS), null)).resolves.toBe(false);
      expect(follow).not.toHaveBeenCalled();
    });

    it('should refuse a SELECTED map to someone off the list', async () => {
      allowed.mockResolvedValue(0);
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.SELECTED), viewer)).resolves.toBe(
        false,
      );
    });

    it('should allow a SELECTED map to someone on the list', async () => {
      allowed.mockResolvedValue(1);
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.SELECTED), viewer)).resolves.toBe(
        true,
      );
      expect(allowed).toHaveBeenCalledWith({ where: { mapId, userId: viewer } });
    });

    it('should refuse a SELECTED map to an anonymous caller without asking the database', async () => {
      await expect(canViewMap(mockPrisma, mapIn(MapVisibility.SELECTED), null)).resolves.toBe(
        false,
      );
      expect(allowed).not.toHaveBeenCalled();
    });
  });
});
