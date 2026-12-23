import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { FakeModel, overrideModels } from '@nestjs/ai/testing';
import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { AppModule } from '../../src/app.module.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { setupApp } from '../../src/setup-app.js';

const migration = readFileSync(
  new URL(
    '../../prisma/migrations/20261214000000_init/migration.sql',
    import.meta.url,
  ),
  'utf8',
);

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; email: string; displayName: string; timezone: string };
}

export interface TestApp {
  app: NestNodeApplication;
  prisma: PrismaClient;
  /** Stands in for the language model: give it the answers a test expects. */
  model: FakeModel;
  mailbox: InMemoryMailTransport;
  close(): Promise<void>;
}

/**
 * The whole application, on PostgreSQL compiled to WebAssembly with the real
 * migrations applied. No database server, no listening port and no mail
 * server are needed: requests go through `app.inject()`.
 */
export async function createTestApp(): Promise<TestApp> {
  const pglite = new PGlite();
  await pglite.exec(migration);

  const prisma = new PrismaClient({ adapter: new PrismaPGlite(pglite) });
  const model = new FakeModel();
  const mailbox = new InMemoryMailTransport();

  const moduleRef = await overrideModels(
    Test.createTestingModule({ imports: [AppModule] }),
    {
      default: model,
    },
  )
    .overrideProvider(PrismaService)
    .useValue(prisma)
    // scrypt at the default cost takes 128 MiB and a few hundred ms per hash.
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    .overrideProvider(MailTransport)
    .useValue(mailbox)
    .compile();

  const app = moduleRef.createNestApplication<NestNodeApplication>(
    new NodeAdapter(),
  );
  setupApp(app);
  await app.init();

  return {
    app,
    prisma,
    model,
    mailbox,
    async close() {
      await app.close();
      await pglite.close();
    },
  };
}

type Payload = Record<string, unknown> | string | Buffer;

/** What `app.inject()` answers with. */
type InjectResponse = Awaited<ReturnType<NestNodeApplication['inject']>>;

/** A small client for the API, with the token of the signed-in learner. */
export interface ApiClient {
  get(url: string): Promise<InjectResponse>;
  post(url: string, payload?: Payload): Promise<InjectResponse>;
  patch(url: string, payload?: Payload): Promise<InjectResponse>;
  delete(url: string): Promise<InjectResponse>;
}

const auth = (token?: string): Record<string, string> =>
  token ? { authorization: `Bearer ${token}` } : {};

const request = (
  app: NestNodeApplication,
  method: string,
  url: string,
  token?: string,
) => app.inject({ method, url: `/api/v1${url}`, headers: auth(token) });

export function api(app: NestNodeApplication, token?: string): ApiClient {
  return {
    get: (url: string) => request(app, 'GET', url, token),
    post: (url: string, payload?: Payload) =>
      app.inject({
        method: 'POST',
        url: `/api/v1${url}`,
        headers: auth(token),
        payload,
      }),
    patch: (url: string, payload?: Payload) =>
      app.inject({
        method: 'PATCH',
        url: `/api/v1${url}`,
        headers: auth(token),
        payload,
      }),
    delete: (url: string) => request(app, 'DELETE', url, token),
  };
}

export async function signUp(
  app: NestNodeApplication,
  email: string,
): Promise<Tokens> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/sign-up',
    payload: {
      email,
      password: 'correct horse battery',
      displayName: email.split('@')[0],
    },
  });
  if (res.statusCode !== 201) {
    throw new Error(`Sign-up failed with ${res.statusCode}: ${res.body}`);
  }
  return res.json<Tokens>();
}

/** A `multipart/form-data` body with a few fields and one file. */
export function multipart(
  fields: Record<string, string>,
  file: {
    name: string;
    filename: string;
    contentType: string;
    content: string;
  },
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = 'grammar-pool-test-boundary';
  const parts = Object.entries(fields).map(([name, value]) =>
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
    ),
  );
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\n` +
        `Content-Type: ${file.contentType}\r\n\r\n`,
    ),
    Buffer.from(file.content),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  );
  return {
    payload: Buffer.concat(parts),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}
