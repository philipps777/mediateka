# Spec: filter the list by type

Roadmap task: filter the list by type. Status: in progress.

## Goal

The user can list items of a single type, for example only books. Paging, the status filter and sorting work the same way as on the full list.

## Behaviour

Done when:

- `GET /media` accepts an optional query parameter `type` that takes exactly one of `book`, `movie`, `series` or `game`.
- With `type`, the list contains only the current user's items of that type.
- Without `type`, the list returns the same items in the same order as before this change.
- With `type` and `status`, the list contains only items that match both.
- With `type` and `sort`, the filtered list is sorted as described in `specs/sort-by-rating.md`.
- The server orders the whole filtered list first and then cuts the requested page from it. Reading every page, with any `perPage`, returns each matching item exactly once.
- `totalItems` and `totalPages` count only the items that match the filters.
- The response body has the same shape as a response without `type`.
- Any `type` value other than the four above returns 400 with an error on `type`, in the usual error format. This includes an empty value, a value in a different letter case, and `type` given more than once. If other parameters are invalid too, the 400 has an error for each of them.
- Another user's items never appear in the list or in the totals. Without a login the request returns 401, the same as without `type`.

## Edge cases

- `?type=game` when the user has no games: an empty `items` list, `totalItems` 0 and `totalPages` 0.
- `?type=book&page=N` past the last page: an empty `items` list with the real totals.
- `?type=book&status=completed&sort=rating_desc`: only completed books, with rated books from 5 down to 1 and unrated books after them.
- `?type=music`: 400 on `type`.
- `?type=`: 400 on `type`.
- `?type=Book` or `?type=BOOK`: 400 on `type`.
- `?type=book&type=movie`: 400 on `type`.
- `?type=music&status=unknown&sort=rating`: 400 with errors on `type`, `status` and `sort`.
- `?type=book` without a login: 401.

## Out of scope

- Several types in one request, and excluding a type.
- Counts per type.
- Filters on other fields.
- Rejecting other unknown query parameters. PRD.md lists this as an open question, so they are still ignored.
