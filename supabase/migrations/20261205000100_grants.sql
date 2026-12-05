-- Table privileges for signed-in users.
-- New Supabase projects do not grant table access to API roles by default.
-- GRANT opens the table to the role; RLS policies (see init migration) still
-- decide which rows each user can see or change. Guests (anon) get nothing.

grant usage on schema public to authenticated;

grant select, update on public.profiles to authenticated;

grant select, insert, update, delete on
  public.boards,
  public.board_members,
  public.labels,
  public.columns,
  public.cards,
  public.card_labels,
  public.checklist_items
to authenticated;

grant execute on function
  public.board_role_of(uuid),
  public.can_read_board(uuid),
  public.can_edit_board(uuid)
to authenticated;
