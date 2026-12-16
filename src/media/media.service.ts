import createError from "http-errors";
import { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../db/prisma.ts";
import { applyCompletionRule } from "./completion-rule.ts";
import type {
  CreateMediaInput,
  MediaSortValue,
  MediaStatusValue,
  MediaTypeValue,
  UpdateMediaInput,
} from "./media.schema.ts";

const MEDIA_NOT_FOUND = "Media item not found";

const mediaSelect = {
  id: true,
  title: true,
  type: true,
  status: true,
  rating: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MediaItemSelect;

export type MediaItem = Prisma.MediaItemGetPayload<{
  select: typeof mediaSelect;
}>;

type ListParams = {
  type?: MediaTypeValue;
  status?: MediaStatusValue;
  sort?: MediaSortValue;
  page: number;
  perPage: number;
};

type MediaPage = {
  items: MediaItem[];
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
};

const NEWEST_FIRST = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.MediaItemOrderByWithRelationInput[];

// Unrated items come last in both directions; ties are newest first.
function listOrder(
  sort: MediaSortValue | undefined,
): Prisma.MediaItemOrderByWithRelationInput[] {
  if (sort === undefined) {
    return NEWEST_FIRST;
  }
  const direction = sort === "rating_desc" ? "desc" : "asc";
  return [{ rating: { sort: direction, nulls: "last" } }, ...NEWEST_FIRST];
}

export async function list(
  userId: number,
  { type, status, sort, page, perPage }: ListParams,
): Promise<MediaPage> {
  const where = { userId, type, status };
  const [items, totalItems] = await Promise.all([
    prisma.mediaItem.findMany({
      where,
      select: mediaSelect,
      orderBy: listOrder(sort),
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.mediaItem.count({ where }),
  ]);
  return {
    items,
    page,
    perPage,
    totalItems,
    totalPages: Math.ceil(totalItems / perPage),
  };
}

export async function getById(userId: number, id: number): Promise<MediaItem> {
  const item = await prisma.mediaItem.findFirst({
    where: { id, userId },
    select: mediaSelect,
  });
  if (item === null) {
    throw createError(404, MEDIA_NOT_FOUND);
  }
  return item;
}

export async function create(
  userId: number,
  input: CreateMediaInput,
): Promise<MediaItem> {
  const now = new Date();
  const state = applyCompletionRule(null, input, now);
  return prisma.mediaItem.create({
    data: {
      title: input.title,
      type: input.type,
      ...state,
      userId,
      createdAt: now,
    },
    select: mediaSelect,
  });
}

export async function update(
  userId: number,
  id: number,
  input: UpdateMediaInput,
): Promise<MediaItem> {
  const current = await getById(userId, id);
  const state = applyCompletionRule(current, input, new Date());
  try {
    return await prisma.mediaItem.update({
      where: { id, userId },
      data: { title: input.title, type: input.type, ...state },
      select: mediaSelect,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw createError(404, MEDIA_NOT_FOUND);
    }
    throw error;
  }
}

export async function remove(userId: number, id: number): Promise<void> {
  const { count } = await prisma.mediaItem.deleteMany({
    where: { id, userId },
  });
  if (count === 0) {
    throw createError(404, MEDIA_NOT_FOUND);
  }
}
