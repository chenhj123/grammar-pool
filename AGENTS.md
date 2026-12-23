# AGENTS.md

## Project

Grammar Pool is a NestJS 12 API for learning English grammar on the Ebbinghaus forgetting curve. `README.md` describes the features, the endpoints and the setup.

## What differs from older NestJS projects

- **ESM.** The project and every Nest package are ES modules: relative imports end in `.js`, and there is no `__dirname`.
- **Validation is Zod.** A global `StandardSchemaValidationPipe` validates the parameters that declare a schema: `@Body({ schema })`, `@Query({ schema })`, `@Param('id', { schema })`. There are no class-validator DTOs. The same schemas generate the OpenAPI document.
  - `schema.partial()` still fills a field the client left out with its `.default()`. For a PATCH schema, make each field optional on its own with `.removeDefault().optional()`.
- **Authentication is `@nestjs/authentication`.** Its guard is global: every route needs a signed-in user unless it is marked `@Public()`. Read the user with `@CurrentUser('id')`. The user type is declared once in `src/modules/auth/auth-types.ts`. Refresh tokens are kept in PostgreSQL by `PrismaRefreshTokenStore`.
- **Prisma is ORM 7.** The `prisma-client` generator writes to `src/generated/prisma`, which is not in version control: run `pnpm prisma:generate` after a fresh checkout or a schema change, and never edit the generated files. The CLI reads `prisma7.config.ts`. `PrismaService` passes the `@prisma/adapter-pg` driver adapter to the client.
- **The model is `@nestjs/ai`.** It wraps the AI SDK with an OpenAI-compatible provider. Model output is validated by a Zod schema; prompts live in `src/modules/ai/ai.prompts.ts` and carry a `PROMPT_VERSION`.
- **Tests are Vitest.** Unit tests sit beside the code as `*.spec.ts`; end-to-end tests are `test/*.e2e-spec.ts` and boot the whole application on PGlite through `test/helpers/test-app.ts`, with a fake model and an in-memory mailbox. Mocks are `vi.fn()`.

## Conventions

- **Layering.** Controller → service → repository. Only repositories import `PrismaService`.
- **Ownership.** Every query of learner-owned data filters by `userId`, so another learner's record is as missing as one that does not exist.
- **Errors.** Throw `AppException` with a stable `code`. `AllExceptionsFilter` renders every error and translates database errors; nothing internal reaches the client.
- **Time.** Instants are stored in UTC. Day boundaries follow the learner's time zone; use the helpers in `src/common/utils/date.ts`.
- **Comments** explain why, in English, and stay next to the code they explain. Identifiers are English.
- **Commits** follow Conventional Commits; a pre-commit hook runs lint and format on staged files.

## Commands

```bash
pnpm typecheck      # tsc --noEmit
pnpm lint           # oxlint with type-aware rules
pnpm format:check   # prettier
pnpm test           # unit tests
pnpm test:e2e       # end-to-end tests, no database server needed
pnpm build          # nest build
```

Run typecheck, lint, format:check and the tests before handing work back. End-to-end tests need no Docker, PostgreSQL or model key.
