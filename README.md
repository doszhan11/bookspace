# BookSpace

BookSpace - социальная веб-платформа для читателей: книжная полка, прогресс чтения,
посты и рецензии, друзья, личные сообщения и книжные клубы.

Командный проект по курсу **IT Project Management (PjM 101)**, KBTU, группа 10.

| Роль | Участник |
| --- | --- |
| Project Manager / Product Owner / Scrum Master | Канат Алия |
| UX | Бейсембайулы Габиден |
| Разработка | Туймебаев Досжан |
| QA | Мустафа Бекадил |

## Стек

- **Frontend:** React 19 + Vite + TypeScript, React Router, Tailwind CSS
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security, Storage)
- **Данные о книгах:** Google Books API, запасной источник - Open Library
- **Хостинг:** Vercel (frontend), Supabase cloud (база), GitHub (код)

**Рабочий сайт:** https://bookspace-juz-41.vercel.app (production-ветка `main`, каждый push в `main` деплоится автоматически)

**Техническая документация** (архитектура, бэкенд, каждая таблица, функция, политика RLS и то, как работает каждая функция сайта): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Интерфейс на трёх языках - қазақша, русский, English (переключатель в шапке, на страницах входа и в настройках; выбор запоминается в браузере). Адаптивная вёрстка для desktop и mobile web, без нативных приложений.

## Модель данных

![ERD BookSpace](docs/erd.png)

`USERS` из ERD = `auth.users` + `public.profiles` (строка профиля создаётся триггером при регистрации).
Остальные таблицы лежат в схеме `public`, на каждой включён RLS. Миграции - в
[`supabase/migrations`](supabase/migrations):

| Миграция | Что внутри |
| --- | --- |
| `..._schema.sql` | 21 таблица, индексы по FK, check-ограничения, триггеры `updated_at`, счётчиков и владельца, функция `are_friends()` и другие помощники |
| `..._rls.sql` | RLS-политики для всех таблиц |
| `..._storage.sql` | bucket `avatars`, писать в свою папку может только владелец |
| `..._private_helpers.sql` | перенос вспомогательных функций в схему `private`, которую API не показывает (исправление по Supabase security advisor) |
| `..._profile_from_oauth.sql` | имя и аватар профиля берутся из данных Google при входе через OAuth |
| `..._reader.sql` | читалка: `book_pages` (текст книги по страницам), `reading_notes` (заметки с цитатой и цветом), `bookmarks`, счётчик `books.text_pages`, RLS |
| `..._reader_meta.sql` | RPC `set_book_text_language` - язык текста может задать только тот, кто его загрузил |
| `..._notes_highlight.sql` | заметка может быть просто выделением: текст необязателен, если есть цитата |

Правила приватности (проверяются в базе, а не только в интерфейсе):

- `posts.visibility`, `reading_progress.visibility`: `public` - видят все авторизованные, `friends` - владелец и принятые друзья (`private.are_friends(a, b)`), `private` - только владелец.
- `profiles.activity_visibility` применяет то же правило к книжной полке.
- Чат: читать и писать могут только участники диалога; диалог создаётся функцией `get_or_create_direct_conversation(other_user)`, которая отказывает не-друзьям.
- Клубы: публичные видят все, приватные - только участники; писать в обсуждения могут только участники; менять клуб - owner / mod.
- Жалобы: отправить может любой авторизованный, видит только автор жалобы.
- Книги: читают все авторизованные, вставка с клиента - это кэш из внешнего API, изменять с клиента нельзя.
- Читалка: страницы текста видят все авторизованные; добавить страницы можно только к книге без чужого текста (загруженные скриптом тексты расширять нельзя); заметки и закладки видит только их владелец.

## Функции (user stories из TSIS 6)

