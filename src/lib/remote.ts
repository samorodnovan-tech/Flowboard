"use client";

/**
 * Работа с Supabase: загрузка досок и маппинг строк БД (snake_case) в модель приложения.
 * Права проверяет база (RLS), здесь — только запросы.
 */
import type { PostgrestError } from "@supabase/supabase-js";
import { getSupabase } from "./supabase/client";
import type { Board, BoardRole, BoardsState, Card, Column, Label, LabelColor } from "./types";

interface ColumnRow {
  id: string;
  board_id: string;
  title: string;
  wip_limit: number | null;
  position: number;
}

interface CardRow {
  id: string;
  board_id: string;
  column_id: string;
  title: string;
  description: string;
  due_date: string | null;
  position: number;
  comment_count?: number;
  created_at: string;
  updated_at: string;
  card_labels?: { label_id: string }[];
  checklist_items?: { id: string; text: string; done: boolean; position: number }[];
}

interface BoardRow {
  id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
  board_members?: { role: BoardRole; user_id: string }[];
  labels?: { id: string; name: string; color: LabelColor }[];
  columns?: ColumnRow[];
  cards?: CardRow[];
}

export class RemoteError extends Error {
  constructor(public cause: PostgrestError | Error) {
    super(cause.message);
  }
}

function check<T>(result: { data: T; error: PostgrestError | null }): T {
  if (result.error) throw new RemoteError(result.error);
  return result.data;
}

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

