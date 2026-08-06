import { Injectable, NotFoundException } from '@nestjs/common';
import { CountryStatus, MapVisibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { visibleMapsWhere } from '../common/visibility';

export interface SharedPoi {
  id: string;
  name: string;
}

export interface SharedMap {
  id: number;
  title: string;
  icon: string | null;
  visibility: MapVisibility;
  pois: SharedPoi[];
}

export interface SharedMatch {
  user: { id: number; name: string | null };
  sharedPoiCount: number;
  maps: SharedMap[];
}

export interface PublicProfile {
  user: { id: number; name: string | null; createdAt: Date };
  countries: CountryStatus[];
  maps: {
    id: number;
    title: string;
    icon: string | null;
    visibility: MapVisibility;
    poiCount: number;
  }[];
  relationship: { following: boolean; followedBy: boolean; friends: boolean } | null;
}

@Injectable()
export class DiscoveryService {
  constructor(private prisma: PrismaService) {}

  /**
   * Other people holding places the caller also saved.
   *
   * Only maps the caller may see are counted, so a place shared with someone
   * who keeps it private leaves them out of the results entirely.
   *
   * @param userId - The caller.
   * @returns One entry per other user, richest overlap first.
   */
  async findSharedPois(userId: number): Promise<SharedMatch[]> {
    const mine = await this.prisma.mapPoi.findMany({
      where: { map: { userId } },
      select: { poiId: true },
      distinct: ['poiId'],
    });
    const poiIds = mine.map(row => row.poiId);
    if (poiIds.length === 0) {
      return [];
    }

    const rows = await this.prisma.mapPoi.findMany({
      where: {
        poiId: { in: poiIds },
        map: { AND: [{ userId: { not: userId } }, visibleMapsWhere(userId)] },
      },
      select: {
        poi: { select: { id: true, name: true } },
        map: {
          select: {
            id: true,
            title: true,
            icon: true,
            visibility: true,
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    const byUser = new Map<number, SharedMatch>();
    for (const row of rows) {
      const owner = row.map.user;
      const match = byUser.get(owner.id) ?? { user: owner, sharedPoiCount: 0, maps: [] };
      const map =
        match.maps.find(candidate => candidate.id === row.map.id) ??
        (() => {
          const fresh: SharedMap = {
            id: row.map.id,
            title: row.map.title,
            icon: row.map.icon,
            visibility: row.map.visibility,
            pois: [],
          };
          match.maps.push(fresh);
          return fresh;
        })();
      map.pois.push(row.poi);
      byUser.set(owner.id, match);
    }

    return [...byUser.values()]
      .map(match => ({
        ...match,
        sharedPoiCount: new Set(match.maps.flatMap(map => map.pois.map(poi => poi.id))).size,
      }))
      .sort((a, b) => b.sharedPoiCount - a.sharedPoiCount || a.user.id - b.user.id);
  }

  /**
   * Another user's public page: their countries and whichever maps the caller
   * is allowed to see.
   *
   * @param targetId - The user being looked at.
   * @param viewerId - The caller, or null when nobody is signed in.
   * @returns The profile, with the relationship only when there is a viewer.
   * @throws NotFoundException When no such account exists.
   */
  async findPublicProfile(targetId: number, viewerId: number | null): Promise<PublicProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, name: true, createdAt: true },
    });
    if (!user) {
      throw new NotFoundException(`User with ID ${targetId} not found`);
    }

    const [countries, maps] = await Promise.all([
      this.prisma.countryStatus.findMany({
        where: { userId: targetId },
        orderBy: { countryCode: 'asc' },
      }),
      this.prisma.map.findMany({
        where: { AND: [{ userId: targetId }, visibleMapsWhere(viewerId)] },
        orderBy: { title: 'asc' },
        select: {
          id: true,
          title: true,
          icon: true,
          visibility: true,
          _count: { select: { pois: true } },
        },
      }),
    ]);

    return {
      user,
      countries,
      maps: maps.map(({ _count, ...map }) => ({ ...map, poiCount: _count.pois })),
      relationship: viewerId === null ? null : await this.relationship(viewerId, targetId),
    };
  }

  /**
   * How the caller stands with the user they are looking at.
   *
   * @param viewerId - The caller.
   * @param targetId - The user being looked at.
   * @returns Each direction of the follow, and whether both hold.
   */
  private async relationship(viewerId: number, targetId: number) {
    const rows = await this.prisma.follow.findMany({
      where: {
        OR: [
          { followerId: viewerId, followingId: targetId },
          { followerId: targetId, followingId: viewerId },
        ],
      },
      select: { followerId: true },
    });
    const following = rows.some(row => row.followerId === viewerId);
    const followedBy = rows.some(row => row.followerId === targetId);
    return { following, followedBy, friends: following && followedBy };
  }
}
