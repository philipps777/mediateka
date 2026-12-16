import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

type Item = { id: number; status: string; rating: number | null };
type Page = {
  items: Item[];
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
};
type ValidationBody = { message: string; errors: Record<string, string[]> };

type Agent = ReturnType<typeof request.agent>;
type Seed = {
  status: "planned" | "in_progress" | "completed";
  rating?: number;
};

// Created in this order, so a later item is newer.
const ownSeed: Seed[] = [
  { status: "completed", rating: 3 },
  { status: "planned" },
  { status: "completed", rating: 5 },
  { status: "completed" },
  { status: "completed", rating: 1 },
  { status: "in_progress" },
  { status: "completed", rating: 3 },
  { status: "completed", rating: 4 },
  { status: "planned" },
  { status: "completed", rating: 2 },
  { status: "completed", rating: 5 },
  { status: "completed" },
];

let owner: Agent;
let own: Item[] = [];
let otherIds: number[] = [];

async function register(): Promise<Agent> {
  const agent = request.agent(app);
  const email = `user-${crypto.randomUUID()}@example.com`;
  await agent
    .post("/auth/register")
    .send({ email, password: "password123" })
    .expect(201);
  return agent;
}

async function createItems(agent: Agent, seed: Seed[]): Promise<Item[]> {
  const items: Item[] = [];
  for (const [index, entry] of seed.entries()) {
    const res = await agent
      .post("/media")
      .send({ title: `Item ${index}`, type: "book", ...entry })
      .expect(201);
    items.push(res.body as Item);
  }
  return items;
}

async function getPage(query: string): Promise<Page> {
  const res = await owner.get(`/media?${query}`).expect(200);
  return res.body as Page;
}

async function getIds(query: string): Promise<number[]> {
  return (await getPage(query)).items.map((item) => item.id);
}

function newestFirst(items: Item[]): Item[] {
  return [...items].sort((a, b) => b.id - a.id);
}

function expectedOrder(items: Item[], direction: "asc" | "desc"): number[] {
  const rated = newestFirst(items.filter((item) => item.rating !== null));
  const unrated = newestFirst(items.filter((item) => item.rating === null));
  const sign = direction === "desc" ? -1 : 1;
  // Array.prototype.sort is stable, so equal ratings stay newest first.
  rated.sort((a, b) => sign * ((a.rating ?? 0) - (b.rating ?? 0)));
  return [...rated, ...unrated].map((item) => item.id);
}

beforeAll(async () => {
  owner = await register();
  own = await createItems(owner, ownSeed);
  const other = await register();
  otherIds = (
    await createItems(other, [
      { status: "completed", rating: 5 },
      { status: "completed", rating: 1 },
      { status: "planned" },
    ])
  ).map((item) => item.id);
});

