import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { googleRouter, OAUTH_BINDING_COOKIE } from '../../../src/google/google.routes.js';
import {
  googleConnectionRepository,
  googleOAuthStateRepository,
  hashState,
  OAUTH_STATE_TTL_MS,
  REQUIRED_SCOPE,
} from '../../../src/google/google-connection.repository.js';
import { createTestUser, authReq, csrfHeaders, invokeRoute } from '../helpers.js';
import { EntityType, ActionType } from '../../../generated/prisma/enums.ts';
import { OAuth2Client } from 'google-auth-library';

let userId: string;
let userEmail: string;

beforeEach(async () => {
  const user = await createTestUser({ role: 'ADMIN' });
  userId = user.id;
  userEmail = user.email;
  vi.clearAllMocks();
});

function baseReq(overrides: Record<string, unknown> = {}) {
  return authReq({ id: userId, email: userEmail, role: 'ADMIN' }, {
    headers: { ...csrfHeaders(), origin: 'http://localhost:3000' },
    ...overrides,
  });
}

describe('google routes (integration)', () => {
  describe('GET /v1/google/connection', () => {
    it('requires authentication', async () => {
      const res = await invokeRoute(googleRouter, 'get', '/connection', {
        ...authReq({ id: userId, email: userEmail, role: 'ADMIN' }),
        cookies: {},
      });
      expect(res.statusCode).toBe(401);
    });

    it('requires admin role', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.local', role: 'VIEWER' });
      const res = await invokeRoute(googleRouter, 'get', '/connection', authReq({ id: viewer.id, email: viewer.email, role: 'VIEWER' }));
      expect(res.statusCode).toBe(403);
    });

    it('returns connected: false when no connection', async () => {
      const res = await invokeRoute(googleRouter, 'get', '/connection', baseReq());

      expect(res.statusCode).toBe(200);
      expect((res.body as any).success).toBe(true);
      expect((res.body as any).data).toEqual({
        status: 'not_connected', connected: false,
        connectedAt: null, lastUsedAt: null, lastCheckedAt: null, disconnectedAt: null,
      });
    });

    it('requires the exact Origin to run a check', async () => {
      const res = await invokeRoute(googleRouter, 'post', '/connection/verify', baseReq({ headers: { ...csrfHeaders() } }));
      expect(res.statusCode).toBe(403);
    });

    it('POST /connection/verify checks the token with Google and reports an expired connection', async () => {
      await googleConnectionRepository.upsertConnection(userId, {
        refreshToken: 'token',
        grantedScopes: [REQUIRED_SCOPE],
      });
      const spy = vi.spyOn(OAuth2Client.prototype as unknown as { refreshTokenNoCache: () => Promise<unknown> }, 'refreshTokenNoCache')
        .mockRejectedValue(Object.assign(new Error('invalid_grant'), { response: { data: { error: 'invalid_grant' } } }));

      try {
        const plain = await invokeRoute(googleRouter, 'get', '/connection', baseReq());
        expect((plain.body as any).data.status).toBe('connected');
        expect(spy).not.toHaveBeenCalled();

        const res = await invokeRoute(googleRouter, 'post', '/connection/verify', baseReq());
        expect(res.statusCode).toBe(200);
        expect((res.body as any).data).toMatchObject({ status: 'expired', connected: false });
        expect(spy).toHaveBeenCalledTimes(1);
      } finally {
        spy.mockRestore();
      }
    });

    it('POST /connection/verify records the check time on a healthy connection', async () => {
      await googleConnectionRepository.upsertConnection(userId, {
        refreshToken: 'token',
        grantedScopes: [REQUIRED_SCOPE],
      });
      const spy = vi.spyOn(OAuth2Client.prototype as unknown as { refreshTokenNoCache: () => Promise<unknown> }, 'refreshTokenNoCache')
        .mockResolvedValue({ tokens: { access_token: 'access', expiry_date: Date.now() + 3_600_000 }, res: null });

      try {
        const res = await invokeRoute(googleRouter, 'post', '/connection/verify', baseReq());
        expect(res.statusCode).toBe(200);
        expect((res.body as any).data.status).toBe('connected');
        expect((res.body as any).data.lastCheckedAt).toBeInstanceOf(Date);
      } finally {
        spy.mockRestore();
      }
    });

    it('returns connected: true with details when connected', async () => {
      await googleConnectionRepository.upsertConnection(userId, {
        refreshToken: 'token',
        grantedScopes: [REQUIRED_SCOPE, 'extra'],
      });

      const res = await invokeRoute(googleRouter, 'get', '/connection', baseReq());

      expect(res.statusCode).toBe(200);
      expect((res.body as any).data.connected).toBe(true);
      expect((res.body as any).data.grantedScopes).toBeUndefined();
      expect((res.body as any).data.connectedAt).toBeDefined();
      expect((res.body as any).data.lastUsedAt).toBeNull();
    });
  });

  describe('POST /v1/google/connection/verify rate limit', () => {
    it('allows 5 checks per minute per provider; plain status reads are not limited', async () => {
      await googleConnectionRepository.upsertConnection(userId, {
        refreshToken: 'token',
        grantedScopes: [REQUIRED_SCOPE],
      });
      const spy = vi.spyOn(OAuth2Client.prototype as unknown as { refreshTokenNoCache: () => Promise<unknown> }, 'refreshTokenNoCache')
        .mockResolvedValue({ tokens: { access_token: 'access', expiry_date: Date.now() + 3_600_000 }, res: null });

      try {
        for (let i = 0; i < 5; i++) {
          const ok = await invokeRoute(googleRouter, 'post', '/connection/verify', baseReq());
          expect(ok.statusCode).toBe(200);
        }
        const limited = await invokeRoute(googleRouter, 'post', '/connection/verify', baseReq());
        expect(limited.statusCode).toBe(429);
        expect(spy).toHaveBeenCalledTimes(5);

        expect((await invokeRoute(googleRouter, 'get', '/connection', baseReq())).statusCode).toBe(200);

        const other = await createTestUser({ email: 'other-admin@test.local', role: 'ADMIN' });
        const otherRes = await invokeRoute(googleRouter, 'post', '/connection/verify', authReq(
          { id: other.id, email: other.email, role: 'ADMIN' }, { headers: { ...csrfHeaders(), origin: 'http://localhost:3000' } },
        ));
        expect(otherRes.statusCode).toBe(200);
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('POST /v1/google/oauth/start', () => {
    it('requires authentication', async () => {
      const res = await invokeRoute(googleRouter, 'post', '/oauth/start', {
        ...authReq({ id: userId, email: userEmail, role: 'ADMIN' }),
        cookies: {},
        body: { returnPath: '/appointments' },
      });
      expect(res.statusCode).toBe(401);
    });

    it('requires admin role', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.local', role: 'VIEWER' });
      const res = await invokeRoute(googleRouter, 'post', '/oauth/start', authReq({ id: viewer.id, email: viewer.email, role: 'VIEWER' }, { body: { returnPath: '/appointments' } }));
      expect(res.statusCode).toBe(403);
    });

    it('requires valid origin', async () => {
      const res = await invokeRoute(googleRouter, 'post', '/oauth/start', authReq({ id: userId, email: userEmail, role: 'ADMIN' }, { headers: { ...csrfHeaders(), origin: 'http://evil.com' }, body: { returnPath: '/appointments' } }));
      expect(res.statusCode).toBe(403);
    });

    it('returns authUrl for a valid Origin', async () => {
      const res = await invokeRoute(googleRouter, 'post', '/oauth/start', baseReq({ body: { returnPath: '/appointments', isReconnect: false } }));
      expect(res.statusCode).toBe(200);
      expect((res.body as any).data.authUrl).toContain('accounts.google.com');
    });
  });

  describe('GET /v1/google/oauth/callback', () => {
    it('redirects to completion page with error for missing params', async () => {
      const res = await invokeRoute(googleRouter, 'get', '/oauth/callback', authReq({ id: userId, email: userEmail, role: 'ADMIN' }, { query: {} }));
      expect(res.statusCode).toBe(302);
      const location = String(res.headers?.Location ?? res.headers?.location ?? '');
      expect(location).toContain('/google/oauth-complete?success=false');
    });

    it('redirects with error for invalid state', async () => {
      const res = await invokeRoute(googleRouter, 'get', '/oauth/callback', authReq({ id: userId, email: userEmail, role: 'ADMIN' }, { query: { code: 'fake', state: 'invalid' } }));
      expect(res.statusCode).toBe(302);
      const location = String(res.headers?.Location ?? res.headers?.location ?? '');
      expect(location).toContain('error=invalid_state');
    });

    it('consumes valid state on provider denial and returns only a sanitized outcome', async () => {
      const { state } = await googleOAuthStateRepository.create(userId, '/appointments');
      const cookies = { [ OAUTH_BINDING_COOKIE ]: hashState(state) };
      const res = await invokeRoute(googleRouter, 'get', '/oauth/callback', {
        query: { error: 'raw_provider_error', error_description: 'secret', state }, cookies,
      });
      const location = String(res.headers?.location ?? '');
      expect(location).toContain('error=authorization_denied');
      expect(location).not.toContain('raw_provider_error');
      expect(location).not.toContain('secret');

      const replay = await invokeRoute(googleRouter, 'get', '/oauth/callback', { query: { code: 'unused', state }, cookies });
      expect(String(replay.headers?.location ?? '')).toContain('error=state_consumed');
    });

    describe('browser binding', () => {
      let restore: () => void;
      beforeEach(() => {
        const proto = OAuth2Client.prototype as unknown as Record<string, unknown>;
        const original = { getToken: proto.getToken, getTokenInfo: proto.getTokenInfo };
        proto.getToken = vi.fn().mockResolvedValue({ tokens: { access_token: 'access', refresh_token: 'rt-consented' } });
        proto.getTokenInfo = vi.fn().mockResolvedValue({ scopes: [ REQUIRED_SCOPE ] });
        restore = () => Object.assign(proto, original);
      });
      afterEach(() => restore());

      async function start() {
        const res = await invokeRoute(googleRouter, 'post', '/oauth/start', baseReq({ body: { returnPath: '/appointments', isReconnect: true } }));
        expect(res.statusCode).toBe(200);
        const state = new URL((res.body as any).data.authUrl).searchParams.get('state')!;
        return { state, binding: (res as any).cookies[ OAUTH_BINDING_COOKIE ] as { value: string; options: Record<string, unknown> } };
      }

      it('start sets an HttpOnly cookie scoped to the OAuth paths that expires with the state', async () => {
        const { state, binding } = await start();
        expect(binding.value).toBe(hashState(state));
        expect(binding.options).toMatchObject({ httpOnly: true, secure: true, path: '/v1/google/oauth', maxAge: OAUTH_STATE_TTL_MS });
      });

      it('links the account when the starting browser completes consent, and clears the cookie', async () => {
        const { state, binding } = await start();
        const res = await invokeRoute(googleRouter, 'get', '/oauth/callback', {
          query: { code: 'code', state }, cookies: { [ OAUTH_BINDING_COOKIE ]: binding.value },
        });
        expect(String(res.headers?.location ?? '')).toContain('success=true');
        expect((res as any).cookies[ OAUTH_BINDING_COOKIE ].cleared).toBe(true);
        expect((await googleConnectionRepository.findByUserId(userId))?.refreshToken).toBe('rt-consented');
      });

      it.each([
        [ 'no cookie', () => ({}) ],
        [ "another flow's cookie", () => ({ [ OAUTH_BINDING_COOKIE ]: hashState('another-state') }) ],
        [ "another provider's session", async () => {
          const other = await createTestUser({ role: 'ADMIN' });
          return authReq({ id: other.id, email: other.email, role: 'ADMIN' }).cookies;
        } ],
      ])('refuses a callback with %s: no connection is written and the state is not consumed', async (_label, cookiesOf) => {
        const { state, binding } = await start();
        const res = await invokeRoute(googleRouter, 'get', '/oauth/callback', { query: { code: 'code', state }, cookies: await cookiesOf() });
        const location = String(res.headers?.location ?? '');
        expect(location).toContain('success=false');
        expect(location).toContain('error=invalid_state');
        expect(await googleConnectionRepository.findByUserId(userId)).toBeNull();

        const own = await invokeRoute(googleRouter, 'get', '/oauth/callback', {
          query: { code: 'code', state }, cookies: { [ OAUTH_BINDING_COOKIE ]: binding.value },
        });
        expect(String(own.headers?.location ?? '')).toContain('success=true');
      });
    });
  });

  describe('DELETE /v1/google/connection', () => {
    it('requires authentication', async () => {
      const res = await invokeRoute(googleRouter, 'delete', '/connection', {
        ...authReq({ id: userId, email: userEmail, role: 'ADMIN' }),
        cookies: {},
      });
      expect(res.statusCode).toBe(401);
    });

    it('requires admin role', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.local', role: 'VIEWER' });
      const res = await invokeRoute(googleRouter, 'delete', '/connection', authReq({ id: viewer.id, email: viewer.email, role: 'VIEWER' }));
      expect(res.statusCode).toBe(403);
    });

    it('requires valid origin', async () => {
      const res = await invokeRoute(googleRouter, 'delete', '/connection', authReq({ id: userId, email: userEmail, role: 'ADMIN' }, { headers: { ...csrfHeaders(), origin: 'http://evil.com' } }));
      expect(res.statusCode).toBe(403);
    });

    it('deletes connection for a valid Origin', async () => {
      await googleConnectionRepository.upsertConnection(userId, {
        refreshToken: 'token',
        grantedScopes: [REQUIRED_SCOPE],
      });

      const oauthClient = vi.mocked(await import('google-auth-library')).OAuth2Client;
      oauthClient.prototype.revokeToken = vi.fn().mockResolvedValue(undefined);
      const res = await invokeRoute(googleRouter, 'delete', '/connection', baseReq());

      expect(res.statusCode).toBe(200);
      expect((res.body as any).success).toBe(true);
      expect(await googleConnectionRepository.findByUserId(userId)).toBeNull();
    });
  });

  describe('POST /v1/google/meet', () => {
    it('requires authentication', async () => {
      const res = await invokeRoute(googleRouter, 'post', '/meet', {
        ...authReq({ id: userId, email: userEmail, role: 'ADMIN' }),
        cookies: {},
      });
      expect(res.statusCode).toBe(401);
    });

    it('requires admin role', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.local', role: 'VIEWER' });
      const res = await invokeRoute(googleRouter, 'post', '/meet', authReq({ id: viewer.id, email: viewer.email, role: 'VIEWER' }));
      expect(res.statusCode).toBe(403);
    });

    it('requires valid origin', async () => {
      const res = await invokeRoute(googleRouter, 'post', '/meet', authReq({ id: userId, email: userEmail, role: 'ADMIN' }, { headers: { ...csrfHeaders(), origin: 'http://evil.com' } }));
      expect(res.statusCode).toBe(403);
    });

    it('returns 409 when no connection with a valid Origin', async () => {
      const res = await invokeRoute(googleRouter, 'post', '/meet', baseReq());
      expect(res.statusCode).toBe(409);
      expect((res.body as any).error).toMatch(/Google account not connected/);
    });
  });

  describe('audit logging', () => {
    it('logs disconnection', async () => {
      const connection = await googleConnectionRepository.upsertConnection(userId, {
        refreshToken: 'token',
        grantedScopes: [REQUIRED_SCOPE],
      });
      const oauthClient = vi.mocked(await import('google-auth-library')).OAuth2Client;
      oauthClient.prototype.revokeToken = vi.fn().mockResolvedValue(undefined);
      await invokeRoute(googleRouter, 'delete', '/connection', baseReq());

      const audit = await prisma.auditLog.findFirst({
        where: { entityType: EntityType.GOOGLE_CONNECTION, entityId: connection.id },
        orderBy: { eventTimeUtc: 'desc' },
      });
      expect(audit).not.toBeNull();
      expect(audit!.actionType).toBe(ActionType.DELETE);
      expect(audit!.description).toBe('Google connection disconnected');
    });
  });
});
