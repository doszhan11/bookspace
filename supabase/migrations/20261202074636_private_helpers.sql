-- =============================================================================
-- BookSpace: move RLS helper functions out of the API-exposed schema
-- Supabase security advisors 0028 / 0029 flag SECURITY DEFINER functions that
-- are callable through /rest/v1/rpc. The helpers below only exist for policies
-- and triggers, so they move to a `private` schema that PostgREST never exposes.
-- Policies keep working because they reference functions by OID; the bodies
-- that call other helpers are re-created to point at private.*.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

alter function public.are_friends(uuid, uuid)            set schema private;
alter function public.is_blocked(uuid, uuid)             set schema private;
alter function public.can_view(uuid, text)               set schema private;
alter function public.can_view_activity(uuid)            set schema private;
alter function public.club_role(uuid, uuid)              set schema private;
alter function public.is_club_member(uuid, uuid)         set schema private;
alter function public.is_club_owner_or_mod(uuid, uuid)   set schema private;
alter function public.is_club_visible(uuid)              set schema private;
alter function public.is_conversation_member(uuid, uuid) set schema private;

create or replace function private.can_view(owner uuid, visibility text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when owner = (select auth.uid()) then true
    when private.is_blocked(owner, (select auth.uid())) then false
    when visibility = 'public' then true
    when visibility = 'friends' then private.are_friends(owner, (select auth.uid()))
    else false
  end;
$$;

create or replace function private.can_view_activity(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_view(owner, (select p.activity_visibility from public.profiles p where p.id = owner));
$$;

create or replace function private.is_club_member(club uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.club_role(club, uid) is not null;
$$;

create or replace function private.is_club_owner_or_mod(club uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.club_role(club, uid) in ('owner', 'mod');
$$;

create or replace function private.is_club_visible(club uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.book_clubs c
    where c.id = club
      and (c.visibility = 'public' or private.is_club_member(c.id, (select auth.uid())))
  );
$$;

create or replace function public.get_or_create_direct_conversation(other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me   uuid := (select auth.uid());
  conv uuid;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  if other_user = me then
    raise exception 'You cannot message yourself';
  end if;
  if not private.are_friends(me, other_user) then
    raise exception 'You can only message your friends';
  end if;

  select m1.conversation_id into conv
  from public.conversation_members m1
  join public.conversation_members m2 on m2.conversation_id = m1.conversation_id
  join public.conversations c on c.id = m1.conversation_id
  where m1.user_id = me and m2.user_id = other_user and c.type = 'direct'
  limit 1;

  if conv is not null then
    return conv;
  end if;

  insert into public.conversations (type) values ('direct') returning id into conv;
  insert into public.conversation_members (conversation_id, user_id)
  values (conv, me), (conv, other_user);
  return conv;
end;
$$;

-- Helpers are evaluated inside policies (as the signed-in user), never via RPC.
revoke execute on all functions in schema private from public, anon;
grant  execute on all functions in schema private to authenticated, service_role;

-- Trigger functions are never called through the API.
revoke execute on function public.set_updated_at()              from public, anon, authenticated;
revoke execute on function public.adjust_counter()              from public, anon, authenticated;
revoke execute on function public.handle_new_user()             from public, anon, authenticated;
revoke execute on function public.validate_friendship_update()  from public, anon, authenticated;
revoke execute on function public.touch_conversation()          from public, anon, authenticated;
revoke execute on function public.protect_message_update()      from public, anon, authenticated;
revoke execute on function public.handle_new_club()             from public, anon, authenticated;
revoke execute on function public.protect_club_owner()          from public, anon, authenticated;

-- The one RPC the client calls (US-10): signed-in users only.
revoke execute on function public.get_or_create_direct_conversation(uuid) from public, anon;
grant  execute on function public.get_or_create_direct_conversation(uuid) to authenticated;
