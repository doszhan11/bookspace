-- =============================================================================
-- BookSpace seed data (development / demo only).
-- Run with the Supabase CLI (`supabase db reset` applies it after migrations)
-- or paste into the SQL editor. Creates 4 test users, 10 books, shelves,
-- progress, posts, likes, comments, reviews, a chat and two clubs.
--
-- Test accounts (password for all: Password123!)
--   alice@bookspace.test  alice   friends with bob and carol
--   bob@bookspace.test    bob     friends with alice
--   carol@bookspace.test  carol   friends with alice, pending request from bob
--   dave@bookspace.test   dave    no friends ("stranger" for RLS checks)
-- =============================================================================

-- ---------- auth users (profiles are created by the on_auth_user_created trigger)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current,
  is_sso_user, is_anonymous
)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
   'alice@bookspace.test', extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"username":"alice","display_name":"Alice Reader"}',
   now(), now(), '', '', '', '', '', false, false),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
   'bob@bookspace.test', extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"username":"bob","display_name":"Bob Pages"}',
   now(), now(), '', '', '', '', '', false, false),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated',
   'carol@bookspace.test', extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"username":"carol","display_name":"Carol Ink"}',
   now(), now(), '', '', '', '', '', false, false),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated',
   'dave@bookspace.test', extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"username":"dave","display_name":"Dave Margin"}',
   now(), now(), '', '', '', '', '', false, false)
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@bookspace.test'
  and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email');

-- ---------- books
insert into public.books (id, title, author, isbn, description, cover_url, genre, page_count, external_id) values
  ('b0000000-0000-4000-8000-000000000001', '1984', 'George Orwell', '9780451524935',
   'A dystopian novel about surveillance, truth and the individual under a totalitarian regime.',
   'https://images-na.ssl-images-amazon.com/images/P/0451524934.01.LZZZZZZZ.jpg', 'Dystopian fiction', 328, 'seed:1984'),
  ('b0000000-0000-4000-8000-000000000002', 'Pride and Prejudice', 'Jane Austen', '9780141439518',
   'Elizabeth Bennet and Mr Darcy navigate manners, pride and love in Regency England.',
   'https://images-na.ssl-images-amazon.com/images/P/0141439513.01.LZZZZZZZ.jpg', 'Classic romance', 480, 'seed:pride-and-prejudice'),
  ('b0000000-0000-4000-8000-000000000003', 'The Great Gatsby', 'F. Scott Fitzgerald', '9780743273565',
   'Jay Gatsby chases the green light and the American dream in the Jazz Age.',
   'https://images-na.ssl-images-amazon.com/images/P/0743273567.01.LZZZZZZZ.jpg', 'Classic', 180, 'seed:great-gatsby'),
  ('b0000000-0000-4000-8000-000000000004', 'To Kill a Mockingbird', 'Harper Lee', '9780061120084',
   'Scout Finch grows up in Alabama while her father defends a Black man falsely accused of a crime.',
   'https://images-na.ssl-images-amazon.com/images/P/0061120081.01.LZZZZZZZ.jpg', 'Classic', 336, 'seed:to-kill-a-mockingbird'),
  ('b0000000-0000-4000-8000-000000000005', 'Crime and Punishment', 'Fyodor Dostoevsky', '9780143058144',
   'Raskolnikov commits a murder and is pursued by guilt, conscience and a patient detective.',
   'https://images-na.ssl-images-amazon.com/images/P/0143058142.01.LZZZZZZZ.jpg', 'Classic', 671, 'seed:crime-and-punishment'),
  ('b0000000-0000-4000-8000-000000000006', 'The Hobbit', 'J.R.R. Tolkien', '9780547928227',
   'Bilbo Baggins leaves the Shire with thirteen dwarves and a wizard to reclaim a dragon''s treasure.',
   'https://images-na.ssl-images-amazon.com/images/P/054792822X.01.LZZZZZZZ.jpg', 'Fantasy', 300, 'seed:the-hobbit'),
  ('b0000000-0000-4000-8000-000000000007', 'The Alchemist', 'Paulo Coelho', '9780062315007',
   'Santiago, a shepherd boy, travels from Andalusia to Egypt in search of a treasure and his Personal Legend.',
   'https://images-na.ssl-images-amazon.com/images/P/0062315005.01.LZZZZZZZ.jpg', 'Fiction', 208, 'seed:the-alchemist'),
  ('b0000000-0000-4000-8000-000000000008', 'Sapiens: A Brief History of Humankind', 'Yuval Noah Harari', '9780062316097',
   'How Homo sapiens came to dominate the planet, from the Cognitive Revolution to the present.',
   'https://images-na.ssl-images-amazon.com/images/P/0062316095.01.LZZZZZZZ.jpg', 'Non-fiction', 464, 'seed:sapiens'),
  ('b0000000-0000-4000-8000-000000000009', 'The Little Prince', 'Antoine de Saint-Exupéry', '9780156012195',
   'A pilot stranded in the desert meets a young prince who has travelled from a tiny asteroid.',
   'https://images-na.ssl-images-amazon.com/images/P/0156012197.01.LZZZZZZZ.jpg', 'Fable', 96, 'seed:the-little-prince'),
  ('b0000000-0000-4000-8000-000000000010', 'The Path of Abai', 'Mukhtar Auezov', null,
   'An epic novel about the life of the Kazakh poet and philosopher Abai Kunanbaiuly. (No cover in the API - shows the default cover.)',
   null, 'Historical novel', 400, 'seed:abai-zholy')
