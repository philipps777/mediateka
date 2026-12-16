# Mediateka: product requirements

## Product

Mediateka is a personal list of books, movies, series and games: what its owner plans to consume, is consuming, and has completed. Each list serves one person. It is a REST API that runs locally, with no frontend.

Scope is limited to the current features and the tasks in the roadmap. The roadmap is in ROADMAP.md.

## Features

- **Account**: register, log in, log out, view the current user.
- **Media items**: create, view, update and delete an item with a title, a type and a status, plus a rating once it is completed.
- **List**: browse items page by page, newest first or sorted by rating, optionally filtered by status and type.

## Business rules

### Confirmed by the product owner

- Users never see each other's items.
- A rating is an integer from 1 to 5.
- Only completed items have a rating.

### Taken from the code

These describe current behaviour. The product owner has not confirmed them.

**Items**

- The type is `book`, `movie`, `series` or `game`.
- The status is `planned`, `in_progress` or `completed`. A new item is `planned` unless stated otherwise.
- The title is 1 to 100 characters after trimming.
- A completed item may have no rating.
- The server sets the completion date when an item becomes completed. Changing an item that is already completed keeps the date.
- Another user's item is reported as not found.
- The list returns 20 items per page by default and 100 at most.

**Account**

- An email belongs to one account, regardless of letter case.
- A password has at least 8 characters.
- Registering also logs the user in.
- A session lasts 7 days from login and is not extended by use. A user can have several sessions at once.

## Open questions

Until a question is answered, the current behaviour stays.

| Question                                                                        | Current behaviour                             |
| ------------------------------------------------------------------------------- | --------------------------------------------- |
| When an item leaves `completed`, should its rating and completion date be kept? | Both are erased                               |
| Can the user set the completion date, for example for a book read last year?    | No, only the server sets it                   |
| Can a rating be removed while the item stays completed?                         | No, it can only be changed                    |
| Are three statuses enough, or is another needed, such as "abandoned"?           | Three statuses                                |
| Are all status transitions allowed?                                             | Yes, any to any                               |
| Can the same title and type be added twice?                                     | Yes                                           |
| Which timezone defines a day, month or year?                                    | Undefined; timestamps are stored in UTC       |
| Should unknown query parameters be rejected?                                    | No, they are ignored                          |
| What must not change (response format, database schema, dependencies)?          | Not defined                                   |
| Are tests required for every change?                                            | Not defined; sorting and filtering have tests |
