import { Test, TestingModule } from '@nestjs/testing';
import { CountryVisit, Role } from '@prisma/client';
import { CountriesController } from './countries.controller';
import { CountriesService } from './countries.service';
import { RequestWithUser } from '../common/request-with-user.interface';

describe('CountriesController', () => {
  let controller: CountriesController;

  const mockCountriesService = {
    findAll: jest.fn(),
    stats: jest.fn(),
    set: jest.fn(),
    clear: jest.fn(),
  };

  const req = { user: { id: 1, email: 'a@example.com', role: Role.USER } } as RequestWithUser;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CountriesController],
      providers: [{ provide: CountriesService, useValue: mockCountriesService }],
    }).compile();

    controller = module.get<CountriesController>(CountriesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should read the caller own countries', () => {
    controller.findMine(req);
    expect(mockCountriesService.findAll).toHaveBeenCalledWith(1);
  });

  it('should read another user countries without a session', () => {
    controller.findForUser(2);
    expect(mockCountriesService.findAll).toHaveBeenCalledWith(2);
  });

  it('should read the counters of a country without a session', () => {
    controller.stats('FR');
    expect(mockCountriesService.stats).toHaveBeenCalledWith('FR');
  });

  it('should flag a country for the caller', () => {
    controller.set(req, 'FR', { status: CountryVisit.DONE });
    expect(mockCountriesService.set).toHaveBeenCalledWith(1, 'FR', CountryVisit.DONE);
  });

  it('should clear a country for the caller', () => {
    controller.clear(req, 'FR');
    expect(mockCountriesService.clear).toHaveBeenCalledWith(1, 'FR');
  });
});