on conflict (id) do nothing;

-- ---------- profiles, themes
insert into public.profile_themes (id, book_id, background_image_url, color_scheme, is_visible) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
   'https://images-na.ssl-images-amazon.com/images/P/0451524934.01.LZZZZZZZ.jpg', '#1f2937', true)
on conflict (id) do nothing;

update public.profiles set
  bio = 'Dystopias, fantasy and the occasional history book. Currently in Oceania.',
  current_book_id = 'b0000000-0000-4000-8000-000000000001',
  active_theme_id = 'c0000000-0000-4000-8000-000000000001',
  show_current_book = true,
  activity_visibility = 'public'
where id = '11111111-1111-4111-8111-111111111111';

update public.profiles set
  bio = 'Jazz Age enthusiast. I read slowly and like it.',
  current_book_id = 'b0000000-0000-4000-8000-000000000003',
  activity_visibility = 'friends'
where id = '22222222-2222-4222-8222-222222222222';

update public.profiles set
  bio = 'Austen first, everything else second.',
  current_book_id = 'b0000000-0000-4000-8000-000000000002',
  activity_visibility = 'public'
where id = '33333333-3333-4333-8333-333333333333';

update public.profiles set
  bio = 'New here. Recommend me something!',
  activity_visibility = 'private'
where id = '44444444-4444-4444-8444-444444444444';

-- ---------- friendships
insert into public.friendships (requester_id, addressee_id, status) values
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'accepted'),
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'accepted'),
  ('22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', 'pending')
on conflict do nothing;

-- ---------- bookshelves and reading progress
insert into public.bookshelf_items (user_id, book_id, status) values
  ('11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000001', 'reading'),
  ('11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000006', 'read'),
  ('11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000008', 'want_to_read'),
  ('22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000003', 'reading'),
  ('22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000001', 'read'),
  ('33333333-3333-4333-8333-333333333333', 'b0000000-0000-4000-8000-000000000002', 'reading'),
  ('33333333-3333-4333-8333-333333333333', 'b0000000-0000-4000-8000-000000000009', 'read'),
  ('44444444-4444-4444-8444-444444444444', 'b0000000-0000-4000-8000-000000000007', 'want_to_read')
on conflict do nothing;

insert into public.reading_progress (user_id, book_id, current_page, total_pages, visibility) values
  ('11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000001', 164, 328, 'public'),
  ('11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000006', 300, 300, 'friends'),
  ('22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000003', 90, 180, 'private'),
  ('33333333-3333-4333-8333-333333333333', 'b0000000-0000-4000-8000-000000000002', 120, 480, 'friends')
on conflict do nothing;

-- ---------- posts, likes, comments
insert into public.posts (id, user_id, book_id, content, visibility) values
  ('d0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000001',
   'Halfway through 1984 and the Ministry of Truth feels uncomfortably familiar. Anyone else re-reading it this year?', 'public'),
  ('d0000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000006',
   'Friends only: finished The Hobbit again. Still cry at the end. Do not tell anyone.', 'friends'),
  ('d0000000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000003',
   'Gatsby throws a party every weekend and nobody knows him. That is the whole book, really.', 'public'),
  ('d0000000-0000-4000-8000-000000000004', '33333333-3333-4333-8333-333333333333', null,
   'Private note to self: stop buying books before finishing the ones on the shelf.', 'private'),
  ('d0000000-0000-4000-8000-000000000005', '44444444-4444-4444-8444-444444444444', 'b0000000-0000-4000-8000-000000000007',
   'Started The Alchemist on the recommendation of a friend. Short chapters, easy reading so far.', 'public')
on conflict (id) do nothing;

insert into public.post_likes (post_id, user_id) values
  ('d0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222'),
  ('d0000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333'),
  ('d0000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111')
on conflict do nothing;

