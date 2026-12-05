-- Flowboard: начальная схема.
-- Доступ к данным решает база (Row Level Security), а не клиент:
-- пользователь видит только доски, в которых он участник.

create extension if not exists "pgcrypto";

-- ───────────── Типы ─────────────

create type public.board_role as enum ('owner', 'editor', 'viewer');
create type public.label_color as enum ('cobalt', 'signal', 'alarm', 'ok', 'violet', 'slate');

-- ───────────── Профили ─────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now()
);

-- Профиль создаётся автоматически при регистрации.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── Доски и участники ─────────────

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.board_role not null default 'editor',
  joined_at timestamptz not null default now(),
  primary key (board_id, user_id)
);

create index board_members_user_idx on public.board_members (user_id);

-- Владелец автоматически становится участником своей доски.
create function public.add_owner_as_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.board_members (board_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger on_board_created
  after insert on public.boards
  for each row execute function public.add_owner_as_member();

-- ───────────── Содержимое доски ─────────────
-- position — дробный порядок (float8): вставка между соседями = их среднее,
-- поэтому перемещение карточки меняет одну строку, а не всю колонку.

create table public.labels (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color public.label_color not null
);

create table public.columns (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  wip_limit smallint check (wip_limit is null or wip_limit between 1 and 99),
  position float8 not null
);

create index columns_board_idx on public.columns (board_id, position);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  column_id uuid not null references public.columns (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  due_date date,
  position float8 not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cards_column_idx on public.cards (column_id, position);
create index cards_board_idx on public.cards (board_id);

create table public.card_labels (
  card_id uuid not null references public.cards (id) on delete cascade,
  label_id uuid not null references public.labels (id) on delete cascade,
  primary key (card_id, label_id)
);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  done boolean not null default false,
  position float8 not null
);

create index checklist_card_idx on public.checklist_items (card_id, position);

-- updated_at обновляется сам.
create function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger boards_touch before update on public.boards
  for each row execute function public.touch_updated_at();
create trigger cards_touch before update on public.cards
  for each row execute function public.touch_updated_at();

-- ───────────── Проверки доступа ─────────────
-- security definer, чтобы политики не вызывали RLS рекурсивно на board_members.

create function public.board_role_of(p_board_id uuid)
returns public.board_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.board_members
  where board_id = p_board_id and user_id = auth.uid();
$$;

create function public.can_read_board(p_board_id uuid)
returns boolean
language sql
stable
as $$ select public.board_role_of(p_board_id) is not null $$;

create function public.can_edit_board(p_board_id uuid)
returns boolean
language sql
stable
as $$ select public.board_role_of(p_board_id) in ('owner', 'editor') $$;

-- ───────────── Row Level Security ─────────────

alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.labels enable row level security;
alter table public.columns enable row level security;
alter table public.cards enable row level security;
alter table public.card_labels enable row level security;
alter table public.checklist_items enable row level security;

-- Профили: свой — читать и менять; чужие — только тех, с кем есть общая доска.
create policy "profiles: read self and teammates" on public.profiles for select using (
  id = auth.uid()
  or exists (
    select 1 from public.board_members mine
    join public.board_members theirs on theirs.board_id = mine.board_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  )
);
create policy "profiles: update self" on public.profiles for update using (id = auth.uid());

-- Доски
-- owner_id в условии нужен для `insert ... returning`: строка в board_members
-- появляется в AFTER-триггере, и без него только что созданная доска не читается.
create policy "boards: members read" on public.boards for select
  using (owner_id = auth.uid() or public.can_read_board(id));
create policy "boards: anyone signed in creates own" on public.boards for insert
  with check (auth.uid() is not null and owner_id = auth.uid());
create policy "boards: editors update" on public.boards for update using (public.can_edit_board(id));
create policy "boards: owner deletes" on public.boards for delete using (public.board_role_of(id) = 'owner');

-- Участники: видят все участники доски, управляет только владелец.
create policy "members: members read" on public.board_members for select using (public.can_read_board(board_id));
create policy "members: owner adds" on public.board_members for insert
  with check (public.board_role_of(board_id) = 'owner');
create policy "members: owner changes roles" on public.board_members for update
  using (public.board_role_of(board_id) = 'owner');
create policy "members: owner removes or self leaves" on public.board_members for delete
  using (public.board_role_of(board_id) = 'owner' or user_id = auth.uid());

-- Метки, колонки, карточки: читать — участникам, менять — редакторам.
create policy "labels: read" on public.labels for select using (public.can_read_board(board_id));
create policy "labels: write" on public.labels for all
  using (public.can_edit_board(board_id)) with check (public.can_edit_board(board_id));

create policy "columns: read" on public.columns for select using (public.can_read_board(board_id));
create policy "columns: write" on public.columns for all
  using (public.can_edit_board(board_id)) with check (public.can_edit_board(board_id));

create policy "cards: read" on public.cards for select using (public.can_read_board(board_id));
create policy "cards: write" on public.cards for all
  using (public.can_edit_board(board_id)) with check (public.can_edit_board(board_id));

-- Карточка не может «уехать» в колонку чужой доски.
create function public.check_card_column()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.columns c where c.id = new.column_id and c.board_id = new.board_id) then
    raise exception 'column % does not belong to board %', new.column_id, new.board_id;
  end if;
  return new;
end;
$$;

create trigger cards_column_guard before insert or update of column_id, board_id on public.cards
  for each row execute function public.check_card_column();

-- Связанные с карточкой записи наследуют доступ от карточки.
create policy "card_labels: read" on public.card_labels for select using (
  exists (select 1 from public.cards c where c.id = card_id and public.can_read_board(c.board_id))
);
create policy "card_labels: write" on public.card_labels for all using (
  exists (select 1 from public.cards c where c.id = card_id and public.can_edit_board(c.board_id))
) with check (
  exists (select 1 from public.cards c where c.id = card_id and public.can_edit_board(c.board_id))
);

create policy "checklist: read" on public.checklist_items for select using (
  exists (select 1 from public.cards c where c.id = card_id and public.can_read_board(c.board_id))
);
create policy "checklist: write" on public.checklist_items for all using (
  exists (select 1 from public.cards c where c.id = card_id and public.can_edit_board(c.board_id))
) with check (
  exists (select 1 from public.cards c where c.id = card_id and public.can_edit_board(c.board_id))
);

-- ───────────── Realtime ─────────────
-- Изменения этих таблиц рассылаются подписчикам (с учётом RLS).

alter publication supabase_realtime add table
  public.boards, public.columns, public.cards, public.labels,
  public.card_labels, public.checklist_items, public.board_members;
