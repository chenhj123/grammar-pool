import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOpenApiDocument } from '../src/openapi.js';
import {
  api,
  createTestApp,
  signUp,
  type TestApp,
} from './helpers/test-app.js';

describe('Authentication (e2e)', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(() => ctx.close());

  it('answers the health checks without a token', async () => {
    const live = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/health/live',
    });
    expect(live.statusCode).toBe(200);

    const ready = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/health/ready',
    });
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' } },
    });
  });

  it('describes itself with an OpenAPI document', () => {
    const document = createOpenApiDocument(ctx.app);

    // Every operation needs the bearer token, unless it says otherwise.
    expect(document.security).toEqual([{ bearer: [] }]);
    expect(document.components?.securitySchemes?.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });

    const create = document.paths['/api/v1/grammar-items'].post;
    expect(create).toBeDefined();
    const requestBody = create?.requestBody as {
      content: Record<
        string,
        { schema: { properties: Record<string, unknown>; required: string[] } }
      >;
    };
    const body = requestBody.content['application/json'].schema;
    // The request bodies come from the same schemas that validate them.
    expect(Object.keys(body.properties)).toEqual(
      expect.arrayContaining(['title', 'category', 'summary', 'explanation']),
    );
    expect(body.required).toContain('title');

    // The public routes ask for no token.
    expect(document.paths['/api/v1/auth/sign-up'].post?.security).toEqual([{}]);
    expect(document.paths['/api/v1/health/live'].get?.security).toEqual([{}]);
  });

  it('sends security headers with every response', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/health/live',
    });

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toBeDefined();
  });

  it('refuses a request without a token, and says what it accepts', async () => {
    const res = await api(ctx.app).get('/grammar-items');

    expect(res.statusCode).toBe(401);
    expect(res.headers['www-authenticate']).toContain('Bearer');
    expect(res.json()).toMatchObject({
      statusCode: 401,
      code: 'missing_credentials',
    });
  });

  it('signs a learner up and returns tokens', async () => {
    const res = await api(ctx.app).post('/auth/sign-up', {
      email: 'ada@example.com',
      password: 'correct horse battery',
      displayName: 'Ada',
      timezone: 'Asia/Shanghai',
    });

    expect(res.statusCode).toBe(201);
    const body = res.json<{
      accessToken: string;
      refreshToken: string;
      user: { email: string };
    }>();
    expect(body.accessToken).toBeTypeOf('string');
    expect(body.refreshToken).toBeTypeOf('string');
    expect(body.user).toMatchObject({
      email: 'ada@example.com',
      displayName: 'Ada',
      timezone: 'Asia/Shanghai',
    });
    expect(body.user).not.toHaveProperty('passwordHash');
  });

  it('refuses an email that is already registered', async () => {
    const res = await api(ctx.app).post('/auth/sign-up', {
      email: 'ADA@example.com',
      password: 'another good password',
      displayName: 'Ada again',
    });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it('reports every invalid field of a body', async () => {
    const res = await api(ctx.app).post('/auth/sign-up', {
      email: 'not-an-email',
      password: 'short',
      displayName: '',
    });

    expect(res.statusCode).toBe(400);
    const body = res.json<{
      code: string;
      message: string;
      details: string[];
    }>();
    expect(body).toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Request validation failed',
    });
    expect(body.details.join(' ')).toContain('email');
    expect(body.details.join(' ')).toContain('password');
    expect(body.details.join(' ')).toContain('displayName');
  });

  it('signs in, and refuses a wrong password', async () => {
    const ok = await api(ctx.app).post('/auth/token', {
      email: 'ada@example.com',
      password: 'correct horse battery',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({
      accessToken: expect.any(String),
      expiresIn: 900,
    });

    const wrong = await api(ctx.app).post('/auth/token', {
      email: 'ada@example.com',
      password: 'wrong password',
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('reads and updates the signed-in learner', async () => {
    const { accessToken } = await signUp(ctx.app, 'grace@example.com');

    const me = await api(ctx.app, accessToken).get('/me');
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ email: 'grace@example.com' });

    const updated = await api(ctx.app, accessToken).patch('/me', {
      displayName: 'Grace Hopper',
      timezone: 'America/New_York',
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      displayName: 'Grace Hopper',
      timezone: 'America/New_York',
    });

    const unknownZone = await api(ctx.app, accessToken).patch('/me', {
      timezone: 'Mars/Olympus',
    });
    expect(unknownZone.statusCode).toBe(400);
  });

  it('rotates refresh tokens and revokes the family when one is reused', async () => {
    const { refreshToken } = await signUp(ctx.app, 'carol@example.com');
    const refresh = (token: string) =>
      api(ctx.app).post('/auth/token/refresh', { refreshToken: token });

    const first = await refresh(refreshToken);
    expect(first.statusCode).toBe(200);
    const successor = first.json<{ refreshToken: string }>().refreshToken;
    expect(successor).not.toBe(refreshToken);

    // Reused: the family is revoked, so the successor stops working too.
    expect((await refresh(refreshToken)).statusCode).toBe(401);
    expect((await refresh(successor)).statusCode).toBe(401);
  });

  it('keeps refresh tokens in the database, by their hash', async () => {
    const { user, refreshToken } = await signUp(ctx.app, 'dave@example.com');

    const stored = await ctx.prisma.refreshToken.findMany({
      where: { userId: user.id },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0].id).not.toBe(refreshToken);
    expect(stored[0]).toMatchObject({ usedAt: null, revoked: false });

    const refreshed = await api(ctx.app).post('/auth/token/refresh', {
      refreshToken,
    });
    expect(refreshed.statusCode).toBe(200);

    const after = await ctx.prisma.refreshToken.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(after).toHaveLength(2);
    expect(after[0].usedAt).not.toBeNull();
    expect(after[1]).toMatchObject({
      familyId: stored[0].familyId,
      usedAt: null,
      revoked: false,
    });
  });
});
