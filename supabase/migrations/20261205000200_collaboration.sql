-- Stage 3: collaboration.
--  * invite links (board_invites) with a role, expiry and revocation;
--  * get_invite / accept_invite RPCs, so an invitee can join without reading the board first;
--  * the owner row in board_members is protected;
--  * checklist and label changes "touch" their card, so realtime subscribers on cards see them.

-- ---------- Invite links ----------

create table public.board_invites (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  -- 64 hex chars from two random UUIDs: core functions only, no extension schema needed.
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  role public.board_role not null default 'editor' check (role in ('editor', 'viewer')),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked boolean not null default false
);

create index board_invites_board_idx on public.board_invites (board_id);

alter table public.board_invites enable row level security;

-- Only the owner sees and manages the board's invite links.
create policy "invites: owner reads" on public.board_invites for select
  using (public.board_role_of(board_id) = 'owner');
create policy "invites: owner creates" on public.board_invites for insert
  with check (public.board_role_of(board_id) = 'owner' and created_by = auth.uid());
create policy "invites: owner revokes" on public.board_invites for update
  using (public.board_role_of(board_id) = 'owner');
create policy "invites: owner deletes" on public.board_invites for delete
  using (public.board_role_of(board_id) = 'owner');

-- Invite preview for the invitee (who cannot read the board yet).
create function public.get_invite(p_token text)
returns table (board_id uuid, board_title text, role public.board_role, inviter_name text, already_member boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.id,
    b.title,
    i.role,
    p.display_name,
    exists (select 1 from public.board_members m where m.board_id = b.id and m.user_id = auth.uid())
  from public.board_invites i
  join public.boards b on b.id = i.board_id
  join public.profiles p on p.id = i.created_by
  where i.token = p_token
    and not i.revoked
    and i.expires_at > now()
    and auth.uid() is not null;
$$;

-- Join a board by invite. Existing members keep their role (no accidental downgrade).
create function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.board_invites;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  select * into v_invite from public.board_invites
  where token = p_token and not revoked and expires_at > now();

  if not found then
    raise exception 'invite is invalid or expired' using errcode = 'P0002';
  end if;

  insert into public.board_members (board_id, user_id, role)
  values (v_invite.board_id, auth.uid(), v_invite.role)
  on conflict (board_id, user_id) do nothing;

  return v_invite.board_id;
end;
$$;

-- ---------- Protect the owner ----------

create function public.protect_owner_membership()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner' then
    raise exception 'the owner role cannot be changed';
  end if;
  if tg_op = 'UPDATE' and new.role = 'owner' and old.role <> 'owner' then
    raise exception 'a board has exactly one owner';
  end if;
  if tg_op = 'DELETE' and old.role = 'owner'
     and exists (select 1 from public.boards b where b.id = old.board_id) then
    raise exception 'the owner cannot leave the board; delete the board instead';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger board_members_protect_owner
  before update or delete on public.board_members
  for each row execute function public.protect_owner_membership();

-- ---------- Child changes touch the card ----------

create function public.touch_parent_card()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cards set updated_at = now()
  where id = coalesce(new.card_id, old.card_id);
  return null;
end;
$$;

create trigger checklist_touch_card
  after insert or update or delete on public.checklist_items
  for each row execute function public.touch_parent_card();

create trigger card_labels_touch_card
  after insert or delete on public.card_labels
  for each row execute function public.touch_parent_card();

-- ---------- Privileges ----------

grant select, insert, update, delete on public.board_invites to authenticated;
grant execute on function public.get_invite(text), public.accept_invite(text) to authenticated;
revoke execute on function public.get_invite(text), public.accept_invite(text) from anon, public;
