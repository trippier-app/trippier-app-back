import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';

const failedProperties = async (dto: object) => (await validate(dto)).map(error => error.property);

describe('LoginDto', () => {
  it('should accept valid credentials', async () => {
    const dto = plainToInstance(LoginDto, { email: 'a@example.com', password: 'password' });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a malformed email', async () => {
    const dto = plainToInstance(LoginDto, { email: 'not-an-email', password: 'password' });
    await expect(failedProperties(dto)).resolves.toContain('email');
  });

  it('should reject an empty password', async () => {
    const dto = plainToInstance(LoginDto, { email: 'a@example.com', password: '' });
    await expect(failedProperties(dto)).resolves.toContain('password');
  });
});

describe('RegisterDto', () => {
  it('should accept a valid registration', async () => {
    const dto = plainToInstance(RegisterDto, {
      email: 'a@example.com',
      password: 'password',
      name: 'Test',
    });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should accept a registration without a name', async () => {
    const dto = plainToInstance(RegisterDto, { email: 'a@example.com', password: 'password' });
    await expect(failedProperties(dto)).resolves.toEqual([]);
  });

  it('should reject a password shorter than 6 characters', async () => {
    const dto = plainToInstance(RegisterDto, { email: 'a@example.com', password: '12345' });
    await expect(failedProperties(dto)).resolves.toContain('password');
  });

  it('should reject a malformed email', async () => {
    const dto = plainToInstance(RegisterDto, { email: 'not-an-email', password: 'password' });
    await expect(failedProperties(dto)).resolves.toContain('email');
  });
});