| ID | Функция | Где |
| --- | --- | --- |
| US-01 | Регистрация и вход по email + паролю и через Google, понятная ошибка при повторном email, защищённые страницы редиректят на `/login` | `/signup`, `/login` |
| US-02 | Профиль: имя, username, bio, аватар (Supabase Storage), страница чужого профиля | `/u/:username`, `/profile/edit` |
| US-03 | Поиск книг через Google Books (запасной - Open Library), дефолтная обложка, «No books found», книги сохраняются в `books` по `external_id` | `/search`, `/books/:id` |
| US-04 | Полка со статусами Want to Read / Reading / Read, смена статуса без дублей, удаление | `/bookshelf`, страница книги |
| US-05 | Прогресс чтения: текущая страница, `160 / 320 (50%)`, видимость записи | страница книги, полка |
| US-06 | Друзья: отправить, принять, отклонить, заблокировать, отменить; список друзей и входящие заявки | `/friends`, профиль |
| US-07 | Посты с привязкой к книге и видимостью; лента на главной = свои + друзей + публичные | `/` |
| US-08 | Лайки и комментарии к постам (счётчики ведут триггеры) | лента, профиль, страница книги |
| US-09 | Рецензии с рейтингом 1-5, одна на пользователя на книгу (новая заменяет старую), средний рейтинг, лайки и комментарии к рецензиям | страница книги |
| US-10 | Личные текстовые сообщения между друзьями: список диалогов, список друзей для нового чата, кнопка «Написать» в профиле друга, отметка прочтения (`read_at`), обновление раз в 5 секунд | `/messages` |
| US-11 | Тематический профиль: если выбрана текущая книга и включён «show current book», шапка профиля окрашивается в цвет `profile_theme` книги или в цвет, вычисленный по обложке | профиль, `/profile/edit` |
| US-12 | Книжные клубы с бейджами: создание, вступить / выйти, роли owner / mod / member, обсуждения по книгам, сообщения | `/clubs`, `/clubs/:id`, страница обсуждения |
| US-13 | Чтение книги на сайте (как в MyBook): страница за страницей, слайдер, стрелки и свайп, оглавление, закладки, заметки с цитатой из выделенного текста (цитата подсвечивается в тексте цветом заметки, как маркером), размер шрифта и тема (светлая / сепия / тёмная); текущая страница пишется в `reading_progress`; для книги без текста можно загрузить `.txt` (issue #17) | `/read/:id`, страница книги, раздел «Читать на BookSpace» в поиске |
| - | Кнопка «Report» на постах, комментариях, рецензиях и профилях | везде |
| - | Настройки: кто видит мою полку и активность | `/settings` |

## Запуск локально

```bash
git clone https://github.com/doszhan11/bookspace.git
cd bookspace
npm install
cp .env.example .env.local   # заполнить два значения ниже
npm run dev                  # http://localhost:5173
```

Переменные окружения (`.env.local`, в git не попадает):

| Переменная | Значение |
| --- | --- |
| `VITE_SUPABASE_URL` | URL проекта Supabase (Project Settings -> API) |
| `VITE_SUPABASE_ANON_KEY` | anon / publishable ключ. Ключ `service_role` во фронтенде не используется |
| `VITE_GOOGLE_BOOKS_API_KEY` | необязательно: ключ Google Books API (Google Cloud -> Credentials -> API key, включить Books API). Без ключа действует общий дневной лимит, при его исчерпании поиск уходит в Open Library |

Другие скрипты: `npm run build` (проверка типов + production-сборка в `dist/`), `npm run preview`, `npm run lint`.

### Запуск из VS Code

Открыть папку проекта в VS Code и нажать `F5` (конфигурация «BookSpace: dev + Chrome»): VS Code запустит
`npm run dev` и откроет Chrome на `http://localhost:5173` с отладчиком (точки останова прямо в `.tsx`).
Задачи `Terminal -> Run Task`: `dev`, `build`, `lint`, `supabase: push migrations`, `supabase: rls scenarios`.
Рекомендуемые расширения предлагаются при первом открытии (`.vscode/extensions.json`).

### Настройка базы для нового проекта Supabase

1. `supabase link --project-ref <ref>`, затем `supabase db push` (применит `supabase/migrations`), либо вставить миграции по порядку в SQL editor.
2. Демо-данные (по желанию): выполнить [`supabase/seed.sql`](supabase/seed.sql).
3. Auth: `supabase config push` применит `supabase/config.toml` (подтверждение email выключено для MVP, site URL). То же можно задать в Authentication -> Providers -> Email.
4. Проверка RLS: выполнить [`supabase/tests/rls_scenarios.sql`](supabase/tests/rls_scenarios.sql) после seed; во всех строках должно быть `pass = true` (33 сценария, см. [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md)).

Сверка реализации с документами курса (TSIS 1-7): [`docs/REQUIREMENTS_CHECK.md`](docs/REQUIREMENTS_CHECK.md). Backlog спринтов ведётся в GitHub Issues и Milestones этого репозитория.

### Вход через Google

Кнопка «Continue with Google» уже есть на страницах входа и регистрации
(`supabase.auth.signInWithOAuth({ provider: 'google' })`). Чтобы она заработала, провайдера нужно включить один раз:

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) -> Create credentials -> OAuth client ID, тип Web application.
   Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Supabase Dashboard -> Authentication -> Providers -> Google: включить, вставить Client ID и Client Secret.
   Либо в `supabase/config.toml` поставить `[auth.external.google] enabled = true` и выполнить
   `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=... SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=... supabase config push`.
