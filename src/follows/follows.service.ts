import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { areFriends } from '../common/visibility';

/** What any user may know about any other; every account is discoverable. */
const PUBLIC_USER = { id: true, name: true } as const;

export interface PublicUser {
  id: number;
  name: string | null;
}

export interface Relationship {
  following: boolean;
  followedBy: boolean;
  friends: boolean;
}

@Injectable()
export class FollowsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Starts following someone, which is one-way until they follow back.
   *
   * @param followerId - The user doing the following.
   * @param followingId - The user being followed.
   * @returns The resulting relationship, seen from the follower.
   * @throws BadRequestException When a user tries to follow themselves.
   * @throws NotFoundException When the followed account does not exist.
   */
  async follow(followerId: number, followingId: number): Promise<Relationship> {
    if (followerId === followingId) {
      throw new BadRequestException('You cannot follow yourself');
    }
    const target = await this.prisma.user.findUnique({ where: { id: followingId } });
    if (!target) {
      throw new NotFoundException(`User with ID ${followingId} not found`);
    }
    await this.prisma.follow.upsert({
      where: { followerId_followingId: { followerId, followingId } },
      update: {},
      create: { followerId, followingId },
    });
    return this.relationship(followerId, followingId);
  }

  /**
   * Stops following someone, which also revokes any FRIENDS access both ways.
   *
   * @param followerId - The user doing the unfollowing.
   * @param followingId - The user being dropped.
   * @returns The resulting relationship, seen from the follower.
   */
  async unfollow(followerId: number, followingId: number): Promise<Relationship> {
    await this.prisma.follow.deleteMany({ where: { followerId, followingId } });
    return this.relationship(followerId, followingId);
  }

  /**
   * The people a user follows.
   *
   * @param userId - Whose following list to read.
   * @returns The followed accounts.
   */
  async listFollowing(userId: number): Promise<PublicUser[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followerId: userId },
      select: { following: { select: PUBLIC_USER } },
    });
    return rows.map(row => row.following);
  }

  /**
   * The people following a user, which that user always gets to see.
   *
   * @param userId - Whose follower list to read.
   * @returns The following accounts.
   */
  async listFollowers(userId: number): Promise<PublicUser[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followingId: userId },
      select: { follower: { select: PUBLIC_USER } },
    });
    return rows.map(row => row.follower);
  }

  /**
   * How two users stand with each other.
   *
   * @param viewerId - The user asking.
   * @param otherId - The user asked about.
   * @returns Each direction of the follow, and whether both hold.
   */
  async relationship(viewerId: number, otherId: number): Promise<Relationship> {
    const rows = await this.prisma.follow.findMany({
      where: {
        OR: [
          { followerId: viewerId, followingId: otherId },
          { followerId: otherId, followingId: viewerId },
        ],
      },
      select: { followerId: true },
    });
    const following = rows.some(row => row.followerId === viewerId);
    const followedBy = rows.some(row => row.followerId === otherId);
    return { following, followedBy, friends: following && followedBy };
  }

  /**
   * Whether two users are mutual followers.
   *
   * @param a - One user.
   * @param b - The other user.
   * @returns True when both follow each other.
   */
  areFriends(a: number, b: number): Promise<boolean> {
    return areFriends(this.prisma, a, b);
  }
}
