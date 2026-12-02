# BookSpace - verification report

Date: 2026-12-02. Environment: Supabase project `bookspace` (eu-central-1) with `seed.sql`, local Vite dev server, Chromium.

## Build

`npm run build` - TypeScript type-check and Vite production build pass with no errors.

## RLS scenarios (`supabase/tests/rls_scenarios.sql`)

Impersonated users: alice (owner), bob (friend of alice), carol (friend of alice), dave (stranger).

| # | Scenario | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| 1 | posts: friend sees alice public + friends-only | 2 | 2 | pass |
| 2 | posts: stranger sees only public | 1 | 1 | pass |
| 3 | posts: stranger cannot see carol's private post | 0 | 0 | pass |
| 4 | posts: owner sees own private post | 1 | 1 | pass |
| 5 | progress: friend sees public + friends-only | 2 | 2 | pass |
| 6 | progress: stranger sees only public | 1 | 1 | pass |
| 7 | progress: stranger cannot see bob's private progress | 0 | 0 | pass |
| 8 | shelf: friend sees friends-only shelf | 2 | 2 | pass |
| 9 | shelf: stranger cannot see friends-only shelf | 0 | 0 | pass |
| 10 | shelf: nobody sees a private shelf | 0 | 0 | pass |
| 11 | shelf: owner sees own private shelf | 1 | 1 | pass |
| 12 | profiles: stranger cannot update alice | 0 rows | 0 rows | pass |
| 13 | shelf: stranger cannot delete alice's items | 0 rows | 0 rows | pass |
| 14 | books: client cannot update | 0 rows | 0 rows | pass |
| 15 | chat: member reads messages | 3 | 3 | pass |
| 16 | chat: non-member sees nothing | 0 | 0 | pass |
| 17 | chat: non-member cannot write | denied | denied | pass |
| 18 | chat: stranger cannot open a dialog | denied | denied | pass |
| 19 | chat: friend can open a dialog | allowed | allowed | pass |
| 20 | clubs: non-member sees only the public club | 1 | 1 | pass |
| 21 | clubs: member sees the private club too | 2 | 2 | pass |
| 22 | clubs: non-member cannot post | denied | denied | pass |
| 23 | clubs: cannot self-join a private club | denied | denied | pass |
| 24 | clubs: non-member cannot rename | 0 rows | 0 rows | pass |
| 25 | clubs: mod can edit | 1 row | 1 row | pass |
| 26 | friends: requester cannot accept own request | denied | denied | pass |
| 27 | friends: cannot friend yourself | denied | denied | pass |
| 28 | reports: reporter sees own report | 1 | 1 | pass |
| 29 | reports: reported user sees nothing | 0 | 0 | pass |
| 30 | reviews: second review for the same book rejected | denied | denied | pass |
| 31 | likes: counter increments | 3 | 3 | pass |
| 32 | likes: counter decrements | 2 | 2 | pass |
| 33 | chat: recipient sets read_at, content stays frozen | unchanged | unchanged | pass |

33 / 33 passed.

## Acceptance scenarios (manual, browser)

| Story | Given / When / Then | Result |
| --- | --- | --- |
| US-01 | logged out, open `/bookshelf` -> redirected to `/login` | pass |
| US-01 | log in as alice -> home feed with "Hello, Alice Reader" | pass |
| US-01 | sign up with an existing email -> "Email is already registered." | pass |
| US-03 | search "Abai" -> list with title, author, cover; missing covers show the default cover; Google Books 429 falls back to Open Library | pass |
| US-04 / US-05 | 1984 on the Reading shelf, page 164 of 328 -> "164 / 328 (50%)" on book page and shelf | pass |
| US-09 | 1984 has two reviews (5 and 4) -> average 4.5 shown on the book page | pass |
| US-10 | alice opens chat with bob -> three seeded messages, own messages marked read | pass |
| US-11 | alice has current book 1984 with a theme -> profile header uses the theme colour and shows "Currently reading" | pass |
| US-12 | Classics Club page shows badge, 3 members with roles, discussion list; owner sees Make mod / Remove | pass |
| Mobile | 375 px viewport: bottom navigation, cards stack vertically | pass |

## Supabase advisors

- Security: 2 warnings left, both intentional - `get_or_create_direct_conversation` is the one RPC signed-in users call, and leaked-password protection needs the Pro plan.
- Performance: only "unused index" notices on a fresh database.
