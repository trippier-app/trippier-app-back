import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AddPoiDto } from './add-poi.dto';
import { CreateMapDto } from './create-map.dto';
import { UpdateMapDto } from './update-map.dto';
import { UpdatePoiDto } from './update-poi.dto';
import { MapVisibility } from '@prisma/client';

const failedProperties = async (dto: object) => (await validate(dto)).map(error => error.property);

describe('AddPoiDto', () => {
  const validPoi = {
    place_id: 'ChIJ_eiffel',
    name: 'Eiffel Tower',
    lat: 48.8584,
    lng: 2.2945,
  };

  it('should accept a minimal POI', async () => {
    const dto = plainToInstance(AddPoiDto, validPoi);
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should accept a fully detailed POI', async () => {
    const dto = plainToInstance(AddPoiDto, {
      ...validPoi,
      address: 'Champ de Mars, Paris',
      category: 'Tourist Attraction',
      rating: 4.7,
      userRatingsTotal: 25000,
      thumbnail: 'https://example.com/thumb.jpg',
      description: 'A wrought-iron lattice tower',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Eiffel_Tower',
      wikivoyageUrl: 'https://en.wikivoyage.org/wiki/Paris',
      website: 'https://www.toureiffel.paris/',
      phoneNumber: '+33 892 70 12 39',
    });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should coerce string coordinates coming from a query string', async () => {
    const dto = plainToInstance(AddPoiDto, { ...validPoi, lat: '48.8584', lng: '2.2945' });

    expect(dto.lat).toBe(48.8584);
    expect(dto.lng).toBe(2.2945);
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a POI without a place_id', async () => {
    const { place_id: _placeId, ...withoutPlaceId } = validPoi;
    const dto = plainToInstance(AddPoiDto, withoutPlaceId);
    await expect(failedProperties(dto)).resolves.toContain('place_id');
  });

  it('should reject coordinates that cannot be coerced', async () => {
    const dto = plainToInstance(AddPoiDto, { ...validPoi, lat: 'north' });
    await expect(failedProperties(dto)).resolves.toContain('lat');
  });
});

describe('CreateMapDto', () => {
  it('should accept a map with only a title', async () => {
    const dto = plainToInstance(CreateMapDto, { title: 'My Trip to Paris' });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should accept the optional fields', async () => {
    const dto = plainToInstance(CreateMapDto, {
      title: 'My Trip to Paris',
      icon: '🇫🇷',
      description: 'A wonderful journey',
      visibility: MapVisibility.SELECTED,
      allowedUserIds: [2, 7],
    });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a map without a title', async () => {
    const dto = plainToInstance(CreateMapDto, {});
    await expect(failedProperties(dto)).resolves.toContain('title');
  });

  it('should reject a visibility outside the enum', async () => {
    const dto = plainToInstance(CreateMapDto, { title: 'Paris', visibility: 'EVERYONE' });
    await expect(failedProperties(dto)).resolves.toContain('visibility');
  });

  it('should reject an allowed-user list that is not made of ids', async () => {
    const dto = plainToInstance(CreateMapDto, { title: 'Paris', allowedUserIds: ['bob'] });
    await expect(failedProperties(dto)).resolves.toContain('allowedUserIds');
  });
});

describe('UpdateMapDto', () => {
  it('should accept a partial update', async () => {
    const dto = plainToInstance(UpdateMapDto, { visibility: MapVisibility.PUBLIC });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should still validate the fields that are provided', async () => {
    const dto = plainToInstance(UpdateMapDto, { title: 42 });
    await expect(failedProperties(dto)).resolves.toContain('title');
  });
});

describe('UpdatePoiDto', () => {
  it('should accept an empty update', async () => {
    const dto = plainToInstance(UpdatePoiDto, {});
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should accept a personal description', async () => {
    const dto = plainToInstance(UpdatePoiDto, { personalDescription: 'My note' });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a non-string personal description', async () => {
    const dto = plainToInstance(UpdatePoiDto, { personalDescription: 42 });
    await expect(failedProperties(dto)).resolves.toContain('personalDescription');
  });
});