3. В Authentication -> URL Configuration добавить `http://localhost:5173` в Redirect URLs (уже есть в `config.toml`).

Профиль для Google-пользователя создаётся тем же триггером: username берётся из email, имя и аватар - из данных Google. Проверено 02.12.2026: вход через Google работает, профиль создаётся автоматически.

## Тестовые аккаунты (seed)

Пароль у всех: `Password123!`. Для входа через Google нужен Gmail из списка Test users в Google Cloud Console (пока приложение в режиме Testing).

| Email | Username | Описание |
| --- | --- | --- |
| alice@bookspace.test | alice | дружит с bob и carol, владелец «Classics Club», текущая книга 1984 с темой |
| bob@bookspace.test | bob | дружит с alice, отправил заявку carol, владелец приватного «Secret Readers» |
| carol@bookspace.test | carol | дружит с alice, модератор «Classics Club» |
| dave@bookspace.test | dave | без друзей - «посторонний» для проверки приватности |

### Книги с полным текстом

Тексты из общественного достояния загружает скрипт [`scripts/import_texts.py`](scripts/import_texts.py)
(нужен Python 3 и привязанный проект Supabase: `supabase link`). Он скачивает книгу, режет её на страницы
примерно по 1800 символов по границам абзацев и пишет их в `book_pages` через `supabase db query --linked`:

```bash
python3 scripts/import_texts.py            # все книги из списка SOURCES
python3 scripts/import_texts.py --only alice --dry-run   # только сгенерировать SQL
```

| Книга | Язык | Источник |
| --- | --- | --- |
| Pride and Prejudice, The Great Gatsby, Crime and Punishment (перевод Гарнетт) | en | Project Gutenberg, прикреплены к книгам из seed |
| Alice's Adventures in Wonderland, The Adventures of Sherlock Holmes, Frankenstein | en | Project Gutenberg |
| «Капитанская дочка», «Пиковая дама» (Пушкин) | ru | Викитека |
| «Өлеңдер» (Абай Құнанбайұлы, 140+ стихотворений, каждое с новой страницы) | kk | Уикидерек (wikisource.org) |

## Деплой на Vercel

Проект `bookspace` на Vercel связан с репозиторием GitHub: push в `main` = новый production-деплой на https://bookspace-juz-41.vercel.app. В `vercel.json` - SPA-rewrite и настройки сборки, переменные `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` заданы в настройках проекта Vercel. Адрес Vercel добавлен в Supabase -> Authentication -> URL Configuration (site URL и redirect URLs).

## Структура проекта

```
src/
  components/   общие компоненты (Layout, PostCard, ReviewCard, BookPicker, ShelfControls, ProgressEditor, ReportButton, ...)
  context/      AuthContext - сессия и профиль
  i18n/         словари en / ru / kk и провайдер языка (useT)
  lib/          клиент Supabase, работа с внешними API книг, друзья, цвета темы, типы
  pages/        по одному файлу на маршрут
supabase/
  migrations/   схема, RLS, storage, private helpers, читалка
  seed.sql      демо-данные
  tests/        сценарии проверки RLS
scripts/
  import_texts.py   загрузка текстов книг из общественного достояния (Gutenberg, Wikisource)
docs/           ARCHITECTURE.md (техническая документация), ERD, отчёт о тестировании, сверка с TSIS 1-7
.vscode/        задачи и конфигурация запуска для VS Code (F5 = dev-сервер + Chrome)
```

## Известные ограничения

- Сообщения и обсуждения клубов обновляются по таймеру, а не через Supabase Realtime (разрешено решением груминга в TSIS 6).
- Защита от утёкших паролей (проверка по HaveIBeenPwned) доступна только на тарифе Supabase Pro, на бесплатном выключена.
- Google Books без API-ключа ограничивает число запросов; приложение автоматически переключается на Open Library.
- Обложки берутся по ISBN с CDN Amazon (Open Library отдаёт картинки через archive.org очень медленно). Если обложки нет - показывается стандартная обложка BookSpace.
- Вход через Google требует одноразовой настройки провайдера (см. выше).
- Читалка принимает только `.txt` (без EPUB/FB2); страницы фиксированные (~1800 символов), а не пересчитываются под размер шрифта. На сайте есть только тексты из общественного достояния или загруженные пользователями.
