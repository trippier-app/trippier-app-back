import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('OptionalJwtAuthGuard', () => {
  const guard = new OptionalJwtAuthGuard();

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should return the user when the token is valid', () => {
    const user = { id: 1, email: 'a@example.com' };
    expect(guard.handleRequest(null, user)).toBe(user);
  });

  it('should fall back to an anonymous reader when the token is missing', () => {
    expect(guard.handleRequest(null, undefined)).toBeNull();
  });

  it('should fall back to an anonymous reader when the token is rejected', () => {
    expect(guard.handleRequest(new Error('jwt expired'), { id: 1 })).toBeNull();
  });
});

describe('JwtAuthGuard', () => {
  it('should be defined', () => {
    expect(new JwtAuthGuard()).toBeDefined();
  });
});
