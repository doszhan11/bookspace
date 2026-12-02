# BookSpace: техническая документация

Полное описание того, как устроен сайт: архитектура, фронтенд, бэкенд на Supabase, база данных
(каждая таблица, функция, триггер и RLS-политика) и то, как работает каждая функция сайта.
Документ дополняет [README.md](../README.md) (запуск, тестовые аккаунты, user stories) и
[TEST_REPORT.md](TEST_REPORT.md) (результаты проверок).

Содержание:

1. [Обзор и архитектура](#1-обзор-и-архитектура)
2. [Фронтенд](#2-фронтенд)
3. [Бэкенд Supabase](#3-бэкенд-supabase)
4. [База данных: таблицы](#4-база-данных-таблицы)
5. [Функции и триггеры базы](#5-функции-и-триггеры-базы)
6. [RLS-политики](#6-rls-политики-кто-что-видит)
7. [Как работает каждая функция сайта](#7-как-работает-каждая-функция-сайта)
8. [Внешние API и импорт текстов](#8-внешние-api-и-импорт-текстов)
9. [Деплой, окружение, запуск из VS Code](#9-деплой-окружение-и-запуск)
10. [Тестирование и безопасность](#10-тестирование-и-безопасность)

---

## 1. Обзор и архитектура

BookSpace - одностраничное приложение (SPA) без собственного сервера. Вся логика делится на две части:

- **Фронтенд** (React + TypeScript, собирается Vite) работает в браузере и обращается к Supabase напрямую
  через библиотеку `@supabase/supabase-js`. Хостится на Vercel как статические файлы.
- **Бэкенд** - это управляемый Supabase: PostgreSQL с Row Level Security (RLS), Supabase Auth (email + Google),
  автоматический REST API PostgREST поверх таблиц, RPC-функции и Storage для аватаров.

Правила доступа живут в базе данных (политики RLS, триггеры, check-ограничения), а не в интерфейсе.
Браузер получает только публичный `anon`-ключ; что именно пользователь может прочитать или изменить,
решает Postgres по его JWT. Поэтому даже прямые запросы к API в обход интерфейса не дают больше прав.

```
 Браузер (React SPA, Vercel)
   |  supabase-js (HTTPS, JWT пользователя)
   v
 Supabase project "bookspace" (eu-central-1)
   |- Auth        email+пароль, Google OAuth, JWT на 1 час
   |- PostgREST   /rest/v1/<таблица>  -> таблицы public.* под RLS
   |- RPC         /rest/v1/rpc/<функция> -> get_or_create_direct_conversation, set_book_text_language
   |- Storage     bucket avatars (публичное чтение, запись в свою папку)
   `- Postgres    24 таблицы, 25 функций, триггеры, схема private для помощников

 Внешние сервисы (вызываются из браузера):
   Google Books API -> Open Library (поиск книг), Amazon / Open Library (обложки по ISBN)

 Офлайн-инструменты разработчика:
   scripts/import_texts.py -> Project Gutenberg, Wikisource -> SQL -> supabase db query
```

Ключевые решения:

| Решение | Почему |
| --- | --- |
| Нет собственного бэкенда | Учебный проект на 4 человека: Supabase даёт auth, API и базу из коробки, а безопасность задаётся декларативно через RLS. |
| Проверки в базе, а не в React | Интерфейс можно обойти (curl с anon-ключом), политики RLS обойти нельзя. |
| Счётчики лайков и комментариев хранятся в колонках | Чтобы лента не делала `count(*)` на каждый пост; значения поддерживают триггеры. |
| Вспомогательные функции в схеме `private` | PostgREST показывает только `public`, так что `are_friends` и т. п. не доступны как RPC. |
| Книги кэшируются в `books` при первом открытии | Чтобы полка, посты и рецензии ссылались на стабильный `uuid`, а не на внешний id. |
| Текст книг хранится страницами по ~1800 символов | Страница - одна строка `book_pages`, её можно отдать одним запросом и к ней привязать заметки и закладки. |

---

## 2. Фронтенд

### 2.1 Стек и структура

| Технология | Версия | Роль |
| --- | --- | --- |
| React | 19 | Компоненты, хуки |
| TypeScript | 7 | Типы для строк таблиц (`src/lib/types.ts`) |
| Vite | 8 | Dev-сервер, сборка в `dist/` |
| Tailwind CSS | 4 | Стили (утилиты + классы `card`, `btn-primary`, `input`, `label` из `index.css`) |
| React Router | 7 | Маршруты, `useParams`, `useSearchParams` |
| @supabase/supabase-js | 2 | Auth, запросы к таблицам, RPC, Storage |
| oxlint | 1 | Линтер (`npm run lint`) |

```
src/
  main.tsx            точка входа: BrowserRouter > I18nProvider > AuthProvider > App
  App.tsx             все маршруты
  index.css           Tailwind и общие классы
  context/AuthContext.tsx   сессия, профиль, signOut
  i18n/               index.tsx (провайдер, useT), en.ts, ru.ts, kk.ts
  lib/
    supabase.ts       createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)
    types.ts          типы строк всех таблиц
    books.ts          Google Books / Open Library, ensureBook, обложки по ISBN, averageRating
    posts.ts          fetchPosts (лента + лайки текущего пользователя)
    friends.ts        getFriendship, friendState, send/accept/reject/remove/block
    reader.ts         fetchPage, fetchHeadings, fetchReadableBooks, splitIntoPages, uploadBookText
    theme.ts          цвет темы профиля из обложки или из строки
    format.ts         даты, "n минут назад", displayName, useFormat
  components/         Layout, ProtectedRoute, AuthShell, GoogleButton, LangSwitcher, Avatar,
                      BookCover, BookPicker, ShelfControls, ProgressEditor, VisibilitySelect,
                      PostCard, ReviewCard, StarRating, ReportButton, TextUpload, BadgeIcon, Spinner, Alert
  pages/              по одному файлу на маршрут (см. таблицу ниже)
```

### 2.2 Маршруты (`src/App.tsx`)

| Путь | Страница | Доступ |
| --- | --- | --- |
| `/login`, `/signup` | LoginPage, SignupPage | все |
| `/read/:id` | ReaderPage | вход; без общего Layout (у читалки своя шапка) |
| `/` | HomePage (лента) | вход |
| `/search` | SearchPage | вход |
| `/books/:id` | BookPage | вход |
| `/bookshelf` | BookshelfPage | вход |
| `/profile` → `/profile/edit` | EditProfilePage | вход |
| `/u/:username` | ProfilePage | вход |
| `/friends` | FriendsPage | вход |
| `/messages`, `/messages/:conversationId` | MessagesPage | вход |
| `/clubs`, `/clubs/:id`, `/clubs/:id/discussions/:discussionId` | ClubsPage, ClubPage, DiscussionPage | вход |
| `/settings` | SettingsPage | вход |
| `*` | NotFoundPage | вход |

`ProtectedRoute` берёт `user` и `loading` из AuthContext: пока сессия загружается - показывает спиннер,
без пользователя делает `<Navigate to="/login">` и запоминает исходный путь в `state.from`.
`Layout` рисует шапку (логотип, навигация, аватар, переключатель языка, выход) и нижнюю навигацию
на мобильной ширине, внутри - `<Outlet>`.

### 2.3 AuthContext

`AuthProvider` хранит `session`, `profile`, `loading`:

1. При монтировании вызывает `supabase.auth.getSession()`, затем читает строку `profiles` по `user.id`.
2. Подписывается на `supabase.auth.onAuthStateChange`: при входе/выходе/обновлении токена обновляет сессию и
   перечитывает профиль (через `setTimeout(…, 0)`, чтобы запрос не шёл внутри колбэка auth).
3. Отдаёт `refreshProfile()` (после редактирования профиля) и `signOut()`.

Сессия хранится самим supabase-js в `localStorage` (ключ `sb-<ref>-auth-token`), JWT живёт 1 час и
обновляется автоматически по refresh-токену.

### 2.4 Интернационализация

`I18nProvider` выбирает язык: сохранённый в `localStorage` (`bookspace.lang`), иначе по
`navigator.language` (`kk` → казахский, `ru` → русский, иначе английский). `useT()` возвращает `t(key, vars)`:
строка берётся из словаря текущего языка, при отсутствии - из английского, плейсхолдеры `{n}` подставляются.
Словари `en.ts`, `ru.ts`, `kk.ts` имеют одинаковый набор ключей (тип `TranslationKey` выводится из `en`).
Даты форматируются через `useFormat()`; для казахского используется числовой формат `ru-RU`, потому что
не во всех браузерах есть названия месяцев на казахском.

### 2.5 Общий шаблон страницы

Каждая страница устроена одинаково:

1. `useParams()` / `useSearchParams()` для входных данных, `useAuth()` для пользователя.
2. `useEffect` с флагом `active` загружает данные параллельно через `Promise.all` и кладёт их в `useState`.
   Флаг защищает от записи состояния после размонтирования.
3. Состояние `undefined` = загрузка (спиннер), `null` = не найдено, объект = данные.
4. Мутации вызывают `supabase.from(...).insert/update/delete`, при успехе обновляют локальное состояние,
   при ошибке показывают `Alert`. Ошибки RLS приходят как обычные ошибки PostgREST.

---

## 3. Бэкенд Supabase

### 3.1 Проект

Проект `bookspace` (регион eu-central-1). Конфигурация для CLI - в `supabase/config.toml`.
Важные параметры:

| Параметр | Значение | Смысл |
| --- | --- | --- |
| `auth.site_url` | `https://bookspace-juz-41.vercel.app` | куда возвращаться после OAuth |
| `auth.additional_redirect_urls` | localhost:5173, 127.0.0.1:5173, домены Vercel | разрешённые redirect-адреса |
| `auth.jwt_expiry` | 3600 | токен на 1 час |
| `auth.minimum_password_length` | 8 | минимум пароля |
| `auth.email.enable_confirmations` | false | регистрация без подтверждения письма (учебный проект) |
| `db.migrations.enabled` / `db.seed.enabled` | true | `supabase db push` и `seed.sql` |

### 3.2 Auth

- **Email + пароль.** `SignupPage` сначала проверяет, что username свободен (`select id from profiles where username = …`),
  затем вызывает `supabase.auth.signUp({ email, password, options: { data: { username, display_name } } })`.
  Метаданные попадают в `auth.users.raw_user_meta_data`, и триггер `on_auth_user_created` создаёт строку `profiles`.
  `LoginPage` вызывает `signInWithPassword`.
- **Google.** `GoogleButton` вызывает `signInWithOAuth({ provider: 'google', redirectTo: origin + '/', skipBrowserRedirect: true })`,
  делает пробный `fetch` полученного URL (если провайдер выключен, Supabase отвечает 400 и показывается понятная ошибка),
  затем переходит по URL. После возврата supabase-js сам разбирает токены из URL. Профиль создаёт тот же триггер:
  имя берётся из `full_name`/`name`, аватар из `avatar_url`/`picture`.
- **Выход.** `supabase.auth.signOut()` в `AuthContext.signOut`.

### 3.3 PostgREST (таблицы)

Все запросы вида `supabase.from('posts').select('*, author:profiles(…)')` превращаются в HTTP-запросы
`GET /rest/v1/posts?select=…` с заголовком `Authorization: Bearer <JWT>`. PostgREST выполняет SQL от роли
`authenticated` с `auth.uid()` из токена, и Postgres применяет политики RLS. Вложенные выборки
(`author:profiles(...)`, `book:books(...)`, `members:club_members(count)`) используют внешние ключи
и тоже фильтруются RLS соответствующих таблиц.

### 3.4 RPC (функции, которые можно вызвать с клиента)

| Функция | Кто может | Что делает |
| --- | --- | --- |
| `get_or_create_direct_conversation(other_user uuid) → uuid` | authenticated | Проверяет, что вызывающий вошёл, не пишет сам себе и дружит с `other_user`; находит существующий диалог или создаёт `conversations` + две строки `conversation_members`. |
| `set_book_text_language(p_book_id uuid, p_language text)` | authenticated | Разрешена только тому, у кого есть страницы `book_pages` этой книги с `created_by = auth.uid()`; ставит `books.text_language` и `text_source = 'Uploaded by @username'`. |

Все остальные функции (`are_friends`, `can_view`, `is_club_member`, триггерные функции) либо лежат в схеме
`private`, либо у них отозван `execute` для `anon`/`authenticated`, так что как RPC они недоступны.

### 3.5 Storage

Bucket `avatars`: публичный на чтение, лимит 2 МБ, типы png/jpeg/webp/gif. Файлы лежат по пути
`<user_id>/<timestamp>.<ext>`. Политики на `storage.objects`: читать может любой (`avatars_public_read`),
вставлять/обновлять/удалять - только когда первая папка пути равна `auth.uid()`
(`(storage.foldername(name))[1] = auth.uid()::text`). `EditProfilePage` после загрузки берёт
`getPublicUrl(path)` и сохраняет его в `profiles.avatar_url`.

### 3.6 Миграции

Схема хранится в `supabase/migrations/*.sql` и применяется командой `supabase db push --linked`
(транзакционно: либо вся миграция, либо ничего).

| Файл | Содержимое |
| --- | --- |
| `20261202074210_schema.sql` | 21 таблица, индексы, check-ограничения, функции и триггеры |
| `20261202074255_rls.sql` | включение RLS и политики для всех таблиц |
| `20261202074310_storage.sql` | bucket `avatars` и политики storage |
| `20261202074636_private_helpers.sql` | перенос помощников в схему `private`, отзыв `execute` у триггерных функций |
| `20261202091006_profile_from_oauth.sql` | `handle_new_user` берёт имя и аватар из данных Google |
| `20261202180000_reader.sql` | `book_pages`, `reading_notes`, `bookmarks`, колонки `books.text_*`, триггеры счётчика страниц, RLS |
| `20261202183000_reader_meta.sql` | RPC `set_book_text_language` |
| `20261203090000_notes_highlight.sql` | заметка может быть без текста, если есть цитата |

`supabase/seed.sql` создаёт 4 тестовых пользователя (alice, bob, carol, dave), 10 книг, полки, прогресс,
посты, лайки, комментарии, рецензии, чат alice-bob, два клуба и одну жалобу.

---

## 4. База данных: таблицы

Все таблицы в схеме `public`, первичные ключи `uuid default gen_random_uuid()`, время в `timestamptz`.
ERD: [docs/erd.png](erd.png). Ниже - каждая таблица с колонками и правилами.

### 4.1 Книги и темы

**books** - кэш внешних каталогов и носитель текста для читалки.

| Колонка | Тип | Правила |
| --- | --- | --- |
| id | uuid | PK |
| title | text | 1…500 символов |
| author, description, cover_url, genre | text | |
| isbn | text | unique |
| page_count | integer | null или ≥ 0 |
| external_id | text | unique; `gb:<id>` (Google Books), `ol:<key>` (Open Library), `seed:…`, `pd:…` |
| created_at | timestamptz | |
| text_pages | integer | ≥ 0, сколько страниц текста загружено (поддерживается триггером) |
| text_language | text | null / kk / ru / en |
| text_source | text | «Project Gutenberg», «Wikisource», «Uploaded by @user» |

Индексы: `lower(title)`, `lower(author)`, частичный `books_readable_idx (title) where text_pages > 0`.

**profile_themes** - тема профиля, привязанная к книге (US-11): `book_id → books (cascade)`,
`background_image_url`, `color_scheme` (hex), `is_visible`, `created_at`. Индекс по `book_id`.

### 4.2 Пользователи и друзья

**profiles** - публичная часть пользователя, `id` = `auth.users.id` (cascade).

| Колонка | Правила |
| --- | --- |
| username | unique, `^[a-z0-9_]{3,30}$` |
| display_name | ≤ 80 |
| bio | ≤ 500 |
| avatar_url | ссылка в Storage или на картинку Google |
| current_book_id | → books (set null) |
| active_theme_id | → profile_themes (set null) |
| activity_visibility | public / friends / private (видимость полки) |
| show_current_book | boolean, default true |
| created_at, updated_at | триггер `profiles_set_updated_at` |

**friendships** - одна строка на пару пользователей независимо от направления.

| Колонка | Правила |
| --- | --- |
| requester_id, addressee_id | → profiles (cascade); `friendships_not_self`: не равны |
| status | pending / accepted / rejected / blocked |
| created_at, updated_at | триггер `set_updated_at` |

Уникальный индекс `friendships_pair_unique_idx (least(requester, addressee), greatest(…))` запрещает
вторую строку для той же пары. Триггер `friendships_validate_update` охраняет переходы статусов (раздел 5).

### 4.3 Полка и прогресс

**bookshelf_items**: `user_id`, `book_id`, `status` (want_to_read / reading / read), `added_at`, `updated_at`;
`unique (user_id, book_id)`.

**reading_progress**: `user_id`, `book_id`, `current_page ≥ 0`, `total_pages > 0`,
`percentage numeric(5,2)` - вычисляемая колонка `round(least(current_page,total_pages)*100/total_pages, 2)`,
`visibility` (public / friends / private), `updated_at`; `unique (user_id, book_id)`;
check `current_page <= total_pages`.

### 4.4 Посты, лайки, комментарии

**posts**: `user_id`, `book_id` (→ books, set null), `content` 1…5000, `visibility`, `likes_count`,
`comments_count`, `created_at`, `updated_at`. Индексы по `user_id`, `book_id`, `created_at desc`.

**post_likes**: `post_id`, `user_id`, `created_at`; `unique (user_id, post_id)`.
Триггер `post_likes_counter` держит `posts.likes_count`.

**comments**: `post_id`, `user_id`, `content` 1…2000, `created_at`, `updated_at`.
Триггер `comments_counter` держит `posts.comments_count`.

### 4.5 Рецензии

**reviews**: `user_id`, `book_id`, `rating` 1…5, `review_text` ≤ 5000, `likes_count`, `comments_count`,
`created_at`, `updated_at`; `unique (user_id, book_id)` - одна рецензия на книгу от пользователя.

**review_likes** (`unique (user_id, review_id)`) и **review_comments** (`content` 1…2000) с триггерами
счётчиков `review_likes_counter`, `review_comments_counter`.

### 4.6 Личные сообщения

**conversations**: `type` (только `direct`), `created_at`, `updated_at` (обновляется триггером при новом сообщении).

**conversation_members**: `conversation_id`, `user_id`, `joined_at`; `unique (conversation_id, user_id)`.

**private_messages**: `conversation_id`, `sender_id`, `content` 1…5000, `created_at`, `read_at` (null = не прочитано).
Индекс `(conversation_id, created_at)`.

### 4.7 Клубы

**badges**: `name` 1…50, `image_url`, `description` ≤ 300.

**book_clubs**: `owner_id`, `badge_id` (set null), `name` 1…100, `visibility` (public / private), `created_at`, `updated_at`.

**club_members**: `club_id`, `user_id`, `role` (owner / mod / member), `joined_at`; `unique (club_id, user_id)`.

**club_discussions**: `club_id`, `created_by`, `book_id` (set null), `title` 1…200, `created_at`.

**club_messages**: `discussion_id`, `user_id`, `content` 1…5000, `created_at`. Индекс `(discussion_id, created_at)`.

### 4.8 Жалобы

**reports**: `reporter_id`, `reported_user_id`, `post_id`, `comment_id`, `review_id` (все → cascade),
`reason` 1…1000, `status` (open / reviewed / resolved), `created_at`.
Check `reports_has_target`: хотя бы одна из целей не null.

### 4.9 Читалка

**book_pages** - текст книги по страницам.

| Колонка | Правила |
| --- | --- |
| book_id | → books (cascade) |
| page_number | ≥ 1; `unique (book_id, page_number)` |
| content | 1…20000 символов, абзацы разделены пустой строкой |
| heading | ≤ 200, заголовок главы, которая начинается на этой странице (для оглавления) |
| created_by | → profiles (set null); null = текст загружен скриптом из общественного достояния |

**reading_notes** - заметки пользователя: `user_id`, `book_id`, `page_number ≥ 1`, `quote` ≤ 2000
(выделенный фрагмент), `content` ≤ 5000 (может быть пустым, если есть `quote`), `color` (amber / green / blue / pink),
`created_at`, `updated_at`. Индекс `(user_id, book_id, page_number)`.

**bookmarks**: `user_id`, `book_id`, `page_number`, `label` ≤ 200; `unique (user_id, book_id, page_number)`.

---

## 5. Функции и триггеры базы

### 5.1 Общие

| Функция | Где используется | Что делает |
| --- | --- | --- |
| `set_updated_at()` | триггеры `*_set_updated_at` before update на profiles, friendships, bookshelf_items, reading_progress, posts, comments, reviews, book_clubs, reading_notes | `new.updated_at := now()` |
| `adjust_counter()` | триггеры after insert/delete на post_likes, comments, review_likes, review_comments | Принимает аргументы (`target_table`, `counter_col`, `fk_col`); при insert прибавляет 1, при delete отнимает 1 к счётчику родительской строки, не опускаясь ниже 0 (`greatest(x + delta, 0)`). Security definer, потому что лайкующий не имеет права `update` на чужой пост. |
| `handle_new_user()` | `on_auth_user_created` after insert на `auth.users` | Строит username: из метаданных или из части email до `@`; приводит к нижнему регистру, недопустимые символы → `_`, короче 3 символов → префикс `reader_`, обрезает до 24, при занятости добавляет цифру. `display_name` - из `display_name` / `full_name` / `name` / email, `avatar_url` - из `avatar_url` / `picture`. Вставляет строку `profiles`. |

### 5.2 Друзья и видимость (схема `private`)

| Функция | Что делает |
| --- | --- |
| `are_friends(a, b)` | есть строка friendships со статусом `accepted` между a и b в любом направлении |
| `is_blocked(a, b)` | есть строка со статусом `blocked` между a и b |
| `can_view(owner, visibility)` | владелец → true; если между владельцем и текущим пользователем блокировка → false; `public` → true; `friends` → `are_friends(owner, auth.uid())`; иначе false |
| `can_view_activity(owner)` | `can_view(owner, profiles.activity_visibility владельца)` - для полки |

Все `stable security definer` с `set search_path = ''`, чтобы RLS-политики могли читать `friendships`
независимо от политик на самой `friendships`.

**Триггер `friendships_validate_update`** (`validate_friendship_update()`, before update):

1. Принять или отклонить (`pending → accepted/rejected`) может только `addressee_id`; иначе исключение.
2. При блокировке (`→ blocked`) строка разворачивается так, чтобы `requester_id` стал тем, кто блокирует.
3. Строку со статусом `blocked` может менять только `requester_id` (тот, кто заблокировал).

### 5.3 Чат

| Функция / триггер | Что делает |
| --- | --- |
| `is_conversation_member(conv, uid)` | участник ли пользователь диалога (для политик) |
| `get_or_create_direct_conversation(other_user)` | RPC, см. раздел 3.4 |
| `touch_conversation()` → `private_messages_touch_conversation` after insert | `conversations.updated_at = now()`, чтобы список диалогов сортировался по последнему сообщению |
| `protect_message_update()` → `private_messages_protect_update` before update | возвращает `content`, `sender_id`, `conversation_id`, `created_at` к старым значениям: изменить можно только `read_at` |

### 5.4 Клубы

| Функция / триггер | Что делает |
| --- | --- |
| `club_role(club, uid)` | роль пользователя в клубе или null |
| `is_club_member`, `is_club_owner_or_mod` | обёртки над `club_role` |
| `is_club_visible(club)` | клуб публичный или пользователь в нём состоит |
| `handle_new_club()` → `on_book_club_created` after insert | создатель клуба получает строку `club_members` с ролью `owner` |
| `protect_club_owner()` → `book_clubs_protect_owner` before update | `owner_id` нельзя изменить через API |

### 5.5 Читалка

| Функция / триггер | Что делает |
| --- | --- |
| `refresh_text_pages_after_insert()` → `book_pages_count_insert` (after insert, for each statement, `referencing new table as ins`) | пересчитывает `books.text_pages = count(*)` для книг из вставленных строк |
| `refresh_text_pages_after_delete()` → `book_pages_count_delete` (`referencing old table as del`) | то же для удалённых |
| `set_book_text_language(p_book_id, p_language)` | RPC, см. раздел 3.4 |

Триггеры срабатывают один раз на весь `insert` из 100 строк, а не 100 раз - поэтому они statement-level
с transition tables. Insert и delete разделены на две функции, потому что Postgres не позволяет объявить
`old table` на insert-триггере.

---

## 6. RLS-политики: кто что видит

На всех 24 таблицах включён RLS; роль `anon` не имеет ни одной политики, то есть без входа API не отдаёт ничего.
Везде `to authenticated`, `auth.uid()` берётся через `(select auth.uid())` (один раз на запрос).

| Таблица | select | insert | update | delete |
| --- | --- | --- | --- | --- |
| books | все | все (кэш внешнего API) | нет | нет |
| profile_themes | все | все | нет | нет |
| profiles | все | только своя строка | только своя | нет |
| friendships | requester; addressee, если статус не `blocked` (заблокированный не видит блокировку) | requester = я, статус pending или blocked, нет блокировки между нами | те же, кто видит; триггер проверяет переходы | те же, кто видит |
| bookshelf_items | `can_view_activity(user_id)` | своя | своя | своя |
| reading_progress | `can_view(user_id, visibility)` | своя | своя | своя |
| posts | `can_view(user_id, visibility)` | свой | свой | свой |
| post_likes | если виден пост | свой и пост виден | нет | свой |
| comments | если виден пост | свой и пост виден | свой | свой |
| reviews | все | своя | своя | своя |
| review_likes | все | свой | нет | свой |
| review_comments | все | свой | свой | свой |
| conversations | участник | нет (только через RPC) | нет | нет |
| conversation_members | участник | нет (только через RPC) | нет | нет |
| private_messages | участник | отправитель = я и я участник | участник и не отправитель (пометить прочитанным) | нет |
| badges | все | все | нет | нет |
| book_clubs | публичный или участник | owner = я | owner / mod | только owner |
| club_members | клуб виден | сам в публичный клуб как member, либо owner/mod добавляет member/mod | owner/mod меняет роли, кроме строки owner, и не на owner | выйти самому или быть удалённым owner/mod; строку owner удалить нельзя |
| club_discussions | клуб виден | автор = я и я участник | автор или owner/mod | автор или owner/mod |
| club_messages | обсуждение видно | автор = я и участник клуба | нет | автор или owner/mod |
| reports | только автор жалобы | reporter = я | нет | нет |
| book_pages | все | `created_by = я` и у книги нет страниц от кого-то другого (`created_by is distinct from auth.uid()`, поэтому к текстам со скрипта, где `created_by` null, дописать нельзя) | нет | только `created_by = я` |
| reading_notes | свои | свои | свои | свои |
| bookmarks | свои | свои | нет | свои |

Политики лежат в `20261202074255_rls.sql` и `20261202180000_reader.sql`; проверяются 42 сценариями
из `supabase/tests/rls_scenarios.sql` (раздел 10).

---

## 7. Как работает каждая функция сайта

Для каждой функции: страница и компоненты, какие запросы идут в Supabase, что проверяет база.

### US-01. Регистрация и вход

1. **Регистрация** (`SignupPage`): проверка username по regex и занятости → `auth.signUp` с метаданными →
   триггер `handle_new_user` создаёт `profiles` → если Supabase вернул сессию, переход на `/`.
   Повторный email: Supabase отвечает ошибкой `already registered` (или пользователем без `identities`),
   показывается «Email уже зарегистрирован».
2. **Вход** (`LoginPage`): `auth.signInWithPassword`, затем `navigate(state.from ?? '/')`.
3. **Google** (`GoogleButton`): OAuth-редирект, см. 3.2.
4. **Защита страниц**: `ProtectedRoute` редиректит на `/login`.
5. **Выход**: кнопка в `Layout` → `signOut()`.

### US-02. Профиль

- `ProfilePage` (`/u/:username`): `profiles` по `username`; число друзей - `count` строк `friendships`
  со статусом accepted, где пользователь requester или addressee; состояние дружбы с текущим
  пользователем через `getFriendship`; вкладки «Посты» (`fetchPosts({ userId })`), «Полка»
  (`bookshelf_items` + `reading_progress` владельца - RLS сам скрывает приватные), «Рецензии».
  Кнопки «Добавить в друзья / Принять / Написать / Заблокировать / Пожаловаться».
- `EditProfilePage` (`/profile/edit`): редактирование `display_name`, `username`, `bio`, аватара
  (Storage, см. 3.5), текущей книги (`BookPicker`), темы (US-11), `show_current_book`. Сохранение -
  один `update profiles … where id = auth.uid()`; ошибка `23505` = username занят.
- `SettingsPage`: `activity_visibility` одним `update`, затем `refreshProfile()`.

### US-03. Поиск книг и страница книги

1. `SearchPage`: `searchBooks(query)` - сначала Google Books (`volumes?q=…&maxResults=20`), при ошибке или
   пустом ответе - Open Library (`search.json?q=…`). Результаты нормализуются в `ExternalBook`
   (`external_id`, `title`, `author`, `isbn`, `description`, `cover_url`, `genre`, `page_count`).
   Запрос сохраняется в URL (`?q=`), чтобы ссылка была воспроизводимой.
2. Обложка: `coverByIsbn` переводит ISBN-13 → ISBN-10 и строит ссылку на CDN Amazon
   (быстрее, чем Open Library). Без обложки `BookCover` рисует стандартную.
3. Клик по книге → `ensureBook(ext)`: ищет `books` по `external_id`, затем по `isbn`, иначе `insert`;
   при гонке (`23505`) перечитывает. Переход на `/books/<uuid>`.
4. `BookPage`: `books` по id, параллельно `bookshelf_items`, `reading_progress`, число заметок
   (`reading_notes` с `count: 'exact', head: true`), затем рецензии и посты о книге.
5. Без запроса `SearchPage` показывает раздел «Читать на BookSpace»: `fetchReadableBooks()` -
   `books where text_pages > 0 order by title limit 30`.

### US-04. Книжная полка

- `ShelfControls` на странице книги: три статуса; первое нажатие - `insert bookshelf_items`, смена -
  `update status`, «Убрать» - `delete`.
- `BookshelfPage`: `bookshelf_items` с вложенной `book:books(*)` и `reading_progress` пользователя;
  группировка по статусу, смена статуса и удаление прямо с полки, кнопка «Читать» при `text_pages > 0`.
- Чужая полка на `ProfilePage` видна по `profiles.activity_visibility` (политика `bookshelf_items_select`).

### US-05. Прогресс чтения

`ProgressEditor`: поля «текущая страница», «всего страниц», видимость. `current_page` ограничивается
`total_pages`; `insert` или `update reading_progress`. Процент вычисляет база (колонка `percentage`),
на странице книги и полке показывается `N / M (P%)` и полоска. Читалка пишет в ту же таблицу
(`total_pages = books.text_pages`), поэтому прогресс онлайн-чтения виден и на полке.

### US-06. Друзья

`FriendsPage`: одним запросом `friendships` с вложенными `requester:profiles(...)`, `addressee:profiles(...)`;
на клиенте делятся на «друзья» (accepted), «входящие» (pending, я addressee), «исходящие» (pending, я requester),
«заблокированные» (blocked, я requester). Поиск людей - `profiles` с `ilike` по username и display_name
(debounce 250 мс). Действия из `lib/friends.ts`:

| Действие | Запрос | Проверка в базе |
| --- | --- | --- |
| Отправить заявку | `insert {requester: я, addressee, status: pending}` | политика insert, нет блокировки, уникальность пары |
| Принять / отклонить | `update status` | триггер: только addressee |
| Отправить снова (после reject) | `update status = pending` | владелец строки |
| Удалить из друзей | `delete` | участник пары |
| Заблокировать | `update status = blocked` или `insert … blocked` | триггер разворачивает строку, заблокированный её не видит |

### US-07. Лента и посты

`HomePage`: приветствие, форма поста (`textarea`, `BookPicker` по своей полке, `VisibilitySelect`),
лента `fetchPosts(me)` - `posts` с `author` и `book`, `order created_at desc limit 50`, плюс один
запрос `post_likes` текущего пользователя для подсветки лайков. Что попадёт в ленту, решает
`posts_select` (свои + публичные + «только друзьям» от друзей, минус заблокировавшие). Публикация -
`insert posts … select(POST_SELECT)` и добавление в начало списка. В боковой панели - книги со статусом
`reading`, прогресс и число входящих заявок (`count`).

### US-08. Лайки и комментарии

`PostCard`: лайк - `insert`/`delete post_likes`, счётчик меняет триггер, интерфейс обновляет его
оптимистично. Комментарии подгружаются при раскрытии (`comments` с `author`), добавление - `insert`,
удаление своего - `delete`. Удалить пост может автор (каскадом уходят лайки и комментарии).
`ReviewCard` делает то же для рецензий (`review_likes`, `review_comments`).

### US-09. Рецензии и рейтинг

На `BookPage` форма «звёзды + текст» делает `upsert reviews` с `onConflict: 'user_id,book_id'` - вторая
рецензия того же пользователя заменяет первую. Средний рейтинг считается на клиенте
(`averageRating`, округление до 0.1) по всем рецензиям книги, которые видят все вошедшие.

### US-10. Личные сообщения

1. `MessagesPage` загружает `conversations` (RLS отдаёт только мои), `friendships` accepted
   (для списка «начать чат»), затем `conversation_members` с профилями и последние `private_messages`
   по всем диалогам - для превью и счётчика непрочитанных.
2. «Новый чат» → `rpc('get_or_create_direct_conversation', { other_user })` → переход на `/messages/<id>`.
   Тот же RPC вызывает кнопка «Написать» на профиле.
3. Открытый диалог: `private_messages where conversation_id order by created_at`; входящие без `read_at`
   помечаются `update read_at = now()` (триггер не даёт изменить что-либо ещё). Отправка - `insert`,
   триггер `touch_conversation` поднимает диалог наверх. Список обновляется по таймеру (без Realtime).

### US-11. Тема профиля по книге

`EditProfilePage`: при выборе текущей книги кнопка «Цвет с обложки» - `colorFromImage(cover_url)`
(canvas 8×8, усреднение, затемнение на 25 %), если CORS не пускает - `colorFromString(book.id)` (детерминированный HSL).
При сохранении ищется `profile_themes` с тем же `book_id` и `color_scheme`, иначе создаётся новая;
`profiles.active_theme_id` указывает на неё. `ProfilePage` красит шапку в `color_scheme`, текст -
`readableText(hex)` по яркости, и показывает блок «Сейчас читает», если `show_current_book`.

### US-12. Книжные клубы

- `ClubsPage`: `book_clubs` с `badge:badges(*)` и `members:club_members(count)` (приватные клубы RLS
  скрывает от не-участников) и список моих клубов. Создание: при заполненном бейдже сначала
  `insert badges`, затем `insert book_clubs {owner_id: я}`; триггер делает создателя owner.
- `ClubPage`: клуб, участники с профилями, обсуждения с книгой. Действия: вступить
  (`insert club_members role member` - только в публичный), выйти (`delete` своей строки),
  owner/mod: сменить роль (`update role`, не owner), удалить участника, переключить видимость,
  переименовать, owner: удалить клуб. Новое обсуждение - `insert club_discussions` с `BookPicker`.
- `DiscussionPage`: `club_discussions` с книгой и клубом, моя роль, сообщения `club_messages`
  (обновление по таймеру); отправка `insert`, удаление своего или любого для owner/mod.

### US-13. Читалка (чтение на сайте, заметки, закладки)

**Откуда берётся текст.** Либо скрипт `scripts/import_texts.py` (раздел 8) кладёт страницы с
`created_by = null`, либо пользователь на странице книги без текста загружает `.txt` через `TextUpload`:
`uploadBookText` режет текст на страницы `splitIntoPages` (те же правила, что в скрипте: абзацы по
пустой строке, заголовки глав по regex `chapter|part|глава|часть|тарау|бөлім|римские/арабские номера`
или КАПС до 8 слов, стихи - блоки из ≥ 3 коротких строк с сохранением переносов, цель 1800 символов,
абзац длиннее 2400 режется по предложениям), вставляет пачками по 100 строк, при ошибке удаляет уже
вставленные, затем вызывает `set_book_text_language`. Триггер считает `books.text_pages`.

**Открытие** (`ReaderPage`, `/read/:id`): загружаются книга, прогресс, строка полки, оглавление
(`fetchHeadings`: `page_number, heading where heading is not null`), заметки и закладки пользователя.
Стартовая страница: `?page=` из URL, иначе сохранённый `current_page` (если `total_pages` совпадает с
`text_pages`, то есть прогресс велся именно онлайн), иначе 1. Если книги нет на полке - `insert bookshelf_items status reading`.

**Листание.** Страница - `fetchPage(book_id, n)` (одна строка `book_pages`), кэш `Map` в `useRef`,
следующая страница подгружается заранее. Стрелки ←/→, PageUp/PageDown, свайп на телефоне (≥ 70 px без
выделения), слайдер и оглавление. Номер пишется в URL (`replace`), через 800 мс после остановки -
`saveProgress`: `update` или `insert reading_progress {current_page, total_pages: text_pages}`.
Настройки (тема light/sepia/dark, размер шрифта 16…24) - в `localStorage` `bookspace.reader`.

**Заметки и подсветка.** Выделение текста ловится по `mouseup`/`touchend` и событию `selectionchange`
(чтобы работали выделения клавиатурой и расширенные перетаскиванием); появляется кнопка «Заметка к выделенному».
Сохранение - `insert reading_notes {page_number, quote, content, color}`; текст необязателен, если есть цитата
(check `reading_notes_content_check`). При рендере страницы `renderHighlighted()` ищет каждую строку
цитаты в абзацах и заголовке главы и оборачивает совпадения в `<mark>` цвета заметки; клик по подсветке
открывает панель заметок и прокручивает к `note-<id>`. Заметки без цитаты показываются списком под текстом.
Редактирование - `update`, удаление - `delete` с подтверждением.

**Закладки.** Кнопка в шапке: `insert bookmarks {page_number, label: heading}` или `delete`; список в панели.
«Прочитано» на последней странице: `bookshelf_items status read` и прогресс = последней странице.

**Страница книги** показывает «Начать читать» / «Продолжить со страницы N», «Мои заметки (n)», число
страниц и источник текста.

### Жалобы

`ReportButton` рядом с постом, комментарием, рецензией и на профиле: `insert reports` с одной из целей
и `reported_user_id`; на свой контент кнопка не показывается. Автор видит только свои жалобы;
обработка (`status`) - вручную в панели Supabase.

---

## 8. Внешние API и импорт текстов

### 8.1 Каталоги книг

| Сервис | Запрос | Примечание |
| --- | --- | --- |
| Google Books | `https://www.googleapis.com/books/v1/volumes?q=<q>&maxResults=20&printType=books[&key=…]` | ключ `VITE_GOOGLE_BOOKS_API_KEY` необязателен; при 429 или пустом ответе - Open Library |
| Open Library | `https://openlibrary.org/search.json?q=<q>&limit=20&fields=…` | запасной источник |
| Обложки | `https://images-na.ssl-images-amazon.com/images/P/<ISBN10>.01.LZZZZZZZ.jpg`, иначе `covers.openlibrary.org/b/id/<cover_i>-M.jpg` | |

### 8.2 Скрипт `scripts/import_texts.py`

Python без зависимостей. Для каждого источника из списка `SOURCES`:

1. **Загрузка** с кэшем в `scripts/.cache` (ключ - sha1 URL), пауза 1 с между запросами, при 429 - 20 с, до 6 попыток.
   Project Gutenberg - через зеркало `gutenberg.pglaf.org/<путь>/<id>-0.txt`, обложка `pg<id>.cover.medium.jpg`;
   русские тексты - `ru.wikisource.org` (`action=parse&prop=text`), казахские стихи Абая - `wikisource.org`
   (страница автора → ссылки на 145 стихотворений); портреты - Wikimedia Commons.
2. **Очистка**: маркеры `*** START/END ***`, `_курсив_`, подписи `[Illustration]` (кроме содержащих заголовок главы),
   оглавление (блок из ≥ 3 строк-заголовков), служебный заголовок Викитеки, концевые примечания
   (`Примечания`, `Notes`, `Transcriber's Note`). `trim()` отрезает всё до первого настоящего заголовка главы
   в первой четверти текста.
3. **Абзацы**: заголовки по `HEADING_RE`, стихи по отступу/коротким строкам (`keep_lines`), `merge_verse`
   склеивает строки стихотворения из отдельных блоков HTML в одну строфу.
4. **Пагинация** `paginate()`: цель 1800 символов, новая глава всегда начинает страницу, абзац длиннее 2400
   режется по предложениям - те же правила, что у `splitIntoPages` на клиенте.
5. **SQL**: `insert into books … on conflict (external_id)` + `book_pages` пачками по 60 страниц с
   долларовым квотированием `$bs_text$`; файлы в `scripts/.cache/sql/<slug>_NN.sql` выполняются через
   `supabase db query --linked -f`.

Запуск: `python3 scripts/import_texts.py [--only alice,abai] [--dry-run] [--preview]`.
Загружено 9 книг: Alice (94 стр.), Crime and Punishment (738), Frankenstein (292), Pride and Prejudice (462),
Sherlock Holmes (369), The Great Gatsby (168), «Капитанская дочка» (143), «Пиковая дама» (29), «Өлеңдер» Абая (168).

---

## 9. Деплой, окружение и запуск

### 9.1 Переменные окружения

| Переменная | Где | Назначение |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env.local`, Vercel | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | `.env.local`, Vercel | публичный anon-ключ (безопасен в браузере благодаря RLS) |
| `VITE_GOOGLE_BOOKS_API_KEY` | необязательно | снимает лимит Google Books |

`service_role`-ключ в проекте не используется и в репозиторий не попадает. `.env.local` в `.gitignore`,
шаблон - `.env.example`.

### 9.2 Vercel

Проект связан с GitHub: push в `main` → сборка `npm run build` (`tsc -b && vite build`) → `dist/`.
`vercel.json` содержит rewrite `/(.*) → /index.html`, чтобы React Router обрабатывал прямые ссылки.
Адреса Vercel добавлены в Supabase Auth (site URL, redirect URLs).

### 9.3 Локально

```bash
npm install
cp .env.example .env.local   # вписать URL и anon-ключ проекта bookspace
npm run dev                  # http://localhost:5173
```

База: `supabase link --project-ref <ref>` один раз, затем `supabase db push --linked` применяет миграции,
`supabase db query --linked -f supabase/seed.sql` заливает демо-данные.

### 9.4 VS Code

В репозитории есть `.vscode/`:

- `tasks.json` - задачи `dev` (Vite), `build`, `lint`, `supabase: push migrations`, `supabase: rls scenarios`.
- `launch.json` - конфигурация «BookSpace: dev + Chrome»: запускает задачу `dev` и открывает Chrome с
  отладчиком на `http://localhost:5173` (точки останова в `.tsx`). Вторая конфигурация подключается к уже
  запущенному серверу.
- `extensions.json` - рекомендуемые расширения (ESLint-совместимый oxc, Tailwind, Supabase).
- `settings.json` - форматирование и исключения из поиска.

Открыть папку в VS Code, `F5` - и сайт запускается с отладкой. Или `Terminal → Run Task → dev`.

---

## 10. Тестирование и безопасность

### 10.1 Проверки

- `npm run build` - проверка типов и сборка.
- `supabase/tests/rls_scenarios.sql` - 42 сценария RLS: скрипт притворяется пользователями alice / bob / carol / dave
  через `set_config('request.jwt.claims', …)` и проверяет, что видно и что отклоняется (посты, полка, прогресс,
  чат, клубы, друзья, жалобы, рецензии, счётчики, читалка). Запуск:
  `supabase db query --linked -f supabase/tests/rls_scenarios.sql`. Результаты и ручные приёмочные
  сценарии - в [TEST_REPORT.md](TEST_REPORT.md).
- Supabase Advisors (security / performance) - два осознанных предупреждения (единственный RPC и
  защита от утёкших паролей, доступная на Pro).

### 10.2 Правила безопасности

1. В браузер попадает только anon-ключ; все права - через RLS и JWT.
2. Функции `security definer` всегда с `set search_path = ''` и полными именами `public.*`.
3. Помощники для политик - в схеме `private` (не видна PostgREST); у триггерных функций отозван `execute`.
4. Записи, которые пользователь не должен менять напрямую (владелец клуба, текст сообщения, счётчики,
   `books`), защищены триггерами или отсутствием политик update.
5. Контент ограничен check-ограничениями по длине, чтобы нельзя было залить мегабайты текста в пост.
6. Аватары: только в свою папку, 2 МБ, только изображения.
7. Секреты (service_role, OAuth client secret) хранятся только в панели Supabase.
