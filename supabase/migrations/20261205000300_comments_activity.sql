-- Stage 4: comments and card history.
--  * card_comments: written by owners and editors, read by every board member;
--  * cards.comment_count: kept by a trigger, so the board shows counts without extra queries;
--  * card_activity: written only by triggers (clients can read, never write), so history cannot be faked.

-- ---------- Comments ----------

create table public.card_comments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  -- Filled from the card by a trigger; kept for RLS and realtime filters.
  board_id uuid not null references public.boards (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);

create index card_comments_card_idx on public.card_comments (card_id, created_at);

create function public.prepare_comment()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.board_id := (select c.board_id from public.cards c where c.id = new.card_id);
    new.author_id := auth.uid();
    new.edited_at := null;
  elsif new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger card_comments_prepare
  before insert or update on public.card_comments
  for each row execute function public.prepare_comment();

alter table public.card_comments enable row level security;

create policy "comments: members read" on public.card_comments for select
  using (public.can_read_board(board_id));
create policy "comments: editors write" on public.card_comments for insert
  with check (public.can_edit_board(board_id) and author_id = auth.uid());
create policy "comments: author edits" on public.card_comments for update
  using (author_id = auth.uid() and public.can_edit_board(board_id));
create policy "comments: author or owner deletes" on public.card_comments for delete
  using (author_id = auth.uid() or public.board_role_of(board_id) = 'owner');

-- ---------- Comment counter on the card ----------

alter table public.cards add column comment_count integer not null default 0;

-- Clients cannot set the counter themselves; only the trigger below (nested, depth > 1) can.
create function public.guard_comment_count()
returns trigger
language plpgsql
as $$
begin
  if pg_trigger_depth() = 1 then
    new.comment_count := case when tg_op = 'INSERT' then 0 else old.comment_count end;
  end if;
  return new;
end;
$$;

create trigger cards_guard_comment_count
  before insert or update on public.cards
  for each row execute function public.guard_comment_count();

create function public.count_comments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cards
  set comment_count = greatest(comment_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.card_id, old.card_id);
  return null;
end;
$$;

create trigger card_comments_count
  after insert or delete on public.card_comments
  for each row execute function public.count_comments();

-- ---------- History ----------

create table public.card_activity (
  id bigint generated always as identity primary key,
  card_id uuid not null references public.cards (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in (
    'created', 'moved', 'renamed', 'due_changed', 'described',
    'label_added', 'label_removed',
    'checklist_added', 'checklist_done', 'checklist_undone', 'checklist_removed'
  )),
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index card_activity_card_idx on public.card_activity (card_id, created_at);

alter table public.card_activity enable row level security;

create policy "activity: members read" on public.card_activity for select
  using (public.can_read_board(board_id));

create function public.log_activity(p_card_id uuid, p_kind text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_board uuid;
begin
  -- The card may already be gone (cascade delete): nothing to log then.
  select board_id into v_board from public.cards where id = p_card_id;
  if v_board is null then
    return;
  end if;
  insert into public.card_activity (card_id, board_id, actor_id, kind, data)
  values (p_card_id, v_board, auth.uid(), p_kind, p_data);
end;
$$;

revoke execute on function public.log_activity(uuid, text, jsonb) from public, anon, authenticated;

-- Column titles are stored as they were, so history survives renames and deletions.
create function public.cards_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from text;
  v_to text;
begin
  if tg_op = 'INSERT' then
    select title into v_to from public.columns where id = new.column_id;
    perform public.log_activity(new.id, 'created', jsonb_build_object('column', v_to));
    return null;
  end if;

  if new.column_id is distinct from old.column_id then
    select title into v_from from public.columns where id = old.column_id;
    select title into v_to from public.columns where id = new.column_id;
    perform public.log_activity(new.id, 'moved', jsonb_build_object('from', v_from, 'to', v_to));
  end if;
  if new.title is distinct from old.title then
    perform public.log_activity(new.id, 'renamed', jsonb_build_object('from', old.title, 'to', new.title));
  end if;
  if new.due_date is distinct from old.due_date then
    perform public.log_activity(new.id, 'due_changed', jsonb_build_object('from', old.due_date, 'to', new.due_date));
  end if;
  if new.description is distinct from old.description then
    perform public.log_activity(new.id, 'described', '{}');
  end if;
  return null;
end;
$$;

create trigger cards_log_activity
  after insert or update on public.cards
  for each row execute function public.cards_activity();

create function public.card_labels_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label public.labels;
  v_row public.card_labels := coalesce(new, old);
begin
  select * into v_label from public.labels where id = v_row.label_id;
  if not found then
    return null; -- the label itself is being deleted
  end if;
  perform public.log_activity(
    v_row.card_id,
    case when tg_op = 'INSERT' then 'label_added' else 'label_removed' end,
    jsonb_build_object('label', v_label.name, 'color', v_label.color)
  );
  return null;
end;
$$;

create trigger card_labels_log_activity
  after insert or delete on public.card_labels
  for each row execute function public.card_labels_activity();

create function public.checklist_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.card_id, 'checklist_added', jsonb_build_object('text', new.text));
  elsif tg_op = 'DELETE' then
    perform public.log_activity(old.card_id, 'checklist_removed', jsonb_build_object('text', old.text));
  elsif new.done is distinct from old.done then
    perform public.log_activity(
      new.card_id,
      case when new.done then 'checklist_done' else 'checklist_undone' end,
      jsonb_build_object('text', new.text)
    );
  end if;
  return null;
end;
$$;

create trigger checklist_log_activity
  after insert or update or delete on public.checklist_items
  for each row execute function public.checklist_activity();

-- ---------- Privileges and realtime ----------

grant select, insert, delete on public.card_comments to authenticated;
grant update (body) on public.card_comments to authenticated;
grant select on public.card_activity to authenticated;

alter publication supabase_realtime add table public.card_comments, public.card_activity;