insert into public.comments (post_id, user_id, content) values
  ('d0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Re-reading it too. The appendix on Newspeak is the scariest part.'),
  ('d0000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'Wait until you get to Room 101.'),
  ('d0000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'Old sport, that is exactly it.');

-- ---------- reviews
insert into public.reviews (id, user_id, book_id, rating, review_text) values
  ('e0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000001', 5,
   'Bleak, precise and still the best book about power and language I know.'),
  ('e0000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000001', 4,
   'Brilliant ideas, but the middle section drags a little.'),
  ('e0000000-0000-4000-8000-000000000003', '33333333-3333-4333-8333-333333333333', 'b0000000-0000-4000-8000-000000000002', 5,
   'Every re-read finds a new joke I missed. Perfect.'),
  ('e0000000-0000-4000-8000-000000000004', '44444444-4444-4444-8444-444444444444', 'b0000000-0000-4000-8000-000000000003', 3,
   'Beautiful prose, but I never cared about any of the characters.')
on conflict (id) do nothing;

insert into public.review_likes (review_id, user_id) values
  ('e0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222'),
  ('e0000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333')
on conflict do nothing;

insert into public.review_comments (review_id, user_id, content) values
  ('e0000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'Agreed on the language point. Newspeak is the real villain.');

-- ---------- chat: alice <-> bob
insert into public.conversations (id, type) values ('f0000000-0000-4000-8000-000000000001', 'direct')
on conflict (id) do nothing;
insert into public.conversation_members (conversation_id, user_id) values
  ('f0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('f0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222')
on conflict do nothing;
insert into public.private_messages (conversation_id, sender_id, content, created_at, read_at) values
  ('f0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Have you read this? 1984, I mean.', now() - interval '2 hours', now() - interval '1 hour 50 minutes'),
  ('f0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Twice! Want to do a buddy read of Animal Farm next?', now() - interval '1 hour 45 minutes', now() - interval '1 hour'),
  ('f0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Yes. Adding it to my shelf now.', now() - interval '30 minutes', null);

-- ---------- clubs
insert into public.badges (id, name, image_url, description) values
  ('a0000000-0000-4000-8000-000000000001', 'Classics', null, 'For readers of the canon'),
  ('a0000000-0000-4000-8000-000000000002', 'Night Owls', null, 'We read after midnight')
on conflict (id) do nothing;

insert into public.book_clubs (id, owner_id, badge_id, name, visibility) values
  ('90000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'a0000000-0000-4000-8000-000000000001', 'Classics Club', 'public'),
  ('90000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'a0000000-0000-4000-8000-000000000002', 'Secret Readers', 'private')
on conflict (id) do nothing;

-- owners were added by the on_book_club_created trigger
insert into public.club_members (club_id, user_id, role) values
  ('90000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'member'),
  ('90000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'mod'),
  ('90000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'member')
on conflict do nothing;

insert into public.club_discussions (id, club_id, created_by, book_id, title) values
  ('80000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'b0000000-0000-4000-8000-000000000001', 'Is Big Brother still relevant in 2026?'),
  ('80000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
   'b0000000-0000-4000-8000-000000000005', 'Crime and Punishment: chapter 1 impressions')
on conflict (id) do nothing;

insert into public.club_messages (discussion_id, user_id, content) values
  ('80000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Opening question: which part of 1984 feels most like today?'),
  ('80000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'The two-minute hate. Social media has made it a daily ritual.'),
  ('80000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'Doublethink. We are all very good at it.'),
  ('80000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'The heat of St Petersburg in July is practically a character.');

-- ---------- extra posts and reviews in three languages
insert into public.posts (user_id, book_id, content, visibility) values
  ('33333333-3333-4333-8333-333333333333', 'b0000000-0000-4000-8000-000000000002', 'Третий раз перечитываю «Гордость и предубеждение». Мистер Коллинз всё так же невыносим.', 'public'),
  ('22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000010', 'Абай жолын оқып бастадым. Тіл байлығы керемет, баяу оқып жатырмын.', 'public'),
  ('44444444-4444-4444-8444-444444444444', 'b0000000-0000-4000-8000-000000000008', 'Sapiens: the chapter on money is the best explanation of trust I have read.', 'public'),
  ('11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000009', 'Маленький принц за один вечер. Плакала на розе, как в десять лет.', 'friends');
insert into public.reviews (user_id, book_id, rating, review_text) values
  ('22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000010', 5, 'Қазақ әдебиетінің шыңы. Әр тарауы жеке дүние.'),
  ('33333333-3333-4333-8333-333333333333', 'b0000000-0000-4000-8000-000000000009', 5, 'Книга, которую нужно перечитывать каждые пять лет.'),
  ('44444444-4444-4444-8444-444444444444', 'b0000000-0000-4000-8000-000000000008', 4, 'Dense but rewarding. Lost a star for the last third.'),
  ('11111111-1111-4111-8111-111111111111', 'b0000000-0000-4000-8000-000000000006', 5, 'Comfort read. Bilbo forever.')
on conflict (user_id, book_id) do nothing;
insert into public.bookshelf_items (user_id, book_id, status) values
  ('22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000010', 'reading'),
  ('44444444-4444-4444-8444-444444444444', 'b0000000-0000-4000-8000-000000000008', 'read'),
  ('33333333-3333-4333-8333-333333333333', 'b0000000-0000-4000-8000-000000000004', 'want_to_read')
on conflict do nothing;
insert into public.reading_progress (user_id, book_id, current_page, total_pages, visibility) values
  ('22222222-2222-4222-8222-222222222222', 'b0000000-0000-4000-8000-000000000010', 120, 400, 'friends')
on conflict do nothing;

-- ---------- one example report
insert into public.reports (reporter_id, reported_user_id, post_id, reason, status) values
  ('22222222-2222-4222-8222-222222222222', '44444444-4444-4444-8444-444444444444', 'd0000000-0000-4000-8000-000000000005',
   'Example report created by the seed script.', 'open');
