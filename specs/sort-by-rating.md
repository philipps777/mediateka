# Spec: sort the list by rating

Roadmap task: sort the list by rating. Status: in progress.

## Behaviour

### Requesting the sort

- `GET /media` takes an optional query parameter `sort` with one of two values:
  - `rating_desc`: highest rating first;
  - `rating_asc`: lowest rating first.
- Without `sort`, the list is returned as it is today: newest first.

### Order of items

- Items with a rating come first, ordered by rating in the requested direction.
- Items without a rating come after all rated items, in both directions. This covers every item that is not completed and every completed item that has no rating.
- Items with the same rating, and items without a rating among themselves, are ordered newest first, in both directions.
- The order is fully determined, so a given list always comes back in the same order: paging through it returns every item exactly once.

### With the other parameters

- `sort` works together with `status`, `page` and `perPage`. The whole filtered list is sorted first, then the requested page is cut from it.
- `page`, `perPage`, `totalItems` and `totalPages` mean the same as without `sort`, and their values do not depend on `sort`.
- The response body has the same shape as without `sort`.
- As for every `/media` endpoint, only the current user's items are listed, and the request needs a login.

### Invalid values

- Any value of `sort` other than `rating_desc` or `rating_asc` is a 400, with an error on `sort`. This includes an empty value, a value in a different letter case, and `sort` given more than once.

### Documentation

- `docs/openapi.yaml` describes the `sort` parameter of `GET /media`: its two values, that it is optional, the order of unrated items and of ties, and the 400 for an invalid value.

## Edge cases

- `?sort=rating_desc&status=planned`: no item has a rating, so the list is the same as without `sort`, newest first.
- `?sort=rating_asc` when all items are unrated: the same as without `sort`.
- A completed item without a rating comes after every rated item, in both directions.
- `?sort=rating_desc&page=N` past the last page: an empty `items` list with the real totals.
- `?sort=rating` or `?sort=desc`: 400 on `sort`.
- `?sort=RATING_DESC`: 400 on `sort`.
- `?sort=`: 400 on `sort`.
- `?sort=rating_asc&sort=rating_desc`: 400 on `sort`.
- `?sort=rating_desc&status=unknown`: 400, with errors on both parameters.
- Without a login, `GET /media?sort=rating_desc` is a 401, as without `sort`.

## Acceptance criteria

- `GET /media?sort=rating_desc` returns rated items from 5 down to 1, then unrated items; items with the same rating, and unrated items, are newest first.
- `GET /media?sort=rating_asc` returns rated items from 1 up to 5, then unrated items; items with the same rating, and unrated items, are newest first.
- `GET /media` without `sort` returns the same items in the same order as before this change.
- With `status`, only items with that status are sorted and returned.
- Reading every page of a sorted list, with any `perPage`, returns each of the user's matching items exactly once.
- The totals with `sort` equal the totals without it for the same `status`.
- Another user's items never appear in a sorted list.
- Each invalid `sort` value from the edge cases returns 400 with an error on `sort`, in the usual error format.
- `docs/openapi.yaml` documents `sort` as described above, and its examples pass validation.
- Lint, typecheck, format check and the OpenAPI check exit 0.

## Out of scope

- Sorting by any other field, such as title or dates, and sorting by several fields at once.
- Filtering by type: a separate roadmap task.
- Changes to the response format or to the rating rules.
- Rejecting other unknown query parameters; PRD.md lists this as an open question, and they stay ignored.
- Fixing known defects listed in CLAUDE.md.
- Any change to the list when `sort` is not given.
