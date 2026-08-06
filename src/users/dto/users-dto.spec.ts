import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Role } from '@prisma/client';
import { CreateUserDto } from './create-user.dto';
import { UpdateUserDto } from './update-user.dto';

const failedProperties = async (dto: object) => (await validate(dto)).map(error => error.property);

describe('CreateUserDto', () => {
  it('should accept a valid user', async () => {
    const dto = plainToInstance(CreateUserDto, {
      email: 'a@example.com',
      password: 'password',
      name: 'Test',
      role: Role.ADMIN,
    });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should default to no role and no name', async () => {
    const dto = plainToInstance(CreateUserDto, { email: 'a@example.com', password: 'password' });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a malformed email', async () => {
    const dto = plainToInstance(CreateUserDto, { email: 'not-an-email', password: 'password' });
    await expect(failedProperties(dto)).resolves.toContain('email');
  });

  it('should reject a password shorter than 6 characters', async () => {
    const dto = plainToInstance(CreateUserDto, { email: 'a@example.com', password: '12345' });
    await expect(failedProperties(dto)).resolves.toContain('password');
  });

  it('should reject a role outside the enum', async () => {
    const dto = plainToInstance(CreateUserDto, {
      email: 'a@example.com',
      password: 'password',
      role: 'SUPERADMIN',
    });
    await expect(failedProperties(dto)).resolves.toContain('role');
  });
});

describe('UpdateUserDto', () => {
  it('should accept a partial update', async () => {
    const dto = plainToInstance(UpdateUserDto, { name: 'New name' });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should still validate the fields that are provided', async () => {
    const dto = plainToInstance(UpdateUserDto, { email: 'not-an-email' });
    await expect(failedProperties(dto)).resolves.toContain('email');
  });
});
