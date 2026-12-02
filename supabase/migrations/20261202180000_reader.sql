-- =============================================================================
-- Reader: book text stored as pages, personal notes and bookmarks.
-- Lets a user read a book right on the site (MyBook style): turn pages,
-- keep notes with quotes and save bookmarks. Reading position itself lives
-- in reading_progress (US-05), so the reader just keeps it up to date.
-- =============================================================================

alter table public.books
  add column text_pages    integer not null default 0 check (text_pages >= 0),
  add column text_language text check (text_language is null or text_language in ('kk', 'ru', 'en')),
  add column text_source   text;  -- Project Gutenberg, Wikisource, upload by <user>

create index books_readable_idx on public.books (title) where text_pages > 0;

-- One row per page. Pages are cut on paragraph boundaries at ~1800 characters
-- when the text is imported, so the page number is stable for every reader.
create table public.book_pages (
  id          uuid primary key default gen_random_uuid(),
  book_id     uuid not null references public.books(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  content     text not null check (char_length(content) between 1 and 20000),
  heading     text check (heading is null or char_length(heading) <= 200),  -- chapter title starting on this page
  created_by  uuid references public.profiles(id) on delete set null,       -- null for seeded public-domain texts
  created_at  timestamptz not null default now(),
  unique (book_id, page_number)
);
create index book_pages_book_id_idx on public.book_pages (book_id);
create index book_pages_created_by_idx on public.book_pages (created_by);

-- keep books.text_pages equal to the number of stored pages
-- (two functions because a statement trigger sees only its own transition table)
create or replace function public.refresh_text_pages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.books b
     set text_pages = (select count(*) from public.book_pages p where p.book_id = b.id)
   where b.id in (select distinct book_id from ins);
  return null;
end;
$$;
create or replace function public.refresh_text_pages_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.books b
     set text_pages = (select count(*) from public.book_pages p where p.book_id = b.id)
   where b.id in (select distinct book_id from del);
  return null;
end;
$$;
revoke execute on function public.refresh_text_pages_after_insert() from public, anon, authenticated;
revoke execute on function public.refresh_text_pages_after_delete() from public, anon, authenticated;

create trigger book_pages_count_insert
  after insert on public.book_pages
  referencing new table as ins
  for each statement execute function public.refresh_text_pages_after_insert();
create trigger book_pages_count_delete
  after delete on public.book_pages
  referencing old table as del
  for each statement execute function public.refresh_text_pages_after_delete();

create table public.reading_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  book_id     uuid not null references public.books(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  quote       text check (quote is null or char_length(quote) <= 2000),
  content     text not null check (char_length(content) between 1 and 5000),
  color       text not null default 'amber' check (color in ('amber', 'green', 'blue', 'pink')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index reading_notes_user_book_idx on public.reading_notes (user_id, book_id, page_number);
create index reading_notes_book_id_idx on public.reading_notes (book_id);
create trigger reading_notes_set_updated_at
  before update on public.reading_notes
  for each row execute function public.set_updated_at();

create table public.bookmarks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  book_id     uuid not null references public.books(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  label       text check (label is null or char_length(label) <= 200),
  created_at  timestamptz not null default now(),
  unique (user_id, book_id, page_number)
);
create index bookmarks_book_id_idx on public.bookmarks (book_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.book_pages    enable row level security;
alter table public.reading_notes enable row level security;
alter table public.bookmarks     enable row level security;

-- Every logged-in user may read any text. A user may add text only to a book
-- that has no pages from someone else (seeded texts have created_by = null,
-- so they cannot be extended or mixed with uploads).
create policy "book_pages_select" on public.book_pages
  for select to authenticated using (true);
create policy "book_pages_insert" on public.book_pages
  for insert to authenticated
  with check (
    (select auth.uid()) = created_by
    and not exists (
      select 1 from public.book_pages p
       where p.book_id = book_pages.book_id
         and p.created_by is distinct from (select auth.uid())
    )
  );
create policy "book_pages_delete" on public.book_pages
  for delete to authenticated using ((select auth.uid()) = created_by);

-- notes and bookmarks are strictly personal
create policy "reading_notes_select" on public.reading_notes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "reading_notes_insert" on public.reading_notes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "reading_notes_update" on public.reading_notes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "reading_notes_delete" on public.reading_notes
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "bookmarks_select" on public.bookmarks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "bookmarks_insert" on public.bookmarks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "bookmarks_delete" on public.bookmarks
  for delete to authenticated using ((select auth.uid()) = user_id);
