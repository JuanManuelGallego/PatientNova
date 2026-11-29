import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { authService } from '../../../src/auth/auth.service.js';
import { createTestUser } from '../helpers.js';
import { userService } from '../../../src/users/user.service.js';
import {
  AuthInvalidCredentialsError,
  AuthAccountLockedError,
  AuthRefreshTokenRevokedError,
  UserInvalidCredentialsError,
} from '../../../src/auth/auth.errors.js';
import { config } from '../../../src/utils/config/config.js';

let user: { id: string; email: string };
const PASSWORD = 'Password123!';

beforeEach(async () => {
  const u = await createTestUser({ password: PASSWORD, status: 'ACTIVE' });
  user = { id: u.id, email: u.email };
});

describe('authService (integration)', () => {
  it('logs in with valid credentials and returns tokens', async () => {
    const result = await authService.login(user.email, PASSWORD);
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.id).toBe(user.id);

    const updated = await prisma.user.findUnique({ where: { id: user.id } });
    expect(updated!.failedLoginAttempts).toBe(0);
    expect(updated!.lockedUntil).toBeNull();
    expect(updated!.lastLoginAt).toBeInstanceOf(Date);
  });

  it('records a LOGIN audit row attributed to the user via the API', async () => {
    await authService.login(user.email, PASSWORD);
    const row = await prisma.auditLog.findFirst({ where: { userId: user.id }, orderBy: { eventTimeUtc: 'desc' } });
    expect(row).toMatchObject({ actionType: 'LOGIN', source: 'API', actorId: user.id, actorDisplayName: user.email });
  });

  it('rejects invalid password and increments failed attempts', async () => {
    await expect(authService.login(user.email, 'wrong-password'))
      .rejects.toThrow(AuthInvalidCredentialsError);

    const updated = await prisma.user.findUnique({ where: { id: user.id } });
    expect(updated!.failedLoginAttempts).toBe(1);
  });

  it('counts concurrent wrong guesses individually and locks the account', async () => {
    const attempts = Array.from({ length: 6 }, () => authService.login(user.email, 'wrong-password'));
    const results = await Promise.allSettled(attempts);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);

    const updated = await prisma.user.findUnique({ where: { id: user.id } });
    // Old read-modify-write collapsed parallel guesses to a single increment.
    expect(updated!.failedLoginAttempts).toBeGreaterThanOrEqual(5);
    expect(updated!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
  });

  it('locks the account after max failed attempts', async () => {
    const max = config.lockout.maxFailedAttempts;
    for (let i = 0; i < max; i++) {
      await authService.login(user.email, 'wrong-password').catch(() => {});
    }

    const locked = await prisma.user.findUnique({ where: { id: user.id } });
    expect(locked!.lockedUntil).toBeInstanceOf(Date);
    expect(locked!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());

    await expect(authService.login(user.email, PASSWORD))
      .rejects.toThrow(AuthAccountLockedError);
  });

  async function lockAccount() {
    for (let i = 0; i < config.lockout.maxFailedAttempts; i++) {
      await authService.login(user.email, 'wrong-password').catch(() => {});
    }
  }

  const expireLock = () => prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });

  const lockoutState = () => prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { failedLoginAttempts: true, lockedUntil: true },
  });

  it('starts a fresh failure window once a lock has expired', async () => {
    await lockAccount();
    await expireLock();

    await expect(authService.login(user.email, 'wrong-password')).rejects.toThrow(AuthInvalidCredentialsError);

    expect(await lockoutState()).toEqual({ failedLoginAttempts: 1, lockedUntil: null });
    await expect(authService.login(user.email, PASSWORD)).resolves.toMatchObject({ user: { id: user.id } });
  });

  it('counts concurrent guesses after an expired lock individually and locks again', async () => {
    await lockAccount();
    await expireLock();

    await Promise.allSettled(Array.from({ length: config.lockout.maxFailedAttempts }, () => authService.login(user.email, 'wrong-password')));

    const state = await lockoutState();
    expect(state.failedLoginAttempts).toBe(config.lockout.maxFailedAttempts);
    expect(state.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
  });

  it('lets a super admin clear a lock by setting the account ACTIVE', async () => {
    const admin = await createTestUser({ role: 'SUPER_ADMIN', status: 'ACTIVE' });
    await lockAccount();

    await userService.adminUpdate(user.id, { status: 'ACTIVE' }, admin.id);

    expect(await lockoutState()).toEqual({ failedLoginAttempts: 0, lockedUntil: null });
    await expect(authService.login(user.email, PASSWORD)).resolves.toMatchObject({ user: { id: user.id } });
  });

  it('keeps a lock through an admin edit that does not set the status', async () => {
    const admin = await createTestUser({ role: 'SUPER_ADMIN', status: 'ACTIVE' });
    await lockAccount();

    await userService.adminUpdate(user.id, { jobTitle: 'Psicóloga' }, admin.id);

    await expect(authService.login(user.email, PASSWORD)).rejects.toThrow(AuthAccountLockedError);
  });

  it('refreshes the access token with a valid refresh token', async () => {
    const { refreshToken } = await authService.login(user.email, PASSWORD);
    const { accessToken } = await authService.refreshToken(refreshToken);
    expect(accessToken).toBeTruthy();
    const segments = accessToken.split('.');
    expect(segments).toHaveLength(3);
    const payload = JSON.parse(Buffer.from(segments[1]!, 'base64').toString());
    expect(payload.id).toBe(user.id);
  });

  it('rejects a refresh token after logout (version bump)', async () => {
    const { refreshToken } = await authService.login(user.email, PASSWORD);
    await authService.logout(user.id);

    await expect(authService.refreshToken(refreshToken))
      .rejects.toThrow(AuthRefreshTokenRevokedError);
  });

  it('rejects login for a deleted user', async () => {
    await prisma.user.update({ where: { id: user.id }, data: { isDeleted: true } });
    await expect(authService.login(user.email, PASSWORD)).rejects.toThrow(AuthInvalidCredentialsError);
  });

  it('rejects refresh for a deleted user', async () => {
    const { refreshToken } = await authService.login(user.email, PASSWORD);
    await prisma.user.update({ where: { id: user.id }, data: { isDeleted: true } });
    await expect(authService.refreshToken(refreshToken)).rejects.toThrow(AuthRefreshTokenRevokedError);
  });

  it('rejects an expired/garbage refresh token', async () => {
    await expect(authService.refreshToken('not-a-real-token'))
      .rejects.toThrow(AuthRefreshTokenRevokedError);
  });

  it('changes the password and invalidates the old one', async () => {
    const NEW = 'NewPassword456!';
    await authService.changePassword(user.id, PASSWORD, NEW);

    await expect(authService.login(user.email, PASSWORD))
      .rejects.toThrow(AuthInvalidCredentialsError);

    const ok = await authService.login(user.email, NEW);
    expect(ok.user.id).toBe(user.id);
  });

  it('rejects password change with wrong current password', async () => {
    await expect(authService.changePassword(user.id, 'wrong', 'NewPassword456!'))
      .rejects.toThrow(UserInvalidCredentialsError);
  });
});
