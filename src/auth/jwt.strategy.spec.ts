import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret';
    strategy = new JwtStrategy();
  });

  it('should be defined', () => {
    expect(strategy).toBeDefined();
  });

  it('should map the JWT payload to the request user', () => {
    expect(strategy.validate({ sub: 1, email: 'a@example.com', role: 'ADMIN' })).toEqual({
      id: 1,
      email: 'a@example.com',
      role: 'ADMIN',
    });
  });
});
