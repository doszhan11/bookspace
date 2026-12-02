-- =============================================================================
-- BookSpace: Row Level Security
-- RLS is enabled on every table in public. All policies are for authenticated
-- users; anonymous visitors see nothing. auth.uid() is wrapped in (select ...)
-- so Postgres evaluates it once per query.
-- =============================================================================

alter table public.books                enable row level security;
alter table public.profile_themes       enable row level security;
alter table public.profiles             enable row level security;
alter table public.friendships          enable row level security;
alter table public.bookshelf_items      enable row level security;
alter table public.reading_progress     enable row level security;
alter table public.posts                enable row level security;
alter table public.post_likes           enable row level security;
alter table public.comments             enable row level security;
alter table public.reviews              enable row level security;
alter table public.review_likes         enable row level security;
alter table public.review_comments      enable row level security;
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.private_messages     enable row level security;
alter table public.badges               enable row level security;
alter table public.book_clubs           enable row level security;
alter table public.club_members         enable row level security;
alter table public.club_discussions     enable row level security;
alter table public.club_messages        enable row level security;
alter table public.reports              enable row level security;

-- ---------- books: readable by everyone signed in, insert = API cache, never updated from client
create policy "books_select" on public.books
  for select to authenticated using (true);
create policy "books_insert" on public.books
  for insert to authenticated with check (true);

-- ---------- profile_themes: shared per-book themes
create policy "profile_themes_select" on public.profile_themes
  for select to authenticated using (true);
create policy "profile_themes_insert" on public.profile_themes
  for insert to authenticated with check (true);

-- ---------- profiles: visible to all signed-in users, editable by the owner
create policy "profiles_select" on public.profiles
  for select to authenticated using (true);
create policy "profiles_insert" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ---------- friendships
-- A blocked user does not see the row that blocks them.
create policy "friendships_select" on public.friendships
  for select to authenticated
  using (
    (select auth.uid()) = requester_id
    or ((select auth.uid()) = addressee_id and status <> 'blocked')
  );
create policy "friendships_insert" on public.friendships
  for insert to authenticated
  with check (
    (select auth.uid()) = requester_id
    and status in ('pending', 'blocked')
    and not public.is_blocked(requester_id, addressee_id)
  );
create policy "friendships_update" on public.friendships
  for update to authenticated
  using (
    (select auth.uid()) = requester_id
    or ((select auth.uid()) = addressee_id and status <> 'blocked')
  )
  with check ((select auth.uid()) in (requester_id, addressee_id));
create policy "friendships_delete" on public.friendships
  for delete to authenticated
  using (
    (select auth.uid()) = requester_id
    or ((select auth.uid()) = addressee_id and status <> 'blocked')
  );

-- ---------- bookshelf_items: owner + profiles.activity_visibility
create policy "bookshelf_items_select" on public.bookshelf_items
  for select to authenticated using (public.can_view_activity(user_id));
create policy "bookshelf_items_insert" on public.bookshelf_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "bookshelf_items_update" on public.bookshelf_items
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "bookshelf_items_delete" on public.bookshelf_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- reading_progress: per-row visibility
create policy "reading_progress_select" on public.reading_progress
  for select to authenticated using (public.can_view(user_id, visibility));
create policy "reading_progress_insert" on public.reading_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "reading_progress_update" on public.reading_progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "reading_progress_delete" on public.reading_progress
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- posts: per-row visibility
create policy "posts_select" on public.posts
  for select to authenticated using (public.can_view(user_id, visibility));
create policy "posts_insert" on public.posts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "posts_update" on public.posts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "posts_delete" on public.posts
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- post_likes: visible / creatable only where the post itself is visible
create policy "post_likes_select" on public.post_likes
  for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "post_likes_insert" on public.post_likes
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.posts p where p.id = post_id)
  );
create policy "post_likes_delete" on public.post_likes
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- comments
create policy "comments_select" on public.comments
  for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "comments_insert" on public.comments
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.posts p where p.id = post_id)
  );
create policy "comments_update" on public.comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "comments_delete" on public.comments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- reviews: public to all signed-in readers, owner edits
create policy "reviews_select" on public.reviews
  for select to authenticated using (true);
create policy "reviews_insert" on public.reviews
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "reviews_update" on public.reviews
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "reviews_delete" on public.reviews
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "review_likes_select" on public.review_likes
  for select to authenticated using (true);
create policy "review_likes_insert" on public.review_likes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "review_likes_delete" on public.review_likes
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "review_comments_select" on public.review_comments
  for select to authenticated using (true);
