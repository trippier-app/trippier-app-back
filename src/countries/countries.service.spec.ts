import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { CountryVisit } from '@prisma/client';
import { CountriesService } from './countries.service';
import { PrismaService } from '../prisma/prisma.service';

describe('CountriesService', () => {
  let service: CountriesService;

  const mockPrisma = {
    countryStatus: {
      findMany: jest.fn(),
      groupBy: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  const userId = 1;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [CountriesService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get<CountriesService>(CountriesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should read every country a user flagged', async () => {
      mockPrisma.countryStatus.findMany.mockResolvedValue([]);

      await service.findAll(userId);

      expect(mockPrisma.countryStatus.findMany).toHaveBeenCalledWith({
        where: { userId },
        orderBy: { countryCode: 'asc' },
      });
    });
  });

  describe('stats', () => {
    it('should count each state for a country', async () => {
      mockPrisma.countryStatus.groupBy.mockResolvedValue([
        { status: CountryVisit.DONE, _count: { _all: 7 } },
        { status: CountryVisit.WANT, _count: { _all: 3 } },
      ]);

      await expect(service.stats('fr')).resolves.toEqual({
        countryCode: 'FR',
        done: 7,
        want: 3,
      });
    });

    it('should report zero for a state nobody chose', async () => {
      mockPrisma.countryStatus.groupBy.mockResolvedValue([
        { status: CountryVisit.DONE, _count: { _all: 2 } },
      ]);

      await expect(service.stats('FR')).resolves.toEqual({
        countryCode: 'FR',
        done: 2,
        want: 0,
      });
    });

    it('should report zeroes for a country nobody flagged', async () => {
      mockPrisma.countryStatus.groupBy.mockResolvedValue([]);

      await expect(service.stats('FR')).resolves.toEqual({
        countryCode: 'FR',
        done: 0,
        want: 0,
      });
    });

    it('should reject a malformed code', async () => {
      await expect(service.stats('FRA')).rejects.toThrow(BadRequestException);
      expect(mockPrisma.countryStatus.groupBy).not.toHaveBeenCalled();
    });
  });

  describe('set', () => {
    it('should upsert so a country only ever holds one state', async () => {
      mockPrisma.countryStatus.upsert.mockResolvedValue({});

      await service.set(userId, 'FR', CountryVisit.DONE);

      expect(mockPrisma.countryStatus.upsert).toHaveBeenCalledWith({
        where: { userId_countryCode: { userId, countryCode: 'FR' } },
        update: { status: CountryVisit.DONE },
        create: { userId, countryCode: 'FR', status: CountryVisit.DONE },
      });
    });

    it('should normalise the code to uppercase', async () => {
      mockPrisma.countryStatus.upsert.mockResolvedValue({});

      await service.set(userId, ' it ', CountryVisit.WANT);

      expect(mockPrisma.countryStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: { userId, countryCode: 'IT', status: CountryVisit.WANT },
        }),
      );
    });

    it.each(['FRA', 'F', '', '12', 'F1'])('should reject %p as a country code', async code => {
      await expect(service.set(userId, code, CountryVisit.DONE)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrisma.countryStatus.upsert).not.toHaveBeenCalled();
    });
  });

  describe('clear', () => {
    it('should delete the flag', async () => {
      mockPrisma.countryStatus.deleteMany.mockResolvedValue({ count: 1 });

      await service.clear(userId, 'fr');

      expect(mockPrisma.countryStatus.deleteMany).toHaveBeenCalledWith({
        where: { userId, countryCode: 'FR' },
      });
    });

    it('should not fail when the country was never flagged', async () => {
      mockPrisma.countryStatus.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.clear(userId, 'FR')).resolves.toBeUndefined();
    });

    it('should reject a malformed code', async () => {
      await expect(service.clear(userId, 'FRA')).rejects.toThrow(BadRequestException);
      expect(mockPrisma.countryStatus.deleteMany).not.toHaveBeenCalled();
    });
  });
});
