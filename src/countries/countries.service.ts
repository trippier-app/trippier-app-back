import { BadRequestException, Injectable } from '@nestjs/common';
import { CountryStatus, CountryVisit } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const ISO_ALPHA_2 = /^[A-Z]{2}$/;

/**
 * Normalises a country code to the stored form.
 *
 * @param code - Candidate code, in any case.
 * @returns The uppercase code.
 * @throws BadRequestException When the code is not ISO 3166-1 alpha-2.
 */
function normaliseCode(code: string): string {
  const upper = code.trim().toUpperCase();
  if (!ISO_ALPHA_2.test(upper)) {
    throw new BadRequestException('Country code must be ISO 3166-1 alpha-2');
  }
  return upper;
}

@Injectable()
export class CountriesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Every country a user has flagged, in either state.
   *
   * @param userId - Whose flags to read.
   * @returns The country statuses, oldest key first.
   */
  findAll(userId: number): Promise<CountryStatus[]> {
    return this.prisma.countryStatus.findMany({
      where: { userId },
      orderBy: { countryCode: 'asc' },
    });
  }

  /**
   * How many people flagged a country, in each state.
   *
   * Aggregate only, so it carries nothing about who they are and needs no
   * session to read.
   *
   * @param code - ISO 3166-1 alpha-2 country code.
   * @returns The two counts for that country.
   * @throws BadRequestException When the code is malformed.
   */
  async stats(code: string): Promise<{ countryCode: string; done: number; want: number }> {
    const countryCode = normaliseCode(code);
    const grouped = await this.prisma.countryStatus.groupBy({
      by: ['status'],
      where: { countryCode },
      _count: { _all: true },
    });
    const countFor = (status: CountryVisit) =>
      grouped.find(row => row.status === status)?._count._all ?? 0;
    return {
      countryCode,
      done: countFor(CountryVisit.DONE),
      want: countFor(CountryVisit.WANT),
    };
  }

  /**
   * Flags a country, replacing whatever state it was in.
   *
   * @param userId - Whose flag to set.
   * @param code - ISO 3166-1 alpha-2 country code.
   * @param status - The state to move the country to.
   * @returns The stored status.
   * @throws BadRequestException When the code is malformed.
   */
  async set(userId: number, code: string, status: CountryVisit): Promise<CountryStatus> {
    const countryCode = normaliseCode(code);
    return await this.prisma.countryStatus.upsert({
      where: { userId_countryCode: { userId, countryCode } },
      update: { status },
      create: { userId, countryCode, status },
    });
  }

  /**
   * Clears a country's flag.
   *
   * @param userId - Whose flag to clear.
   * @param code - ISO 3166-1 alpha-2 country code.
   * @returns Nothing; clearing something already clear is not an error.
   * @throws BadRequestException When the code is malformed.
   */
  async clear(userId: number, code: string): Promise<void> {
    const countryCode = normaliseCode(code);
    await this.prisma.countryStatus.deleteMany({ where: { userId, countryCode } });
  }
}