create policy "review_comments_insert" on public.review_comments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "review_comments_update" on public.review_comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "review_comments_delete" on public.review_comments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- chat: members only; conversations are created through
-- get_or_create_direct_conversation(), which checks friendship.
create policy "conversations_select" on public.conversations
  for select to authenticated using (public.is_conversation_member(id, (select auth.uid())));

create policy "conversation_members_select" on public.conversation_members
  for select to authenticated
  using (public.is_conversation_member(conversation_id, (select auth.uid())));

create policy "private_messages_select" on public.private_messages
  for select to authenticated
  using (public.is_conversation_member(conversation_id, (select auth.uid())));
create policy "private_messages_insert" on public.private_messages
  for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and public.is_conversation_member(conversation_id, (select auth.uid()))
  );
-- the recipient marks messages as read (trigger keeps every other column frozen)
create policy "private_messages_update" on public.private_messages
  for update to authenticated
  using (
    public.is_conversation_member(conversation_id, (select auth.uid()))
    and sender_id <> (select auth.uid())
  )
  with check (
    public.is_conversation_member(conversation_id, (select auth.uid()))
    and sender_id <> (select auth.uid())
  );

-- ---------- badges
create policy "badges_select" on public.badges
  for select to authenticated using (true);
create policy "badges_insert" on public.badges
  for insert to authenticated with check (true);

-- ---------- book_clubs: public clubs visible to all, private to members; owner/mod edit
create policy "book_clubs_select" on public.book_clubs
  for select to authenticated
  using (visibility = 'public' or public.is_club_member(id, (select auth.uid())));
create policy "book_clubs_insert" on public.book_clubs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "book_clubs_update" on public.book_clubs
  for update to authenticated
  using (public.is_club_owner_or_mod(id, (select auth.uid())))
  with check (public.is_club_owner_or_mod(id, (select auth.uid())));
create policy "book_clubs_delete" on public.book_clubs
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- ---------- club_members
create policy "club_members_select" on public.club_members
  for select to authenticated using (public.is_club_visible(club_id));
-- join a public club yourself, or be added by an owner / mod (private clubs)
create policy "club_members_insert" on public.club_members
  for insert to authenticated
  with check (
    (
      (select auth.uid()) = user_id
      and role = 'member'
      and exists (select 1 from public.book_clubs c where c.id = club_id and c.visibility = 'public')
    )
    or (
      public.is_club_owner_or_mod(club_id, (select auth.uid()))
      and role in ('member', 'mod')
    )
  );
-- owner / mod change roles (never the owner row, never to owner)
create policy "club_members_update" on public.club_members
  for update to authenticated
  using (public.is_club_owner_or_mod(club_id, (select auth.uid())) and role <> 'owner')
  with check (role in ('member', 'mod'));
-- leave yourself, or be removed by owner / mod; the owner row cannot be removed
create policy "club_members_delete" on public.club_members
  for delete to authenticated
  using (
    role <> 'owner'
    and ((select auth.uid()) = user_id or public.is_club_owner_or_mod(club_id, (select auth.uid())))
  );

-- ---------- club_discussions
create policy "club_discussions_select" on public.club_discussions
  for select to authenticated using (public.is_club_visible(club_id));
create policy "club_discussions_insert" on public.club_discussions
  for insert to authenticated
  with check (
    (select auth.uid()) = created_by
    and public.is_club_member(club_id, (select auth.uid()))
  );
create policy "club_discussions_update" on public.club_discussions
  for update to authenticated
  using ((select auth.uid()) = created_by or public.is_club_owner_or_mod(club_id, (select auth.uid())))
  with check ((select auth.uid()) = created_by or public.is_club_owner_or_mod(club_id, (select auth.uid())));
create policy "club_discussions_delete" on public.club_discussions
  for delete to authenticated
  using ((select auth.uid()) = created_by or public.is_club_owner_or_mod(club_id, (select auth.uid())));

-- ---------- club_messages: read where the discussion is visible, write as a member
create policy "club_messages_select" on public.club_messages
  for select to authenticated
  using (exists (select 1 from public.club_discussions d where d.id = discussion_id));
create policy "club_messages_insert" on public.club_messages
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.club_discussions d
      where d.id = discussion_id and public.is_club_member(d.club_id, (select auth.uid()))
    )
  );
create policy "club_messages_delete" on public.club_messages
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.club_discussions d
      where d.id = discussion_id and public.is_club_owner_or_mod(d.club_id, (select auth.uid()))
    )
  );

-- ---------- reports: anyone signed in can file one, only the reporter sees it
create policy "reports_select" on public.reports
  for select to authenticated using ((select auth.uid()) = reporter_id);
create policy "reports_insert" on public.reports
  for insert to authenticated with check ((select auth.uid()) = reporter_id);
