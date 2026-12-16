# Spec: API documentation

Roadmap task: an OpenAPI description in `docs/openapi.yaml` and an interactive documentation page; when an endpoint changes, the description is updated together with the code. Status: done.

## Behaviour

### Where the documentation lives

- The interactive documentation page is served at `GET /docs`.
- The raw OpenAPI description is served at `GET /docs/openapi.yaml`, with the same content as `docs/openapi.yaml` in the repository.
- Both are available in every environment and need no login.
- The page works with no internet connection: everything it loads comes from the API server itself.

### Trying requests from the page

- Every documented endpoint can be called from the page against the running server.
- Authentication is the session cookie: the user calls `POST /auth/login` (or `POST /auth/register`) on the page, the browser keeps the cookie, and later calls to `/media` endpoints are made as that user.
- `POST /auth/logout` on the page ends the session; protected calls then return 401.
- The description declares which endpoints need the session cookie: all `/media` endpoints and `GET /auth/me`.

### What the description covers

Every endpoint the API has today, and nothing else:

- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- `GET /media`, `POST /media`, `GET /media/{id}`, `PATCH /media/{id}`, `DELETE /media/{id}`

For each endpoint it gives:

- the request body, query or path parameters, with types, required fields, defaults and limits;
- every response status the endpoint returns on purpose, with its body shape;
- one example request body (where the endpoint takes one) and one example success response.

It also gives one example of a 400 response with errors per field.

Rules the description states, as they work now:

- Type is `book`, `movie`, `series` or `game`; status is `planned`, `in_progress` or `completed`; a new item is `planned` unless stated.
- Title is 1 to 100 characters after trimming.
- Rating is an integer from 1 to 5, accepted only when the item is or becomes `completed`; otherwise the request is a 400 on `rating`.
- The server sets `completedAt` when an item becomes completed and keeps it while it stays completed. When an item leaves `completed`, its rating and `completedAt` are cleared.
- `PATCH /media/{id}` needs at least one field. Request bodies reject unknown fields.
- `GET /media` takes `type` (one value, see `specs/filter-by-type.md`), `status`, `sort` (`rating_desc` or `rating_asc`, see `specs/sort-by-rating.md`), `page` (default 1) and `perPage` (default 20, maximum 100); it returns `items`, `page`, `perPage`, `totalItems`, `totalPages`, newest first unless `sort` is given. Other query parameters are ignored.
- Another user's item, or a missing one, is a 404.
- The email is case-insensitive and unique (409 when taken); the password has at least 8 characters. Registering also logs the user in. A session lasts 7 days.
- Error bodies are `{ "message": string }`; a 400 adds `errors`, an object mapping each field (or `body` for the request as a whole) to a list of messages.

Behaviour that PRD.md lists as an open question is described as it works now, in neutral wording: not presented as a guarantee, not labelled as subject to change.

### Language

All text in the description is in English.

## Edge cases

- Opening `/docs` or `/docs/openapi.yaml` with no session cookie, or with an expired one, works the same as with a valid one.
- Calling a `/media` endpoint from the page before logging in returns 401, as documented.
- `GET /media` past the last page returns an empty `items` list with the real totals.
- `GET /media?rating=5` is not a filter: the description lists no `rating` parameter and says that unlisted query parameters are ignored.

## Acceptance criteria

- `docs/openapi.yaml` exists and is a valid OpenAPI description; a check for that runs alongside lint, typecheck and format check, and exits 0.
- Every route the API serves appears in the description, and every path in the description is served.
- For each endpoint, the documented statuses, fields, limits and defaults match what the API returns.
- `GET /docs` shows the page and `GET /docs/openapi.yaml` returns the description, with no login and with the network disconnected.
- On the page: register or log in, then `GET /media` returns 200 with the user's items; after logout it returns 401.
- CLAUDE.md links this spec and states the rule that an endpoint change updates `docs/openapi.yaml` in the same change.
- Lint, typecheck and format check exit 0.

## Out of scope

- Sorting by rating and filtering by type: separate roadmap tasks, each documented in the description by its own change.
- Fixing known defects, and documenting them: the 500 on a malformed percent-encoded path, the password length beyond which bytes are ignored, concurrent updates overwriting each other.
- Changing any API behaviour, response format or validation rule.
- An automatic comparison between the routes in code and the paths in the description; keeping them in step is the rule in CLAUDE.md.
- Documentation in languages other than English.
