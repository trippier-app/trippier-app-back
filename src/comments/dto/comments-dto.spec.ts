import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCommentDto } from './create-comment.dto';
import { UpdateCommentDto } from './update-comment.dto';

const failedProperties = async (dto: object) => (await validate(dto)).map(error => error.property);

const validComment = {
  text: 'Lovely spot',
  poiId: 'ChIJ_eiffel',
  poiName: 'Eiffel Tower',
  poiLat: 48.8584,
  poiLng: 2.2945,
};

describe('CreateCommentDto', () => {
  it('should accept a comment carrying its POI', async () => {
    const dto = plainToInstance(CreateCommentDto, validComment);
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should accept a reply with a parent id', async () => {
    const dto = plainToInstance(CreateCommentDto, { ...validComment, parentId: 3, isPublic: true });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a comment without text', async () => {
    const { text: _text, ...withoutText } = validComment;
    const dto = plainToInstance(CreateCommentDto, withoutText);
    await expect(failedProperties(dto)).resolves.toContain('text');
  });

  it('should reject non-numeric coordinates', async () => {
    const dto = plainToInstance(CreateCommentDto, { ...validComment, poiLat: '48.8584' });
    await expect(failedProperties(dto)).resolves.toContain('poiLat');
  });

  it('should reject a fractional parent id', async () => {
    const dto = plainToInstance(CreateCommentDto, { ...validComment, parentId: 1.5 });
    await expect(failedProperties(dto)).resolves.toContain('parentId');
  });
});

describe('UpdateCommentDto', () => {
  it('should accept an empty update', async () => {
    const dto = plainToInstance(UpdateCommentDto, {});
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should accept text, visibility and moderation flags', async () => {
    const dto = plainToInstance(UpdateCommentDto, {
      text: 'edit',
      isPublic: false,
      hidden: true,
    });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a non-boolean visibility', async () => {
    const dto = plainToInstance(UpdateCommentDto, { isPublic: 'yes' });
    await expect(failedProperties(dto)).resolves.toContain('isPublic');
  });
});