function toState(rows: BoardRow[], userId: string | null): BoardsState {
  const state: BoardsState = { boardOrder: [], boards: {}, columns: {}, cards: {} };

  for (const row of rows) {
    const columns = (row.columns ?? []).slice().sort(byPosition);
    const cards = (row.cards ?? []).slice().sort(byPosition);
    const role = row.board_members?.find((m) => m.user_id === userId)?.role ?? "viewer";

    const board: Board = {
      id: row.id,
      source: "remote",
      role,
      title: row.title,
      description: row.description,
      columnIds: columns.map((c) => c.id),
      labels: (row.labels ?? []).map((l): Label => ({ id: l.id, name: l.name, color: l.color })),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    state.boards[board.id] = board;
    state.boardOrder.push(board.id);

    for (const c of columns) {
      state.columns[c.id] = {
        id: c.id,
        boardId: c.board_id,
        title: c.title,
        wipLimit: c.wip_limit,
        position: c.position,
        cardIds: [],
      } satisfies Column;
    }

    for (const c of cards) {
      const column = state.columns[c.column_id];
      if (!column) continue;
      column.cardIds.push(c.id);
      state.cards[c.id] = {
        id: c.id,
        columnId: c.column_id,
        title: c.title,
        description: c.description,
        labelIds: (c.card_labels ?? []).map((l) => l.label_id),
        dueDate: c.due_date,
        checklist: (c.checklist_items ?? []).slice().sort(byPosition),
        position: c.position,
        commentCount: c.comment_count ?? 0,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      } satisfies Card;
    }
  }
  return state;
}

async function currentUserId() {
  const { data } = await getSupabase().auth.getUser();
  return data.user?.id ?? null;
}

/** Все доски пользователя: колонки и id карточек — для списка с мини-диаграммой. */
export async function fetchBoards(): Promise<BoardsState> {
  // Пользователь и доски запрашиваются параллельно — на один сетевой круг меньше.
  const [userId, result] = await Promise.all([
    currentUserId(),
    getSupabase()
      .from("boards")
      .select(
        "id, title, description, created_at, updated_at, board_members(role, user_id), columns(id, board_id, title, wip_limit, position), cards(id, board_id, column_id, title, description, due_date, position, comment_count, created_at, updated_at)",
      )
      .order("updated_at", { ascending: false }),
  ]);
  return toState(check(result) as BoardRow[], userId);
}

/** Одна доска целиком. null — нет доступа или не существует (RLS не отличает одно от другого). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchBoard(boardId: string): Promise<BoardsState | null> {
  // Кривая ссылка — это «не найдено», а не ошибка базы (Postgres ответил бы 22P02).
  if (!UUID.test(boardId)) return null;
  const [userId, result] = await Promise.all([
    currentUserId(),
    getSupabase()
      .from("boards")
      .select(
        "id, title, description, created_at, updated_at, board_members(role, user_id), labels(id, name, color), columns(id, board_id, title, wip_limit, position), cards(id, board_id, column_id, title, description, due_date, position, comment_count, created_at, updated_at, card_labels(label_id), checklist_items(id, text, done, position))",
      )
      .eq("id", boardId)
      .maybeSingle(),
  ]);
  const row = check(result);
  return row ? toState([row as BoardRow], userId) : null;
}

// ───────────── Мутации ─────────────
// Каждая возвращает промис, который бросает RemoteError при ошибке.

const db = () => getSupabase();

export const remote = {
  async createBoard(board: Board, columns: Column[]) {
    check(await db().from("boards").insert({ id: board.id, title: board.title, description: board.description }));
    check(
      await db()
        .from("columns")
        .insert(
          columns.map((c) => ({
            id: c.id,
            board_id: board.id,
            title: c.title,
            wip_limit: c.wipLimit,
            position: c.position,
          })),
        ),
    );
    check(
      await db()
        .from("labels")
        .insert(board.labels.map((l) => ({ id: l.id, board_id: board.id, name: l.name, color: l.color }))),
    );
  },
  async updateBoard(id: string, patch: { title?: string; description?: string }) {
    check(await db().from("boards").update(patch).eq("id", id));
  },
  async deleteBoard(id: string) {
    check(await db().from("boards").delete().eq("id", id));
  },

  async insertColumn(c: Column) {
    check(
      await db()
        .from("columns")
        .insert({ id: c.id, board_id: c.boardId, title: c.title, wip_limit: c.wipLimit, position: c.position }),
    );
  },
  async updateColumn(id: string, patch: { title?: string; wip_limit?: number | null; position?: number }) {
    check(await db().from("columns").update(patch).eq("id", id));
  },
  async deleteColumn(id: string) {
    check(await db().from("columns").delete().eq("id", id));
  },

  async insertCard(boardId: string, c: Card) {
    check(
      await db()
        .from("cards")
        .insert({ id: c.id, board_id: boardId, column_id: c.columnId, title: c.title, position: c.position }),
    );
  },
  async updateCard(
    id: string,
    patch: { title?: string; description?: string; due_date?: string | null; column_id?: string; position?: number },
  ) {
    check(await db().from("cards").update(patch).eq("id", id));
  },
  async deleteCard(id: string) {
    check(await db().from("cards").delete().eq("id", id));
  },

  async setCardLabel(cardId: string, labelId: string, on: boolean) {
    if (on) check(await db().from("card_labels").insert({ card_id: cardId, label_id: labelId }));
    else check(await db().from("card_labels").delete().eq("card_id", cardId).eq("label_id", labelId));
  },

  async insertChecklistItem(cardId: string, item: { id: string; text: string; done: boolean; position: number }) {
    check(
      await db()
        .from("checklist_items")
        .insert({ ...item, card_id: cardId }),
    );
  },
  async updateChecklistItem(id: string, patch: { done?: boolean; text?: string }) {
    check(await db().from("checklist_items").update(patch).eq("id", id));
  },
  async deleteChecklistItem(id: string) {
    check(await db().from("checklist_items").delete().eq("id", id));
  },
};

// ───────────── Участники и приглашения ─────────────

export interface Member {
  userId: string;
  role: BoardRole;
  name: string;
  avatarUrl: string | null;
}

export interface Invite {
  id: string;
  token: string;
  role: Exclude<BoardRole, "owner">;
  expiresAt: string;
}

export interface InvitePreview {
  boardId: string;
  boardTitle: string;
  role: BoardRole;
  inviterName: string;
  alreadyMember: boolean;
}

const ROLE_ORDER: Record<BoardRole, number> = { owner: 0, editor: 1, viewer: 2 };

export async function fetchMembers(boardId: string): Promise<Member[]> {
  const rows = check(
    await db()
      .from("board_members")
      .select("user_id, role, profiles(display_name, avatar_url)")
      .eq("board_id", boardId),
  ) as unknown as {
    user_id: string;
    role: BoardRole;
    profiles: { display_name: string; avatar_url: string | null } | null;
  }[];
  return rows
    .map((r) => ({
      userId: r.user_id,
      role: r.role,
      name: r.profiles?.display_name || "Участник",
      avatarUrl: r.profiles?.avatar_url ?? null,
    }))
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name, "ru"));
}

export async function fetchInvites(boardId: string): Promise<Invite[]> {
  const rows = check(
    await db()
      .from("board_invites")
      .select("id, token, role, expires_at")
      .eq("board_id", boardId)
      .eq("revoked", false)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ) as { id: string; token: string; role: Invite["role"]; expires_at: string }[];
  return rows.map((r) => ({ id: r.id, token: r.token, role: r.role, expiresAt: r.expires_at }));
}

export async function createInvite(boardId: string, role: Invite["role"]): Promise<Invite> {
  const row = check(
    await db().from("board_invites").insert({ board_id: boardId, role }).select("id, token, role, expires_at").single(),
  ) as { id: string; token: string; role: Invite["role"]; expires_at: string };
  return { id: row.id, token: row.token, role: row.role, expiresAt: row.expires_at };
}

export async function revokeInvite(inviteId: string) {
  check(await db().from("board_invites").update({ revoked: true }).eq("id", inviteId));
}

export async function setMemberRole(boardId: string, userId: string, role: Exclude<BoardRole, "owner">) {
  check(await db().from("board_members").update({ role }).eq("board_id", boardId).eq("user_id", userId));
}

export async function removeMember(boardId: string, userId: string) {
  check(await db().from("board_members").delete().eq("board_id", boardId).eq("user_id", userId));
}

export async function getInvite(token: string): Promise<InvitePreview | null> {
  const rows = check(await db().rpc("get_invite", { p_token: token })) as {
    board_id: string;
    board_title: string;
    role: BoardRole;
    inviter_name: string;
    already_member: boolean;
  }[];
  const r = rows[0];
  return r
    ? {
        boardId: r.board_id,
        boardTitle: r.board_title,
        role: r.role,
        inviterName: r.inviter_name,
        alreadyMember: r.already_member,
      }
    : null;
}

export async function acceptInvite(token: string): Promise<string> {
  return check(await db().rpc("accept_invite", { p_token: token })) as string;
}

export async function currentUser() {
  const { data } = await db().auth.getUser();
  const user = data.user;
  if (!user) return null;
  return {
    id: user.id,
    name: ((user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0]) ?? "Вы",
  };
}

// ───────────── Комментарии и история ─────────────

export interface CardComment {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
}

export type ActivityKind =
  | "created"
  | "moved"
  | "renamed"
  | "due_changed"
  | "described"
  | "label_added"
  | "label_removed"
  | "checklist_added"
  | "checklist_done"
  | "checklist_undone"
  | "checklist_removed";

export interface CardActivity {
  id: number;
  actorId: string | null;
  actorName: string;
  kind: ActivityKind;
  data: Record<string, string | null>;
  createdAt: string;
}

export interface CardFeed {
  comments: CardComment[];
  activity: CardActivity[];
}

type ProfileRef = { display_name: string } | null;

export async function fetchCardFeed(cardId: string): Promise<CardFeed> {
  const [comments, activity] = await Promise.all([
    db()
      .from("card_comments")
      .select("id, author_id, body, created_at, edited_at, profiles(display_name)")
      .eq("card_id", cardId)
      .order("created_at", { ascending: false }),
    db()
      .from("card_activity")
      .select("id, actor_id, kind, data, created_at, profiles(display_name)")
      .eq("card_id", cardId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const commentRows = check(comments) as unknown as {
    id: string;
    author_id: string;
    body: string;
    created_at: string;
    edited_at: string | null;
    profiles: ProfileRef;
  }[];
  const activityRows = check(activity) as unknown as {
    id: number;
    actor_id: string | null;
    kind: ActivityKind;
    data: Record<string, string | null>;
    created_at: string;
    profiles: ProfileRef;
  }[];
  return {
    comments: commentRows.map((r) => ({
      id: r.id,
      authorId: r.author_id,
      authorName: r.profiles?.display_name || "Участник",
      body: r.body,
      createdAt: r.created_at,
      editedAt: r.edited_at,
    })),
    activity: activityRows.map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorName: r.profiles?.display_name || "Участник",
      kind: r.kind,
      data: r.data ?? {},
      createdAt: r.created_at,
    })),
  };
}

/** board_id и автора заполняет база (триггер), клиент передаёт только карточку и текст. */
export async function addComment(cardId: string, body: string) {
  check(await db().from("card_comments").insert({ card_id: cardId, body: body.trim() }));
}

export async function editComment(id: string, body: string) {
  check(await db().from("card_comments").update({ body: body.trim() }).eq("id", id));
}

export async function deleteComment(id: string) {
  check(await db().from("card_comments").delete().eq("id", id));
}
