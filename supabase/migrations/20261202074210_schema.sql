-- =============================================================================
-- BookSpace: core schema (tables, indexes, functions, triggers)
-- Mirrors the team ERD: User & Social, Books & Reading, Content, Chat & Clubs.
-- USERS from the ERD = auth.users + public.profiles.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- Generic helpers
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Generic counter maintenance: tg_argv = (target_table, counter_column, fk_column)
create or replace function public.adjust_counter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_table text := tg_argv[0];
  counter_col  text := tg_argv[1];
  fk_col       text := tg_argv[2];
  fk_value     uuid;
  delta        integer;
begin
  if tg_op = 'INSERT' then
    delta := 1;
    fk_value := (to_jsonb(new) ->> fk_col)::uuid;
  else
    delta := -1;
    fk_value := (to_jsonb(old) ->> fk_col)::uuid;
  end if;
  execute format('update public.%I set %I = greatest(%I + $1, 0) where id = $2',
                 target_table, counter_col, counter_col)
    using delta, fk_value;
  if tg_op = 'INSERT' then return new; else return old; end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- Books & Reading
-- ----------------------------------------------------------------------------
create table public.books (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 500),
  author      text,
  isbn        text unique,
  description text,
  cover_url   text,
  genre       text,
  page_count  integer check (page_count is null or page_count >= 0),
  external_id text unique,            -- id from Google Books / Open Library
  created_at  timestamptz not null default now()
);
create index books_title_idx  on public.books (lower(title));
create index books_author_idx on public.books (lower(author));

create table public.profile_themes (
  id                   uuid primary key default gen_random_uuid(),
  book_id              uuid not null references public.books(id) on delete cascade,
  background_image_url text,
  color_scheme         text,            -- hex accent colour, e.g. #7c2d12
  is_visible           boolean not null default true,
  created_at           timestamptz not null default now()
);
create index profile_themes_book_id_idx on public.profile_themes (book_id);

-- ----------------------------------------------------------------------------
-- User & Social
-- ----------------------------------------------------------------------------
create table public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  username            text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name        text check (display_name is null or char_length(display_name) <= 80),
  bio                 text check (bio is null or char_length(bio) <= 500),
  avatar_url          text,
  current_book_id     uuid references public.books(id) on delete set null,
  active_theme_id     uuid references public.profile_themes(id) on delete set null,
  activity_visibility text not null default 'public'
                      check (activity_visibility in ('public', 'friends', 'private')),
  show_current_book   boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index profiles_current_book_id_idx on public.profiles (current_book_id);
create index profiles_active_theme_id_idx on public.profiles (active_theme_id);
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Profile row is created automatically on sign-up (US-01).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base      text;
  candidate text;
  n         integer := 0;
begin
  base := lower(coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1)));
  base := regexp_replace(base, '[^a-z0-9_]', '_', 'g');
  if char_length(base) < 3 then
    base := 'reader_' || base;
  end if;
  base := left(base, 24);
  candidate := base;
  while exists (select 1 from public.profiles p where p.username = candidate) loop
    n := n + 1;
    candidate := base || n::text;
  end loop;

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    candidate,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.friendships (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending'
               check (status in ('pending', 'accepted', 'rejected', 'blocked')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint friendships_not_self check (requester_id <> addressee_id)
);
-- one row per pair, regardless of direction
create unique index friendships_pair_unique_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_requester_id_idx on public.friendships (requester_id);
create index friendships_addressee_id_idx on public.friendships (addressee_id);
create trigger friendships_set_updated_at
  before update on public.friendships
  for each row execute function public.set_updated_at();

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b)
        or (f.requester_id = b and f.addressee_id = a))
  );
$$;

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.friendships f
    where f.status = 'blocked'
      and ((f.requester_id = a and f.addressee_id = b)
        or (f.requester_id = b and f.addressee_id = a))
  );
$$;

