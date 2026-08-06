import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { RequestWithOptionalUser } from '../common/request-with-user.interface';

describe('CommentsController', () => {
  let controller: CommentsController;

  const mockCommentsService = {
    create: jest.fn(),
    findByPoi: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const poiId = 'ChIJ_eiffel';
  const authenticated = {
    user: { id: 1, email: 'a@example.com', role: Role.USER },
  } as RequestWithOptionalUser;
  const anonymous = { user: undefined } as RequestWithOptionalUser;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CommentsController],
      providers: [
        {
          provide: CommentsService,
          useValue: mockCommentsService,
        },
      ],
    }).compile();

    controller = module.get<CommentsController>(CommentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should create a comment for the authenticated user', () => {
    const dto: CreateCommentDto = {
      text: 'Lovely spot',
      poiId,
      poiName: 'Eiffel Tower',
      poiLat: 48.8584,
      poiLng: 2.2945,
    };
    mockCommentsService.create.mockReturnValue('created');

    expect(controller.create(authenticated, dto)).toBe('created');
    expect(mockCommentsService.create).toHaveBeenCalledWith(1, dto);
  });

  it('should pass the reader id when listing comments of a POI', async () => {
    await controller.findByPoi(authenticated, poiId);
    expect(mockCommentsService.findByPoi).toHaveBeenCalledWith(poiId, 1);
  });

  it('should list comments of a POI without a reader id when anonymous', async () => {
    await controller.findByPoi(anonymous, poiId);
    expect(mockCommentsService.findByPoi).toHaveBeenCalledWith(poiId, undefined);
  });

  it('should forward the user id and role when updating', async () => {
    const dto = { text: 'edit' };
    await controller.update(7, authenticated, dto);
    expect(mockCommentsService.update).toHaveBeenCalledWith(7, 1, Role.USER, dto);
  });

  it('should forward the user id and role when removing', async () => {
    await controller.remove(7, authenticated);
    expect(mockCommentsService.remove).toHaveBeenCalledWith(7, 1, Role.USER);
  });
});
