import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { authRouter } from '../../../src/auth/auth.routes.js';
import { authService } from '../../../src/auth/auth.service.js';
import { SEVEN_DAYS_MS } from '../../../src/utils/config/constants.js';
import { createTestUser, invokeRoute } from '../helpers.js';

const PASSWORD = 'Password123!';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
let email: string;
let userId: string;

beforeEach(async () => {
  const u = await createTestUser({ email: 'cookies@test.local', password: PASSWORD });
  email = u.email;
  userId = u.id;
});

afterEach(() => {
  vi.useRealTimers();
});

async function login() {
  const res = await invokeRoute(authRouter, 'post', '/login', { body: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return res;
}

// The Portal proxy redirects to /login when the `token` cookie is missing, so the cookie has to
// last as long as the session (the refresh token), not as long as the 15-minute access token.
describe('auth cookies (integration)', () => {
  it('keeps the access token cookie for the whole session on login', async () => {
    const res = await login();
    expect(res.cookies.token.options).toMatchObject({ path: '/', maxAge: SEVEN_DAYS_MS });
  });

  it('keeps the refreshed access token cookie only until the session ends', async () => {
    vi.useFakeTimers({ toFake: [ 'Date' ] });
    const loginRes = await login();
    vi.setSystemTime(Date.now() + ONE_DAY_MS);

    const res = await invokeRoute(authRouter, 'post', '/refresh', {
      cookies: { refreshToken: loginRes.cookies.refreshToken.value },
    });

    expect(res.statusCode).toBe(200);
    const maxAge = res.cookies.token.options.maxAge as number;
    expect(maxAge).toBeLessThanOrEqual(SEVEN_DAYS_MS - ONE_DAY_MS);
    expect(maxAge).toBeGreaterThan(SEVEN_DAYS_MS - ONE_DAY_MS - 60_000);
  });

  it('clears the access token cookie when the session was revoked', async () => {
    const loginRes = await login();
    await authService.logout(userId);

    const res = await invokeRoute(authRouter, 'post', '/refresh', {
      cookies: { refreshToken: loginRes.cookies.refreshToken.value },
    });

    expect(res.statusCode).toBe(401);
    expect(res.cookies.token).toMatchObject({ cleared: true, options: { path: '/' } });
  });

  it('clears the access token cookie when there is no refresh token', async () => {
    const res = await invokeRoute(authRouter, 'post', '/refresh', { cookies: { token: 'stale' } });

    expect(res.statusCode).toBe(401);
    expect(res.cookies.token).toMatchObject({ cleared: true, options: { path: '/' } });
  });
});