-- Can the current user see content owned by `owner` with the given visibility?
create or replace function public.can_view(owner uuid, visibility text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when owner = (select auth.uid()) then true
    when public.is_blocked(owner, (select auth.uid())) then false
    when visibility = 'public' then true
    when visibility = 'friends' then public.are_friends(owner, (select auth.uid()))
    else false
  end;
$$;

-- Bookshelf / activity visibility is taken from profiles.activity_visibility.
create or replace function public.can_view_activity(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_view(owner, (select p.activity_visibility from public.profiles p where p.id = owner));
$$;

-- Friendship state machine guard:
--  * only the addressee may accept / reject a pending request
--  * blocking re-orients the row so requester_id = the user who blocked
create or replace function public.validate_friendship_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if new.status in ('accepted', 'rejected') and old.status = 'pending' and me <> old.addressee_id then
    raise exception 'Only the addressee can answer a friend request';
  end if;
  if new.status = 'blocked' and old.status <> 'blocked' then
    if me = old.addressee_id then
      new.requester_id := old.addressee_id;
      new.addressee_id := old.requester_id;
    end if;
  end if;
  if old.status = 'blocked' and me <> old.requester_id then
    raise exception 'Only the user who blocked can change this';
  end if;
  return new;
end;
$$;
create trigger friendships_validate_update
  before update on public.friendships
  for each row execute function public.validate_friendship_update();

create table public.bookshelf_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  book_id    uuid not null references public.books(id) on delete cascade,
  status     text not null default 'want_to_read'
             check (status in ('want_to_read', 'reading', 'read')),
  added_at   timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, book_id)
);
create index bookshelf_items_book_id_idx on public.bookshelf_items (book_id);
create trigger bookshelf_items_set_updated_at
  before update on public.bookshelf_items
  for each row execute function public.set_updated_at();

create table public.reading_progress (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  book_id      uuid not null references public.books(id) on delete cascade,
  current_page integer not null default 0 check (current_page >= 0),
  total_pages  integer not null check (total_pages > 0),
  percentage   numeric(5, 2) generated always as
               (round(least(current_page, total_pages)::numeric * 100 / total_pages, 2)) stored,
  visibility   text not null default 'public' check (visibility in ('public', 'friends', 'private')),
  updated_at   timestamptz not null default now(),
  unique (user_id, book_id),
  constraint reading_progress_page_in_range check (current_page <= total_pages)
);
create index reading_progress_book_id_idx on public.reading_progress (book_id);
create trigger reading_progress_set_updated_at
  before update on public.reading_progress
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Content
-- ----------------------------------------------------------------------------
create table public.posts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  book_id        uuid references public.books(id) on delete set null,
  content        text not null check (char_length(content) between 1 and 5000),
  visibility     text not null default 'public' check (visibility in ('public', 'friends', 'private')),
  likes_count    integer not null default 0,
  comments_count integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index posts_user_id_idx    on public.posts (user_id);
create index posts_book_id_idx    on public.posts (book_id);
create index posts_created_at_idx on public.posts (created_at desc);
create trigger posts_set_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

create table public.post_likes (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, post_id)
);
create index post_likes_post_id_idx on public.post_likes (post_id);
create trigger post_likes_counter
  after insert or delete on public.post_likes
  for each row execute function public.adjust_counter('posts', 'likes_count', 'post_id');

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  content    text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index comments_post_id_created_at_idx on public.comments (post_id, created_at);
create index comments_user_id_idx on public.comments (user_id);
create trigger comments_set_updated_at
  before update on public.comments
  for each row execute function public.set_updated_at();
create trigger comments_counter
  after insert or delete on public.comments
  for each row execute function public.adjust_counter('posts', 'comments_count', 'post_id');

create table public.reviews (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  book_id        uuid not null references public.books(id) on delete cascade,
  rating         integer not null check (rating between 1 and 5),
  review_text    text check (review_text is null or char_length(review_text) <= 5000),
  likes_count    integer not null default 0,
  comments_count integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, book_id)                       -- one review per user per book (US-09)
);
create index reviews_book_id_idx on public.reviews (book_id);
create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

create table public.review_likes (
  id         uuid primary key default gen_random_uuid(),
  review_id  uuid not null references public.reviews(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, review_id)
);
create index review_likes_review_id_idx on public.review_likes (review_id);
create trigger review_likes_counter
  after insert or delete on public.review_likes
  for each row execute function public.adjust_counter('reviews', 'likes_count', 'review_id');

