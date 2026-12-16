# mediateka-api

REST API for a personal media list. It runs locally only and has no frontend.

## Docs

- `PRD.md`: business rules and open product questions. Read it before adding or changing an endpoint, a validation rule, or how status, rating, `completedAt` or item ownership behaves. If the task depends on an open question there, ask the user.
- `ROADMAP.md`: planned tasks in priority order. Read it when choosing the next task or starting a planned one.
- `specs/`: one spec per roadmap feature, named after it. Read the feature's spec before working on it or changing the behaviour it describes.
- `specs/api-docs.md`: spec for the API documentation task (`docs/openapi.yaml` and the `/docs` page). Read it before working on that task or on `/docs`.
- `specs/sort-by-rating.md`: spec for sorting the list by rating (the `sort` parameter of `GET /media`). Read it before working on that task or changing the order of `GET /media`.
- `specs/filter-by-type.md`: spec for filtering the list by type (the `type` parameter of `GET /media`). Read it before working on that task or changing which items `GET /media` returns.
- `docs/openapi.yaml`: when you add, remove or change an endpoint, its request, its responses or its rules, update this description in the same change.

## Checks

Run all four after every change; each must exit 0:

```sh
npm run lint
npm run typecheck
npm run format:check
npm run lint:openapi
```

`lint:openapi` validates `docs/openapi.yaml`, including its examples against their schemas.

`npm test` runs Vitest with supertest against `test.db`, which is recreated on every run; `dev.db` is untouched. `src/app.ts` exports `app` without listening, so tests import it directly, as `src/media/media.list.test.ts` does.

## Reuse these

Extend these instead of writing a new equivalent.

| Need                                             | Use                                                                                                                    |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Any write to `status`, `rating` or `completedAt` | `applyCompletionRule` in `src/media/completion-rule.ts`                                                                |
| Load an item its owner may see, or throw 404     | `getById(userId, id)` in `src/media/media.service.ts`                                                                  |
| Item fields returned to the client               | `mediaSelect` in `src/media/media.service.ts` (module-private)                                                         |
| Validate body, query or params                   | `validate` in `src/middleware/validate.ts`                                                                             |
| Require a login; read the current user           | `authenticate`, `getAuthUser` in `src/middleware/authenticate.ts`                                                      |
| Read, set or clear the session cookie            | `readSessionToken`, `setSessionCookie`, `clearSessionCookie` in `src/middleware/authenticate.ts`                       |
| Hash a session token                             | `hashToken` in `src/helpers/hash-token.ts`                                                                             |
| Media fields                                     | `mediaTypeSchema`, `mediaStatusSchema`, `ratingSchema`, and the private `titleSchema` in `src/media/media.schema.ts`   |
| Media requests                                   | `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema` in `src/media/media.schema.ts` |
| Auth requests                                    | `registerSchema`, `loginSchema` in `src/auth/auth.schema.ts`                                                           |
| Environment variables                            | `env` in `src/config/env.ts`; add new variables to its schema                                                          |
| Database access                                  | the `prisma` singleton in `src/db/prisma.ts`                                                                           |

Errors: throw `createError(status, message)` from `http-errors`, or a `ZodError` for a field-level 400. `src/middleware/error-handler.ts` builds every error response.

## Pitfalls

- `validate` replaces `req.body`, but puts parsed query and params in `res.locals.query` and `res.locals.params`. `req.query` and `req.params` keep the raw strings.
- The database has no CHECK constraints. The rating range lives only in Zod and the completion rule only in `applyCompletionRule`, so a direct Prisma write bypasses both.
- Scope every media query by `userId`; another user's item must look missing (404).
- Body schemas are strict, but `listMediaQuerySchema` is not: a query parameter missing from the schema is silently ignored, so `?rating=5` returns the unfiltered list.
- `update` in `src/media/media.service.ts` reads and then writes without a transaction, and rewrites `status`, `rating` and `completedAt` even for a title-only change. Concurrent updates can overwrite each other.
- A malformed percent-encoded path such as `/media/%E0` returns 500.
- bcryptjs ignores password bytes after the 72nd, and the schemas set no maximum length.
- Node runs the `.ts` files directly: relative imports need the `.ts` extension, and syntax that needs compilation (`enum`, parameter properties) fails.
- `npm run db:reset` deletes all data in `dev.db`. Prisma blocks it for AI agents until the user consents at that moment; ask first.
- The seed writes through Prisma directly, with dates relative to the time of seeding, so its dates change on every reset.
