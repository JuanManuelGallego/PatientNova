import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { authRepository } from './auth.repository.js';
import { config } from '../utils/config/config.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from './tokens.js';
import { toUserResponse } from '../users/user.dto.js';
import { logger, maskEmail } from '../utils/api/logger.js';
import {
  AuthInvalidCredentialsError,
  AuthAccountLockedError,
  AuthRefreshTokenExpiredError,
  AuthRefreshTokenRevokedError,
  UserInvalidCredentialsError,
} from './auth.errors.js';
import { UserNotFoundError } from '../utils/errors/errors.js';
import type { UserResponse } from '../users/user.dto.js';
import { logAudit } from '../audit-log/audit-log.utils.js';
import { EntityType, ActionType, ActionSource } from '../../generated/prisma/enums.ts';

interface RefreshTokenPayload {
  type: string;
  id: string;
  version: number;
  sid: string;
  exp: number;
}

function isRefreshTokenPayload(payload: unknown): payload is RefreshTokenPayload {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'type' in payload &&
    'id' in payload &&
    'version' in payload &&
    (payload as RefreshTokenPayload).type === 'refresh' &&
    typeof (payload as RefreshTokenPayload).sid === 'string' &&
    (payload as RefreshTokenPayload).sid !== '' &&
    typeof (payload as RefreshTokenPayload).exp === 'number'
  );
}

let _dummyHash: string | undefined;
async function getDummyHash(): Promise<string> {
  if (!_dummyHash) _dummyHash = await bcrypt.hash('__dummy_timing_sink__', config.auth.bcryptRounds);
  return _dummyHash;
}

export interface LoginResult {
  user: UserResponse;
  accessToken: string;
  refreshToken: string;
}

export const authService = {
  async login(email: string, password: string): Promise<LoginResult> {
    const user = await authRepository.findByEmail(email);

    if (!user || user.isDeleted || user.status !== 'ACTIVE') {
      await bcrypt.compare(password, await getDummyHash());
      logger.info({ maskedEmail: maskEmail(email) }, 'Login failed: invalid credentials or inactive');
      throw new AuthInvalidCredentialsError();
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      logger.info({ maskedEmail: maskEmail(email), lockedUntil: user.lockedUntil }, 'Login failed: account locked');
      throw new AuthAccountLockedError();
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      let attempt: { failedAttempts: number; locked: boolean } | undefined;
      try {
        attempt = await authRepository.recordFailedAttempt(user.id, config.lockout.maxFailedAttempts, config.lockout.lockoutDurationMs);
      } catch (err) {
        logger.error({ err, userId: user.id }, 'Failed to record failed login attempt');
      }
      logger.info({ userId: user.id, maskedEmail: maskEmail(email), failedAttempts: attempt?.failedAttempts, willLock: attempt?.locked }, 'Login failed: incorrect password');
      throw new AuthInvalidCredentialsError();
    }

    const updatedUser = await authRepository.recordSuccessfulLogin(user.id);
    logger.info({ userId: user.id, maskedEmail: maskEmail(email) }, 'Login successful');

    await logAudit({
      entityType: EntityType.USER,
      entityId: user.id,
      userId: user.id,
      actionType: ActionType.LOGIN,
      source: ActionSource.API,
      actorId: user.id,
      actorDisplayName: user.email,
      description: `Usuario ${user.email} inició sesión`,
      affectedFields: ['lastLoginAt'],
      fieldsAfter: { lastLoginAt: updatedUser.lastLoginAt },
    });

    const sid = randomUUID();
    const accessToken = signAccessToken({ id: user.id, email: user.email, role: user.role, timezone: user.timezone, sid });
    const refreshToken = signRefreshToken({ id: user.id, version: user.refreshTokenVersion, sid });

    return {
      user: toUserResponse(updatedUser),
      accessToken,
      refreshToken,
    };
  },

  async logout(userId: string): Promise<void> {
    await authRepository.incrementRefreshTokenVersion(userId);
    await logAudit({
      entityType: EntityType.USER,
      entityId: userId,
      userId,
      actionType: ActionType.UPDATE,
      description: `Usuario ${userId} cerró sesión`,
      affectedFields: ['refreshTokenVersion'],
    });
    logger.info({ userId }, 'User logged out');
  },

  async refreshToken(refreshToken: string): Promise<{ accessToken: string; sessionExpiresAt: Date }> {
    let payload: unknown;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        logger.info('Token refresh failed: refresh token expired');
        throw new AuthRefreshTokenExpiredError();
      }
      logger.info('Token refresh failed: refresh token invalid or revoked');
      throw new AuthRefreshTokenRevokedError();
    }

    if (!isRefreshTokenPayload(payload)) {
      logger.warn({ payload }, 'Token refresh failed: malformed refresh token payload');
      throw new AuthRefreshTokenRevokedError();
    }

    const user = await authRepository.findByIdForAuth(payload.id);
    if (!user || user.isDeleted || user.status !== 'ACTIVE') {
      logger.info({ userId: payload.id }, 'Token refresh failed: user not found or inactive');
      throw new AuthRefreshTokenRevokedError();
    }

    if (payload.version !== user.refreshTokenVersion) {
      logger.info({ userId: user.id, tokenVersion: payload.version, currentVersion: user.refreshTokenVersion }, 'Token refresh failed: version mismatch');
      throw new AuthRefreshTokenRevokedError();
    }

    logger.info({ userId: user.id }, 'Token refreshed');

    const accessToken = signAccessToken({ id: user.id, email: user.email, role: user.role, timezone: user.timezone, sid: payload.sid });

    return { accessToken, sessionExpiresAt: new Date(payload.exp * 1000) };
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await authRepository.findByIdForAuth(userId);
    if (!user) {
      throw new UserNotFoundError(userId);
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      logger.info({ userId }, 'Password change failed: incorrect current password');
      throw new UserInvalidCredentialsError();
    }

    const passwordHash = await bcrypt.hash(newPassword, config.auth.bcryptRounds);
    await authRepository.updatePassword(userId, passwordHash);
    await logAudit({
      entityType: EntityType.USER,
      entityId: userId,
      userId,
      actionType: ActionType.UPDATE,
      description: `Usuario ${userId} cambió contraseña`,
      affectedFields: ['passwordHash'],
    });
    logger.info({ userId }, 'Password changed');
  },

  getCookieDefaults() {
    return {
      httpOnly: true,
      secure: true,
      sameSite: 'none' as const,
      ...(config.cookieDomain ? { domain: config.cookieDomain } : {}),
    };
  },
};