create table public.review_comments (
  id         uuid primary key default gen_random_uuid(),
  review_id  uuid not null references public.reviews(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  content    text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index review_comments_review_id_created_at_idx on public.review_comments (review_id, created_at);
create index review_comments_user_id_idx on public.review_comments (user_id);
create trigger review_comments_counter
  after insert or delete on public.review_comments
  for each row execute function public.adjust_counter('reviews', 'comments_count', 'review_id');

-- ----------------------------------------------------------------------------
-- Chat
-- ----------------------------------------------------------------------------
create table public.conversations (
  id         uuid primary key default gen_random_uuid(),
  type       text not null default 'direct' check (type = 'direct'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversation_members (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  joined_at       timestamptz not null default now(),
  unique (conversation_id, user_id)
);
create index conversation_members_user_id_idx on public.conversation_members (user_id);

create table public.private_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  content         text not null check (char_length(content) between 1 and 5000),
  created_at      timestamptz not null default now(),
  read_at         timestamptz
);
create index private_messages_conversation_id_created_at_idx
  on public.private_messages (conversation_id, created_at);
create index private_messages_sender_id_idx on public.private_messages (sender_id);

create or replace function public.is_conversation_member(conv uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conv and m.user_id = uid
  );
$$;

-- Direct conversations can only be opened with a friend (US-10).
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
  if not public.are_friends(me, other_user) then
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

create or replace function public.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;
create trigger private_messages_touch_conversation
  after insert on public.private_messages
  for each row execute function public.touch_conversation();

-- Only read_at may change on an existing message.
create or replace function public.protect_message_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.content         := old.content;
  new.sender_id       := old.sender_id;
  new.conversation_id := old.conversation_id;
  new.created_at      := old.created_at;
  return new;
end;
$$;
create trigger private_messages_protect_update
  before update on public.private_messages
  for each row execute function public.protect_message_update();

-- ----------------------------------------------------------------------------
-- Clubs
-- ----------------------------------------------------------------------------
create table public.badges (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 50),
  image_url   text,
  description text check (description is null or char_length(description) <= 300),
  created_at  timestamptz not null default now()
);

create table public.book_clubs (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  badge_id   uuid references public.badges(id) on delete set null,
  name       text not null check (char_length(name) between 1 and 100),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index book_clubs_owner_id_idx on public.book_clubs (owner_id);
create index book_clubs_badge_id_idx on public.book_clubs (badge_id);
create trigger book_clubs_set_updated_at
  before update on public.book_clubs
  for each row execute function public.set_updated_at();

create table public.club_members (
  id        uuid primary key default gen_random_uuid(),
  club_id   uuid not null references public.book_clubs(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'mod', 'member')),
  joined_at timestamptz not null default now(),
  unique (club_id, user_id)
);
create index club_members_user_id_idx on public.club_members (user_id);

create table public.club_discussions (
  id         uuid primary key default gen_random_uuid(),
  club_id    uuid not null references public.book_clubs(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  book_id    uuid references public.books(id) on delete set null,
  title      text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now()
);
create index club_discussions_club_id_idx    on public.club_discussions (club_id);
create index club_discussions_created_by_idx on public.club_discussions (created_by);
create index club_discussions_book_id_idx    on public.club_discussions (book_id);

create table public.club_messages (
  id            uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.club_discussions(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  content       text not null check (char_length(content) between 1 and 5000),
  created_at    timestamptz not null default now()
);
create index club_messages_discussion_id_created_at_idx
  on public.club_messages (discussion_id, created_at);
create index club_messages_user_id_idx on public.club_messages (user_id);

create or replace function public.club_role(club uuid, uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.club_members m where m.club_id = club and m.user_id = uid;
$$;

create or replace function public.is_club_member(club uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.club_role(club, uid) is not null;
$$;

create or replace function public.is_club_owner_or_mod(club uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.club_role(club, uid) in ('owner', 'mod');
$$;

create or replace function public.is_club_visible(club uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.book_clubs c
    where c.id = club
      and (c.visibility = 'public' or public.is_club_member(c.id, (select auth.uid())))
  );
$$;

-- The creator automatically becomes the club owner (US-12).
create or replace function public.handle_new_club()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.club_members (club_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;
create trigger on_book_club_created
  after insert on public.book_clubs
  for each row execute function public.handle_new_club();

-- Ownership never changes through the API.
create or replace function public.protect_club_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.owner_id := old.owner_id;
  return new;
end;
$$;
create trigger book_clubs_protect_owner
  before update on public.book_clubs
  for each row execute function public.protect_club_owner();

-- ----------------------------------------------------------------------------
-- Reports (depends on posts / comments / reviews)
-- ----------------------------------------------------------------------------
create table public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete cascade,
  post_id          uuid references public.posts(id) on delete cascade,
  comment_id       uuid references public.comments(id) on delete cascade,
  review_id        uuid references public.reviews(id) on delete cascade,
  reason           text not null check (char_length(reason) between 1 and 1000),
  status           text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at       timestamptz not null default now(),
  constraint reports_has_target check (
    reported_user_id is not null or post_id is not null or comment_id is not null or review_id is not null
  )
);
create index reports_reporter_id_idx      on public.reports (reporter_id);
create index reports_reported_user_id_idx on public.reports (reported_user_id);
create index reports_post_id_idx          on public.reports (post_id);
create index reports_comment_id_idx       on public.reports (comment_id);
create index reports_review_id_idx        on public.reports (review_id);
