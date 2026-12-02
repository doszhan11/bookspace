# BookSpace

BookSpace is a social web platform for readers: keep a bookshelf, track reading progress,
share posts and reviews, make friends, chat privately and run book clubs.

Team project for **IT Project Management (PjM 101)**, KBTU, Group 10.

| Role | Member |
| --- | --- |
| Project Manager / Product Owner / Scrum Master | Kanat Aliya |
| UX | Beisembaiuly Gabiden |
| Developer | Tuimebayev Doszhan |
| QA | Mustafa Bekadil |

## Stack

- **Frontend:** React 19 + Vite + TypeScript, React Router, Tailwind CSS
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security, Storage)
- **Book data:** Google Books API, with Open Library as the fallback
- **Hosting:** Vercel (frontend), Supabase cloud (database), GitHub (source)

Interface language: English. Responsive layout for desktop and mobile web (no native apps).

## Data model

![BookSpace ERD](docs/erd.png)

`USERS` from the ERD is `auth.users` + `public.profiles` (a profile row is created by a trigger on sign-up).
All other tables live in `public`, every table has RLS enabled. Migrations are in
[`supabase/migrations`](supabase/migrations):

| Migration | Contents |
| --- | --- |
| `..._schema.sql` | 21 tables, FK indexes, check constraints, `updated_at` / counter / ownership triggers, `are_friends()` and other helpers |
| `..._rls.sql` | RLS policies for every table |
| `..._storage.sql` | `avatars` storage bucket with owner-only write policies |
| `..._private_helpers.sql` | moves policy helpers to a non-API `private` schema (Supabase security advisor fix) |

Privacy rules (enforced in the database, not only in the UI):

- `posts.visibility`, `reading_progress.visibility`: `public` - everyone signed in, `friends` - owner and accepted friends (`private.are_friends(a, b)`), `private` - owner only.
- `profiles.activity_visibility` applies the same rule to the bookshelf.
- Chat: only conversation members read and write; a direct conversation is created through `get_or_create_direct_conversation(other_user)` which refuses non-friends.
- Clubs: public clubs are visible to all, private clubs to members; only members post in discussions; owner / mod manage the club.
- Reports: any signed-in user can file one, only the reporter can read it.
- Books: readable by all signed-in users, inserted by the client as an API cache, never updated from the client.

## Features (user stories from TSIS 6)

| ID | Feature | Where |
| --- | --- | --- |
| US-01 | Register / log in with email + password, duplicate email error, protected routes redirect to `/login` | `/signup`, `/login` |
| US-02 | Profile: display name, username, bio, avatar (Supabase Storage), other users' profiles | `/u/:username`, `/profile/edit` |
| US-03 | Book search via Google Books (fallback Open Library), default cover, "No books found", books cached in `books` by `external_id` | `/search`, `/books/:id` |
| US-04 | Bookshelf with Want to Read / Reading / Read, status change without duplicates, removal | `/bookshelf`, book page |
| US-05 | Reading progress: current page, `160 / 320 (50%)`, per-entry visibility | book page, bookshelf |
| US-06 | Friends: send, accept, reject, block, cancel; friends list and incoming requests | `/friends`, profile |
| US-07 | Posts linked to a book with visibility; home feed = own + friends + public | `/` |
| US-08 | Likes and comments on posts (counters kept by triggers) | feed, profile, book page |
| US-09 | Reviews with 1-5 rating, one per user per book (new replaces old), average rating, likes and comments on reviews | book page |
| US-10 | Private text messages between friends, conversation list, read receipts (`read_at`), refresh every 5 s | `/messages` |
| US-11 | Book-themed profile: with a current book and "show current book" on, the profile header uses the book's `profile_theme` colour or a colour derived from the cover | profile, `/profile/edit` |
| US-12 | Book clubs with badges: create, join / leave, owner / mod / member roles, discussions per book, messages | `/clubs`, `/clubs/:id`, discussion page |
| - | Report button on posts, comments, reviews and profiles | everywhere |
| - | Settings: who can see my bookshelf and activity | `/settings` |

## Running locally

```bash
git clone https://github.com/<your-github-user>/bookspace.git
cd bookspace
npm install
cp .env.example .env.local   # fill in the two values below
npm run dev                  # http://localhost:5173
```

Environment variables (`.env.local`, never committed):

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL (Project Settings -> API) |
| `VITE_SUPABASE_ANON_KEY` | the anon / publishable key. The `service_role` key is never used in the frontend |

Other scripts: `npm run build` (type-check + production build to `dist/`), `npm run preview`, `npm run lint`.

### Database setup for a new Supabase project

1. `supabase link --project-ref <ref>` then `supabase db push` (applies `supabase/migrations`), or paste the migrations into the SQL editor in order.
2. Optional demo data: run [`supabase/seed.sql`](supabase/seed.sql).
3. Auth: `supabase config push` applies `supabase/config.toml` (email confirmation off for the MVP, site URL). You can also set these in Authentication -> Providers -> Email.
4. RLS checks: run [`supabase/tests/rls_scenarios.sql`](supabase/tests/rls_scenarios.sql) after the seed; every row must have `pass = true` (33 scenarios, see [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md)).

## Test accounts (seed data)

Password for all: `Password123!`

| Email | Username | Notes |
| --- | --- | --- |
| alice@bookspace.test | alice | friends with bob and carol, owner of "Classics Club", current book 1984 with a theme |
| bob@bookspace.test | bob | friends with alice, pending request to carol, owner of private "Secret Readers" |
| carol@bookspace.test | carol | friends with alice, mod of "Classics Club" |
| dave@bookspace.test | dave | no friends - use as the "stranger" when checking privacy |

## Deploying to Vercel

`vercel.json` already contains the SPA rewrite and build settings.

1. Push the repository to GitHub.
2. In Vercel: **Add New Project -> Import** the `bookspace` repository (framework preset: Vite).
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Production + Preview).
4. Deploy. Then add the Vercel URL to Supabase -> Authentication -> URL Configuration (Site URL / Redirect URLs).

Or from the terminal: `npm i -g vercel && vercel --prod` and set the two variables when prompted.

## Project structure

```
src/
  components/   shared UI (Layout, PostCard, ReviewCard, BookPicker, ShelfControls, ProgressEditor, ReportButton, ...)
  context/      AuthContext - session + profile
  lib/          supabase client, books API, friends helpers, theme colours, types
  pages/        one file per route
supabase/
  migrations/   schema, RLS, storage, private helpers
  seed.sql      demo data
  tests/        RLS scenario checks
docs/           ERD and test report
```

## Known limitations

- Messages and club discussions refresh on a timer rather than through Supabase Realtime (allowed by the grooming decision in TSIS 6).
- Leaked-password protection (HaveIBeenPwned check) is a Supabase Pro feature and stays off on the free plan.
- Google Books is rate limited without an API key; the app falls back to Open Library automatically.
