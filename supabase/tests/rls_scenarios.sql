-- =============================================================================
-- RLS scenario checks (run in the SQL editor after seed.sql).
-- Impersonates alice (owner), bob (friend), carol (friend of alice),
-- dave (stranger) by setting the JWT claims PostgREST would set.
-- Every row of the final SELECT must have pass = true.
-- Last run: 2026-12-02 - 42 / 42 passed (9 reader scenarios added).
-- =============================================================================
create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;

create temp table results (n serial, scenario text, expected text, actual text, pass boolean);
grant all on results to authenticated;
grant usage, select on sequence results_n_seq to authenticated;
grant execute on function pg_temp.as_user(uuid) to authenticated;

do $$
declare
  alice uuid := '11111111-1111-4111-8111-111111111111';
  bob   uuid := '22222222-2222-4222-8222-222222222222';
  carol uuid := '33333333-3333-4333-8333-333333333333';
  dave  uuid := '44444444-4444-4444-8444-444444444444';
  n int; ok boolean; v text;
begin
  perform pg_temp.as_user(bob);
  select count(*) into n from public.posts where user_id = alice;
  insert into results(scenario,expected,actual,pass) values ('posts: friend sees alice public+friends', '2', n::text, n = 2);
  perform pg_temp.as_user(dave);
  select count(*) into n from public.posts where user_id = alice;
  insert into results(scenario,expected,actual,pass) values ('posts: stranger sees only public', '1', n::text, n = 1);
  select count(*) into n from public.posts where user_id = carol;
  insert into results(scenario,expected,actual,pass) values ('posts: stranger cannot see carol private', '0', n::text, n = 0);
  perform pg_temp.as_user(carol);
  select count(*) into n from public.posts where user_id = carol;
  insert into results(scenario,expected,actual,pass) values ('posts: owner sees own private', '1', n::text, n = 1);

  perform pg_temp.as_user(bob);
  select count(*) into n from public.reading_progress where user_id = alice;
  insert into results(scenario,expected,actual,pass) values ('progress: friend sees public+friends', '2', n::text, n = 2);
  perform pg_temp.as_user(dave);
  select count(*) into n from public.reading_progress where user_id = alice;
  insert into results(scenario,expected,actual,pass) values ('progress: stranger sees only public', '1', n::text, n = 1);
  select count(*) into n from public.reading_progress where user_id = bob;
  insert into results(scenario,expected,actual,pass) values ('progress: stranger cannot see bob private', '0', n::text, n = 0);

  perform pg_temp.as_user(alice);
  select count(*) into n from public.bookshelf_items where user_id = bob;
  insert into results(scenario,expected,actual,pass) values ('shelf: friend sees friends-only shelf', '2', n::text, n = 2);
  perform pg_temp.as_user(dave);
  select count(*) into n from public.bookshelf_items where user_id = bob;
  insert into results(scenario,expected,actual,pass) values ('shelf: stranger cannot see friends-only shelf', '0', n::text, n = 0);
  perform pg_temp.as_user(alice);
  select count(*) into n from public.bookshelf_items where user_id = dave;
  insert into results(scenario,expected,actual,pass) values ('shelf: nobody sees private shelf', '0', n::text, n = 0);
  perform pg_temp.as_user(dave);
  select count(*) into n from public.bookshelf_items where user_id = dave;
  insert into results(scenario,expected,actual,pass) values ('shelf: owner sees own private shelf', '1', n::text, n = 1);

  perform pg_temp.as_user(dave);
  update public.profiles set bio = 'hacked' where id = alice;
  get diagnostics n = row_count;
  insert into results(scenario,expected,actual,pass) values ('profiles: stranger cannot update alice', '0', n::text, n = 0);
  delete from public.bookshelf_items where user_id = alice;
  get diagnostics n = row_count;
  insert into results(scenario,expected,actual,pass) values ('shelf: stranger cannot delete alice items', '0', n::text, n = 0);
  update public.books set title = 'x' where external_id = 'seed:1984';
  get diagnostics n = row_count;
  insert into results(scenario,expected,actual,pass) values ('books: client cannot update', '0', n::text, n = 0);

  perform pg_temp.as_user(bob);
  select count(*) into n from public.private_messages;
  insert into results(scenario,expected,actual,pass) values ('chat: member reads messages', '3', n::text, n = 3);
  perform pg_temp.as_user(carol);
  select count(*) into n from public.private_messages;
  insert into results(scenario,expected,actual,pass) values ('chat: non-member sees nothing', '0', n::text, n = 0);
  begin
    insert into public.private_messages (conversation_id, sender_id, content) values ('f0000000-0000-4000-8000-000000000001', carol, 'hi');
    ok := false;
  exception when others then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('chat: non-member cannot write', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  perform pg_temp.as_user(dave);
  begin
    perform public.get_or_create_direct_conversation(alice);
    ok := false;
  exception when others then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('chat: stranger cannot open dialog', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  perform pg_temp.as_user(carol);
  begin
    perform public.get_or_create_direct_conversation(alice);
    ok := true;
  exception when others then ok := false; v := sqlerrm; end;
  insert into results(scenario,expected,actual,pass) values ('chat: friend can open dialog', 'allowed', case when ok then 'allowed' else 'denied: ' || v end, ok);

  perform pg_temp.as_user(dave);
  select count(*) into n from public.book_clubs;
  insert into results(scenario,expected,actual,pass) values ('clubs: non-member sees only public club', '1', n::text, n = 1);
  perform pg_temp.as_user(alice);
  select count(*) into n from public.book_clubs;
  insert into results(scenario,expected,actual,pass) values ('clubs: member sees private club too', '2', n::text, n = 2);
  perform pg_temp.as_user(dave);
  begin
    insert into public.club_messages (discussion_id, user_id, content) values ('80000000-0000-4000-8000-000000000001', dave, 'x');
    ok := false;
  exception when others then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('clubs: non-member cannot post', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  begin
    insert into public.club_members (club_id, user_id, role) values ('90000000-0000-4000-8000-000000000002', dave, 'member');
    ok := false;
  exception when others then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('clubs: cannot self-join private club', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  update public.book_clubs set name = 'pwned' where id = '90000000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  insert into results(scenario,expected,actual,pass) values ('clubs: non-member cannot rename', '0', n::text, n = 0);
  perform pg_temp.as_user(carol);
  update public.book_clubs set name = 'Classics Club' where id = '90000000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  insert into results(scenario,expected,actual,pass) values ('clubs: mod can edit', '1', n::text, n = 1);

  perform pg_temp.as_user(bob);
  begin
    update public.friendships set status = 'accepted' where requester_id = bob and addressee_id = carol;
    ok := false;
  exception when others then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('friends: requester cannot self-accept', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  begin
    insert into public.friendships (requester_id, addressee_id) values (bob, bob);
    ok := false;
  exception when others then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('friends: cannot friend yourself', 'denied', case when ok then 'denied' else 'allowed' end, ok);

  perform pg_temp.as_user(bob);
  select count(*) into n from public.reports;
  insert into results(scenario,expected,actual,pass) values ('reports: reporter sees own', '1', n::text, n = 1);
  perform pg_temp.as_user(dave);
  select count(*) into n from public.reports;
  insert into results(scenario,expected,actual,pass) values ('reports: reported user sees nothing', '0', n::text, n = 0);

  perform pg_temp.as_user(alice);
  begin
    insert into public.reviews (user_id, book_id, rating) values (alice, 'b0000000-0000-4000-8000-000000000001', 1);
    ok := false;
  exception when unique_violation then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('reviews: duplicate review rejected', 'denied', case when ok then 'denied' else 'allowed' end, ok);

  perform pg_temp.as_user(dave);
  insert into public.post_likes (post_id, user_id) values ('d0000000-0000-4000-8000-000000000001', dave);
  select likes_count into n from public.posts where id = 'd0000000-0000-4000-8000-000000000001';
  insert into results(scenario,expected,actual,pass) values ('likes: counter increments', '3', n::text, n = 3);
  delete from public.post_likes where post_id = 'd0000000-0000-4000-8000-000000000001' and user_id = dave;
  select likes_count into n from public.posts where id = 'd0000000-0000-4000-8000-000000000001';
  insert into results(scenario,expected,actual,pass) values ('likes: counter decrements', '2', n::text, n = 2);

  perform pg_temp.as_user(bob);
  update public.private_messages set read_at = now(), content = 'edited' where sender_id = alice and read_at is null;
  select content into v from public.private_messages where sender_id = alice order by created_at desc limit 1;
  insert into results(scenario,expected,actual,pass) values ('chat: read_at set, content frozen', 'Yes. Adding it to my shelf now.', v, v = 'Yes. Adding it to my shelf now.');

  -- ---------- reader: pages are public to signed-in users, notes/bookmarks are personal
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into public.books (id, title, author, external_id) values ('b0000000-0000-4000-8000-0000000000aa', 'RLS test book', 'Tester', 'test:rls-reader')
    on conflict (external_id) do nothing;
  insert into public.books (id, title, author, external_id) values ('b0000000-0000-4000-8000-0000000000bb', 'RLS seeded book', 'Tester', 'test:rls-reader-seeded')
    on conflict (external_id) do nothing;
  insert into public.book_pages (book_id, page_number, content) values ('b0000000-0000-4000-8000-0000000000bb', 1, 'Seeded page, nobody owns it.');

  perform pg_temp.as_user(dave);
  insert into public.book_pages (book_id, page_number, content, created_by) values ('b0000000-0000-4000-8000-0000000000aa', 1, 'Page one by dave.', dave);
  insert into public.book_pages (book_id, page_number, content, created_by) values ('b0000000-0000-4000-8000-0000000000aa', 2, 'Page two by dave.', dave);
  select text_pages into n from public.books where id = 'b0000000-0000-4000-8000-0000000000aa';
  insert into results(scenario,expected,actual,pass) values ('reader: uploader adds pages, counter updated', '2', n::text, n = 2);
  begin
    insert into public.book_pages (book_id, page_number, content, created_by) values ('b0000000-0000-4000-8000-0000000000bb', 2, 'Dave extends a seeded text.', dave);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('reader: cannot add pages to a seeded text', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  begin
    insert into public.book_pages (book_id, page_number, content, created_by) values ('b0000000-0000-4000-8000-0000000000aa', 3, 'Faked owner.', alice);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('reader: created_by must be the caller', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  insert into public.reading_notes (user_id, book_id, page_number, quote, content) values (dave, 'b0000000-0000-4000-8000-0000000000aa', 1, 'Page one', 'My private thought');
  insert into public.bookmarks (user_id, book_id, page_number) values (dave, 'b0000000-0000-4000-8000-0000000000aa', 2);

  perform pg_temp.as_user(alice);
  select count(*) into n from public.book_pages where book_id = 'b0000000-0000-4000-8000-0000000000aa';
  insert into results(scenario,expected,actual,pass) values ('reader: anyone signed in can read uploaded pages', '2', n::text, n = 2);
  begin
    insert into public.book_pages (book_id, page_number, content, created_by) values ('b0000000-0000-4000-8000-0000000000aa', 3, 'Alice mixes in.', alice);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  insert into results(scenario,expected,actual,pass) values ('reader: another user cannot add pages to dave''s text', 'denied', case when ok then 'denied' else 'allowed' end, ok);
  select count(*) into n from public.reading_notes where book_id = 'b0000000-0000-4000-8000-0000000000aa';
  insert into results(scenario,expected,actual,pass) values ('reader: notes of another user are invisible', '0', n::text, n = 0);
  select count(*) into n from public.bookmarks where book_id = 'b0000000-0000-4000-8000-0000000000aa';
  insert into results(scenario,expected,actual,pass) values ('reader: bookmarks of another user are invisible', '0', n::text, n = 0);
  delete from public.book_pages where book_id = 'b0000000-0000-4000-8000-0000000000aa';
  select count(*) into n from public.book_pages where book_id = 'b0000000-0000-4000-8000-0000000000aa';
  insert into results(scenario,expected,actual,pass) values ('reader: only the uploader can delete pages', '2', n::text, n = 2);

  perform pg_temp.as_user(dave);
  select count(*) into n from public.reading_notes where book_id = 'b0000000-0000-4000-8000-0000000000aa';
  insert into results(scenario,expected,actual,pass) values ('reader: owner sees own notes', '1', n::text, n = 1);

  -- undo side effects
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  delete from public.books where external_id in ('test:rls-reader', 'test:rls-reader-seeded');
  update public.private_messages set read_at = null where sender_id = alice and content = 'Yes. Adding it to my shelf now.';
  delete from public.conversations c where c.id <> 'f0000000-0000-4000-8000-000000000001';
end $$;

select n, scenario, expected, actual, pass from results order by n;
