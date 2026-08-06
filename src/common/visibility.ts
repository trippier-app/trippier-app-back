import { MapVisibility, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** The map fields any visibility decision is made on. */
export interface VisibilitySubject {
  id: number;
  userId: number;
  visibility: MapVisibility;
}

/**
 * Whether two users follow each other, which is what this app calls friends.
 *
 * @param prisma - Database handle.
 * @param a - One user.
 * @param b - The other user.
 * @returns True when a follow exists in both directions.
 */
export async function areFriends(prisma: PrismaService, a: number, b: number): Promise<boolean> {
  const both = await prisma.follow.count({
    where: {
      OR: [
        { followerId: a, followingId: b },
        { followerId: b, followingId: a },
      ],
    },
  });
  return both === 2;
}

/**
 * Prisma filter narrowing any map query to what a viewer may see.
 *
 * @param viewerId - The signed-in user, or null when nobody is.
 * @returns A where clause covering ownership, publication and both grants.
 */
export function visibleMapsWhere(viewerId: number | null): Prisma.MapWhereInput {
  const published: Prisma.MapWhereInput = { visibility: MapVisibility.PUBLIC };
  if (viewerId === null) {
    return published;
  }
  return {
    OR: [
      { userId: viewerId },
      published,
      {
        visibility: MapVisibility.FRIENDS,
        user: {
          followers: { some: { followerId: viewerId } },
          following: { some: { followingId: viewerId } },
        },
      },
      {
        visibility: MapVisibility.SELECTED,
        allowedUsers: { some: { userId: viewerId } },
      },
    ],
  };
}

/**
 * Whether a viewer may see one already-loaded map.
 *
 * @param prisma - Database handle, needed by the two restricted states.
 * @param map - The map being opened.
 * @param viewerId - The signed-in user, or null when nobody is.
 * @returns True when the map may be shown.
 */
export async function canViewMap(
  prisma: PrismaService,
  map: VisibilitySubject,
  viewerId: number | null,
): Promise<boolean> {
  if (viewerId !== null && map.userId === viewerId) {
    return true;
  }
  switch (map.visibility) {
    case MapVisibility.PUBLIC:
      return true;
    case MapVisibility.PRIVATE:
      return false;
    case MapVisibility.FRIENDS:
      return viewerId !== null && (await areFriends(prisma, map.userId, viewerId));
    case MapVisibility.SELECTED:
      return (
        viewerId !== null &&
        (await prisma.mapAllowedUser.count({ where: { mapId: map.id, userId: viewerId } })) > 0
      );
  }
}