describe("GET /media?sort", () => {
  it("rating_desc: ratings 5 to 1, then unrated; ties newest first", async () => {
    const page = await getPage("sort=rating_desc&perPage=100");
    expect(page.items.map((item) => item.id)).toEqual(
      expectedOrder(own, "desc"),
    );
    expect(page.items.map((item) => item.rating)).toEqual([
      5,
      5,
      4,
      3,
      3,
      2,
      1,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("rating_asc: ratings 1 to 5, then unrated; ties newest first", async () => {
    const page = await getPage("sort=rating_asc&perPage=100");
    expect(page.items.map((item) => item.id)).toEqual(
      expectedOrder(own, "asc"),
    );
    expect(page.items.map((item) => item.rating)).toEqual([
      1,
      2,
      3,
      3,
      4,
      5,
      5,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("without sort, returns items newest first as before", async () => {
    expect(await getIds("perPage=100")).toEqual(
      newestFirst(own).map((item) => item.id),
    );
  });

  it("with status, sorts only items with that status", async () => {
    const completed = own.filter((item) => item.status === "completed");
    expect(
      await getIds("sort=rating_desc&status=completed&perPage=100"),
    ).toEqual(expectedOrder(completed, "desc"));
    expect(
      await getIds("sort=rating_asc&status=completed&perPage=100"),
    ).toEqual(expectedOrder(completed, "asc"));
    expect(await getIds("sort=rating_desc&status=planned")).toEqual(
      await getIds("status=planned"),
    );
  });

  it("returns every item exactly once across pages, for any perPage", async () => {
    for (const sort of ["rating_desc", "rating_asc"]) {
      const full = await getIds(`sort=${sort}&perPage=100`);
      for (const perPage of [1, 2, 3, 5, 7, 100]) {
        const collected: number[] = [];
        const first = await getPage(`sort=${sort}&perPage=${perPage}`);
        for (let page = 1; page <= first.totalPages; page += 1) {
          collected.push(
            ...(await getIds(`sort=${sort}&perPage=${perPage}&page=${page}`)),
          );
        }
        expect(collected).toEqual(full);
        expect(new Set(collected).size).toBe(own.length);
      }
    }
  });

  it("keeps the totals of the unsorted list", async () => {
    for (const filter of ["", "&status=completed", "&status=planned"]) {
      for (const perPage of [1, 5, 20]) {
        const base = await getPage(`perPage=${perPage}${filter}`);
        for (const sort of ["rating_desc", "rating_asc"]) {
          const sorted = await getPage(
            `sort=${sort}&perPage=${perPage}${filter}`,
          );
          expect(sorted.totalItems).toBe(base.totalItems);
          expect(sorted.totalPages).toBe(base.totalPages);
          expect(sorted.perPage).toBe(perPage);
        }
      }
    }
  });

  it("returns an empty page past the last one, with the real totals", async () => {
    const page = await getPage("sort=rating_desc&perPage=5&page=99");
    expect(page).toEqual({
      items: [],
      page: 99,
      perPage: 5,
      totalItems: own.length,
      totalPages: Math.ceil(own.length / 5),
    });
  });

  it("never lists another user's items", async () => {
    for (const sort of ["rating_desc", "rating_asc"]) {
      const ids = await getIds(`sort=${sort}&perPage=100`);
      expect(ids.filter((id) => otherIds.includes(id))).toEqual([]);
    }
  });

  it.each([
    "sort=rating",
    "sort=desc",
    "sort=RATING_DESC",
    "sort=",
    "sort=rating_asc&sort=rating_desc",
  ])("rejects %s with a 400 on sort", async (query) => {
    const res = await owner.get(`/media?${query}`).expect(400);
    const body = res.body as ValidationBody;
    expect(typeof body.message).toBe("string");
    expect(Object.keys(body.errors)).toEqual(["sort"]);
  });

  it("reports errors on both sort and status when both are invalid", async () => {
    const res = await owner
      .get("/media?sort=rating&status=unknown")
      .expect(400);
    expect(Object.keys((res.body as ValidationBody).errors).sort()).toEqual([
      "sort",
      "status",
    ]);
  });

  it("with a valid sort and an invalid status, reports only status", async () => {
    const res = await owner
      .get("/media?sort=rating_desc&status=unknown")
      .expect(400);
    expect(Object.keys((res.body as ValidationBody).errors)).toEqual([
      "status",
    ]);
  });

  it("uses the usual error format for an invalid sort", async () => {
    const res = await owner.get("/media?sort=rating").expect(400);
    expect(res.body).toEqual({
      message:
        'sort: Invalid option: expected one of "rating_desc"|"rating_asc"',
      errors: {
        sort: ['Invalid option: expected one of "rating_desc"|"rating_asc"'],
      },
    });
  });

  it("requires a login", async () => {
    await request(app).get("/media?sort=rating_desc").expect(401);
  });
});

describe("GET /media order when createdAt and id disagree", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const COMPLETION_OFFSET_MS = 12 * 60 * 60 * 1000;
  const base = Date.UTC(2026, 0, 1);

  // Inserted in this order, so ids grow while createdAt mostly goes back in
  // time. Rows 5 and 6 share a rating and a createdAt, so only id splits them.
  const rows: (Seed & { day: number })[] = [
    { status: "completed", rating: 4, day: 9 },
    { status: "completed", rating: 4, day: 8 },
    { status: "planned", day: 7 },
    { status: "completed", day: 6 },
    { status: "in_progress", day: 5 },
    { status: "completed", rating: 2, day: 4 },
    { status: "completed", rating: 2, day: 4 },
    { status: "planned", day: 3 },
  ];

  let agent: Agent;
  let ids: number[] = [];

  beforeAll(async () => {
    agent = await register();
    const me = (await agent.get("/auth/me").expect(200)).body as {
      id: number;
    };
    ids = [];
    for (const [index, row] of rows.entries()) {
      const createdAt = new Date(base + row.day * DAY_MS);
      const completed = row.status === "completed";
      // Direct write: keep status, rating and completedAt consistent with
      // applyCompletionRule by hand.
      const item = await prisma.mediaItem.create({
        data: {
          title: `Dated ${index}`,
          type: "movie",
          status: row.status,
          rating: completed ? (row.rating ?? null) : null,
          completedAt: completed
            ? new Date(createdAt.getTime() + COMPLETION_OFFSET_MS)
            : null,
          userId: me.id,
          createdAt,
          updatedAt: createdAt,
        },
        select: { id: true },
      });
      ids.push(item.id);
    }
  });

  async function order(query: string): Promise<number[]> {
    const res = await agent.get(`/media?perPage=100${query}`).expect(200);
    return (res.body as Page).items.map((item) => item.id);
  }

  function byRow(indexes: number[]): number[] {
    return indexes.map((index) => ids[index] ?? -1);
  }

  it("without sort, orders by createdAt, then id, newest first", async () => {
    expect(await order("")).toEqual(byRow([0, 1, 2, 3, 4, 6, 5, 7]));
  });

  it("rating_desc: ties and unrated items by createdAt, then id", async () => {
    expect(await order("&sort=rating_desc")).toEqual(
      byRow([0, 1, 6, 5, 2, 3, 4, 7]),
    );
  });

  it("rating_asc: ties and unrated items by createdAt, then id", async () => {
    expect(await order("&sort=rating_asc")).toEqual(
      byRow([6, 5, 0, 1, 2, 3, 4, 7]),
    );
  });
});

describe("GET /media?type", () => {
  type Typed = Seed & { type: "book" | "movie" | "series" | "game" };
  type TypedItem = Item & { type: string };

  // Created in this order, so a later item is newer.
  const typedSeed: Typed[] = [
    { type: "book", status: "completed", rating: 2 },
    { type: "movie", status: "completed", rating: 4 },
    { type: "book", status: "planned" },
    { type: "series", status: "in_progress" },
    { type: "book", status: "completed", rating: 5 },
    { type: "movie", status: "planned" },
    { type: "book", status: "completed" },
  ];

  let agent: Agent;
  let mine: TypedItem[] = [];
  let theirBookIds: number[] = [];

  async function createTyped(a: Agent, seed: Typed[]): Promise<TypedItem[]> {
    const items: TypedItem[] = [];
    for (const [index, entry] of seed.entries()) {
      const res = await a
        .post("/media")
        .send({ title: `Typed ${index}`, ...entry })
        .expect(201);
      items.push(res.body as TypedItem);
    }
    return items;
  }

  async function page(query: string): Promise<Page> {
    const res = await agent.get(`/media?${query}`).expect(200);
    return res.body as Page;
  }

  async function ids(query: string): Promise<number[]> {
    return (await page(query)).items.map((item) => item.id);
  }

  function idsOf(items: Item[]): number[] {
    return newestFirst(items).map((item) => item.id);
  }

  const books = (): TypedItem[] => mine.filter((item) => item.type === "book");

  beforeAll(async () => {
    agent = await register();
    mine = await createTyped(agent, typedSeed);
    const other = await register();
    theirBookIds = (
      await createTyped(other, [
        { type: "book", status: "completed", rating: 5 },
        { type: "book", status: "planned" },
      ])
    ).map((item) => item.id);
  });

  it("returns only the user's items of that type, newest first", async () => {
    for (const type of ["book", "movie", "series"]) {
      expect(await ids(`type=${type}&perPage=100`)).toEqual(
        idsOf(mine.filter((item) => item.type === type)),
      );
    }
  });

  it("without type, returns every item newest first as before", async () => {
    expect(await ids("perPage=100")).toEqual(idsOf(mine));
  });

  it("with status, returns only items matching both", async () => {
    expect(await ids("type=book&status=completed&perPage=100")).toEqual(
      idsOf(books().filter((item) => item.status === "completed")),
    );
    expect(await ids("type=movie&status=in_progress")).toEqual([]);
  });

  it("with sort, sorts the filtered list", async () => {
    expect(await ids("type=book&sort=rating_desc&perPage=100")).toEqual(
      expectedOrder(books(), "desc"),
    );
    expect(await ids("type=book&sort=rating_asc&perPage=100")).toEqual(
      expectedOrder(books(), "asc"),
    );
  });

  it("with status and sort, sorts only items matching both", async () => {
    const result = await page("type=book&status=completed&sort=rating_desc");
    expect(result.items.map((item) => item.id)).toEqual(
      expectedOrder(
        books().filter((item) => item.status === "completed"),
        "desc",
      ),
    );
    expect(result.items.map((item) => item.rating)).toEqual([5, 2, null]);
    expect(result.totalItems).toBe(3);
  });

  it("returns every matching item exactly once across pages", async () => {
    for (const query of ["type=book", "type=book&sort=rating_desc"]) {
      const full = await ids(`${query}&perPage=100`);
      for (const perPage of [1, 2, 3]) {
        const collected: number[] = [];
        const first = await page(`${query}&perPage=${perPage}`);
        for (let p = 1; p <= first.totalPages; p += 1) {
          collected.push(
            ...(await ids(`${query}&perPage=${perPage}&page=${p}`)),
          );
        }
        expect(collected).toEqual(full);
        expect(new Set(collected).size).toBe(books().length);
      }
    }
  });

  it("counts only matching items in the totals", async () => {
    const result = await page("type=book&perPage=3");
    expect(result.totalItems).toBe(books().length);
    expect(result.totalPages).toBe(Math.ceil(books().length / 3));
    const completed = await page("type=book&status=completed&perPage=1");
    expect(completed.totalItems).toBe(3);
    expect(completed.totalPages).toBe(3);
  });

  it("keeps the response shape", async () => {
    const filtered = await page("type=book");
    const unfiltered = await page("");
    expect(Object.keys(filtered).sort()).toEqual(
      Object.keys(unfiltered).sort(),
    );
    expect(Object.keys(filtered.items[0] ?? {}).sort()).toEqual(
      Object.keys(unfiltered.items[0] ?? {}).sort(),
    );
  });

  it("returns an empty list for a type the user has none of", async () => {
    expect(await page("type=game")).toEqual({
      items: [],
      page: 1,
      perPage: 20,
      totalItems: 0,
      totalPages: 0,
    });
  });

  it("returns an empty page past the last one, with the real totals", async () => {
    expect(await page("type=book&perPage=2&page=9")).toEqual({
      items: [],
      page: 9,
      perPage: 2,
      totalItems: books().length,
      totalPages: Math.ceil(books().length / 2),
    });
  });

  it("never lists or counts another user's items", async () => {
    const result = await page("type=book&perPage=100");
    expect(
      result.items.filter((item) => theirBookIds.includes(item.id)),
    ).toEqual([]);
    expect(result.totalItems).toBe(books().length);
  });

  it.each([
    "type=music",
    "type=",
    "type=Book",
    "type=BOOK",
    "type=book&type=movie",
  ])("rejects %s with a 400 on type", async (query) => {
    const res = await agent.get(`/media?${query}`).expect(400);
    expect(Object.keys((res.body as ValidationBody).errors)).toEqual(["type"]);
  });

  it("uses the usual error format for an invalid type", async () => {
    const res = await agent.get("/media?type=music").expect(400);
    expect(res.body).toEqual({
      message:
        'type: Invalid option: expected one of "book"|"movie"|"series"|"game"',
      errors: {
        type: [
          'Invalid option: expected one of "book"|"movie"|"series"|"game"',
        ],
      },
    });
  });

  it("reports an error on each invalid parameter", async () => {
    const res = await agent
      .get("/media?type=music&status=unknown&sort=rating")
      .expect(400);
    expect(Object.keys((res.body as ValidationBody).errors).sort()).toEqual([
      "sort",
      "status",
      "type",
    ]);
  });

  it("requires a login", async () => {
    await request(app).get("/media?type=book").expect(401);
  });
});
