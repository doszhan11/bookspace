#!/usr/bin/env python3
"""Loads public-domain book texts into BookSpace so they can be read on the site.

Sources: Project Gutenberg (English, via the pglaf mirror) and Wikisource
(Russian and Kazakh). The text is cut into pages of about 1800 characters on
paragraph boundaries and written to public.book_pages through the Supabase CLI
(`supabase db query --linked`), so the project must be linked first.

Usage:
    python3 scripts/import_texts.py            # import everything
    python3 scripts/import_texts.py --only alice --dry-run   # just generate SQL
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / 'scripts' / '.cache'
OUT = ROOT / 'scripts' / '.cache' / 'sql'
UA = {'User-Agent': 'bookspace-import/1.0 (course project; public domain texts)'}
TARGET = 1800      # characters per page we aim for
HARD_MAX = 2400    # a single paragraph longer than this is split by sentences
CHUNK = 60         # pages per SQL statement sent to the database

GUTENBERG = 'https://gutenberg.pglaf.org'
COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/thumb'


@dataclass
class Source:
    slug: str
    external_id: str
    title: str
    author: str
    language: str
    kind: str                 # gutenberg | wikisource | wikisource-author
    ref: str                  # gutenberg path, or wikisource page title
    host: str = ''
    cover_url: str | None = None
    description: str | None = None
    genre: str | None = None
    source_label: str = ''


def gutenberg_path(book_id: int) -> str:
    digits = str(book_id)
    folder = '/'.join(digits[:-1]) if len(digits) > 1 else '0'
    return f'{GUTENBERG}/{folder}/{book_id}/{book_id}-0.txt'


def gutenberg_cover(book_id: int) -> str:
    return f'{GUTENBERG}/cache/epub/{book_id}/pg{book_id}.cover.medium.jpg'


SOURCES: list[Source] = [
    # texts attached to books that already exist in seed.sql
    Source('pride', 'seed:pride-and-prejudice', 'Pride and Prejudice', 'Jane Austen', 'en',
           'gutenberg', gutenberg_path(1342), source_label='Project Gutenberg #1342'),
    Source('gatsby', 'seed:great-gatsby', 'The Great Gatsby', 'F. Scott Fitzgerald', 'en',
           'gutenberg', gutenberg_path(64317), source_label='Project Gutenberg #64317'),
    Source('crime', 'seed:crime-and-punishment', 'Crime and Punishment', 'Fyodor Dostoevsky', 'en',
           'gutenberg', gutenberg_path(2554), source_label='Project Gutenberg #2554 (Constance Garnett translation)'),
    # new public-domain books
    Source('alice', 'pd:gutenberg-11', "Alice's Adventures in Wonderland", 'Lewis Carroll', 'en',
           'gutenberg', gutenberg_path(11), cover_url=gutenberg_cover(11), genre='Fantasy',
           description='Alice follows a white rabbit down a hole into a world where logic is turned upside down.',
           source_label='Project Gutenberg #11'),
    Source('holmes', 'pd:gutenberg-1661', 'The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', 'en',
           'gutenberg', gutenberg_path(1661), cover_url=gutenberg_cover(1661), genre='Detective fiction',
           description='Twelve cases of the great detective and Dr Watson, from A Scandal in Bohemia to The Copper Beeches.',
           source_label='Project Gutenberg #1661'),
    Source('frankenstein', 'pd:gutenberg-84', 'Frankenstein; or, The Modern Prometheus', 'Mary Shelley', 'en',
           'gutenberg', gutenberg_path(84), cover_url=gutenberg_cover(84), genre='Gothic novel',
           description='Victor Frankenstein creates a living being and is pursued by the consequences.',
           source_label='Project Gutenberg #84'),
    Source('kapitanskaya', 'pd:ruws-kapitanskaya-dochka', 'Капитанская дочка', 'Александр Пушкин', 'ru',
           'wikisource', 'Капитанская дочка (Пушкин)/1978 (СО)', host='ru.wikisource.org',
           cover_url=f'{COMMONS}/5/56/Kiprensky_Pushkin.jpg/500px-Kiprensky_Pushkin.jpg', genre='Исторический роман',
           description='Записки Петра Гринёва о службе в Белогорской крепости, любви к Маше Мироновой и пугачёвском восстании.',
           source_label='Викитека (ПСС в 10 т., 1978)'),
    Source('pikovaya', 'pd:ruws-pikovaya-dama', 'Пиковая дама', 'Александр Пушкин', 'ru',
           'wikisource', 'Пиковая дама (Пушкин)', host='ru.wikisource.org',
           cover_url=f'{COMMONS}/5/56/Kiprensky_Pushkin.jpg/500px-Kiprensky_Pushkin.jpg', genre='Повесть',
           description='Германн узнаёт тайну трёх карт, и она становится его наваждением.',
           source_label='Викитека (ПСС в 10 т., 1978)'),
    Source('abai', 'pd:ws-abai-olender', 'Өлеңдер', 'Абай Құнанбайұлы', 'kk',
           'wikisource-author', 'Абай Құнанбайұлы', host='wikisource.org',
           cover_url=f'{COMMONS}/2/23/Abai_Kunanbaev.jpg/500px-Abai_Kunanbaev.jpg', genre='Поэзия',
           description='Абайдың өлеңдері мен поэмалары: «Желсіз түнде жарық ай», «Ғылым таппай мақтанба», «Ескендір», «Масғұт» және басқалары. Әр өлең жеке беттен басталады.',
           source_label='Уикидерек (wikisource.org)'),
]


# ----------------------------------------------------------------------------
# fetching
# ----------------------------------------------------------------------------
def fetch(url: str, cache_key: str) -> str:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / (re.sub(r'[^A-Za-z0-9_.-]+', '_', cache_key)[:60] + '_' + hashlib.sha1(cache_key.encode()).hexdigest()[:12] + '.txt')
    if path.exists():
        return path.read_text(encoding='utf-8')
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read().decode('utf-8', errors='replace')
            path.write_text(data, encoding='utf-8')
            time.sleep(1.0)   # be polite to Wikisource, it rate-limits bursts
            return data
        except urllib.error.HTTPError as e:
            if attempt == 5:
                raise
            wait = 20 if e.code == 429 else 3
            print(f'  retry in {wait}s {url[:80]}: {e}', file=sys.stderr)
            time.sleep(wait)
        except Exception as e:  # noqa: BLE001
            if attempt == 5:
                raise
            print(f'  retry {url[:80]}: {e}', file=sys.stderr)
            time.sleep(3)
    raise RuntimeError('unreachable')


def wiki_api(host: str, params: dict) -> dict:
    url = f'https://{host}/w/api.php?' + urllib.parse.urlencode({**params, 'format': 'json'})
    return json.loads(fetch(url, f'{host}_{json.dumps(params, ensure_ascii=False)}'))


def wiki_html(host: str, page: str) -> str:
    d = wiki_api(host, {'action': 'parse', 'page': page, 'prop': 'text', 'disabletoc': 1})
    return d['parse']['text']['*']


# ----------------------------------------------------------------------------
# cleaning
# ----------------------------------------------------------------------------
HEADING_MARK = '\x01'   # prefix for a paragraph that is a chapter heading
SKIP_CLASSES = {
    'ws-noexport', 'noexport', 'noprint', 'navbox', 'mw-editsection', 'reference', 'references',
    'mw-references-wrap', 'catlinks', 'infobox', 'toc', 'header_block', 'ws-header', 'titleblock',
    'authorblock', 'mw-empty-elt', 'printfooter', 'dablink', 'hatnote', 'navigation-not-searchable',
    'ws-summary', 'otherversions', 'metadata', 'mbox', 'sister-wikipedia', 'footer', 'ws-footer',
}
SKIP_TAGS = {'table', 'style', 'script', 'sup', 'figure', 'img', 'noscript'}
BLOCK_TAGS = {'p', 'div', 'li', 'blockquote', 'dd', 'dt', 'tr', 'section', 'center', 'pre'}


class WikiText(HTMLParser):
    """Turns the HTML of a Wikisource page into plain text with heading marks."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.skip_depth = 0
        self.stack: list[bool] = []   # True when the element is skipped
        self.in_heading = 0

    def handle_starttag(self, tag, attrs):
        classes = set((dict(attrs).get('class') or '').split())
        skip = tag in SKIP_TAGS or bool(classes & SKIP_CLASSES)
        if tag in ('br',):
            if not self.skip_depth:
                self.out.append('\n')
            return
        if tag in ('hr',):
            return
        self.stack.append(skip)
        if skip:
            self.skip_depth += 1
            return
        if self.skip_depth:
            return
        if tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
            self.out.append('\n\n' + HEADING_MARK)
            self.in_heading += 1
        elif tag in BLOCK_TAGS:
            self.out.append('\n\n')

    def handle_endtag(self, tag):
        if tag in ('br', 'hr'):
            return
        if not self.stack:
            return
        skip = self.stack.pop()
        if skip:
            self.skip_depth -= 1
            return
        if self.skip_depth:
            return
        if tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
            self.in_heading = max(0, self.in_heading - 1)
            self.out.append('\n\n')
        elif tag in BLOCK_TAGS:
            self.out.append('\n\n')

    def handle_data(self, data):
        if self.skip_depth:
            return
        if self.in_heading:
            data = data.replace('\n', ' ')
        self.out.append(data)

    def text(self) -> str:
        t = ''.join(self.out)
        t = t.replace('\xa0', ' ')
        t = re.sub(r'[ \t]+\n', '\n', t)
        t = re.sub(r'\n{3,}', '\n\n', t)
        return t.strip()


def html_to_text(markup: str) -> str:
    # only the article body
    m = re.search(r'<div class="mw-content-ltr mw-parser-output"[^>]*>', markup)
    if m:
        markup = markup[m.end():]
    markup = re.sub(r'<!--.*?-->', '', markup, flags=re.S)
    p = WikiText()
    p.feed(markup)
    return p.text()


def strip_ru_header(text: str) -> str:
    """Wikisource pages start with a metadata block (author, source, licence)."""
    paras = text.split('\n\n')
    while paras and (re.search(r'(^|\s)(автор|Источник:|Дата создания|Опубл\.|Язык оригинала|Другие редакции|Это произведение перешло|общественное достояние)', paras[0]) or len(paras[0]) < 3):
        paras.pop(0)
    # licence footer
    while paras and re.search(r'(общественн\w+ достояни|public domain|Это произведение)', paras[-1], flags=re.I):
        paras.pop()
    return '\n\n'.join(paras)


def gutenberg_body(raw: str) -> str:
    start = re.search(r'\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*', raw)
    end = re.search(r'\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG EBOOK', raw)
    body = raw[start.end() if start else 0: end.start() if end else len(raw)]
    body = body.replace('\r\n', '\n')
    body = re.sub(r'\[Illustration[^\]]*\]', keep_chapter_caption, body)
    return body.strip()


def keep_chapter_caption(m: re.Match) -> str:
    """Illustration captions are dropped, unless the caption itself is the chapter heading."""
    for line in m.group(0).splitlines():
        line = line.strip('[] ').strip()
        if CHAPTER_RE.match(line) and len(line) < 40:
            return f'\n\n{line}\n\n'
    return ''


HEADING_RE = re.compile(r'^(CHAPTER|Chapter|PART|Part|BOOK|Book|LETTER|Letter|ADVENTURE|Adventure|STAVE|Глава|ГЛАВА|ЧАСТЬ|Часть)\b.{0,70}$|^[IVXLC]+\.?$|^\d{1,3}\.?$')


def looks_like_heading(par: str) -> bool:
    if '\n' in par or len(par) > 80:
        return False
    if HEADING_RE.match(par.strip()):
        return True
    words = par.split()
    return par.isupper() and 1 <= len(words) <= 8 and not par.rstrip().endswith(('.', ',', ';'))


@dataclass
class Para:
    text: str
    heading: bool = False
    keep_lines: bool = False


def gutenberg_paragraphs(body: str) -> list[Para]:
    paras: list[Para] = []
    pending_heading: str | None = None
    pending_chapters = 0
    body = re.sub(r'(?<![A-Za-z])_([^_\n]{1,200}?)_(?![A-Za-z])', r'\1', body)   # _italics_ markup
    for block in re.split(r'\n\s*\n', body):
        raw_lines = [l for l in block.split('\n') if l.strip()]
        lines = [l.strip() for l in raw_lines]
        if not lines:
            continue
        if sum(1 for l in lines if HEADING_RE.match(l)) >= 3 or lines[0].strip().upper() in ('CONTENTS', 'CONTENTS.'):
            continue  # table of contents
        # verse: every line indented in the source, keep the line breaks
        if len(lines) >= 2 and all(len(l) - len(l.lstrip()) >= 2 for l in raw_lines) and all(len(l) < 75 for l in lines):
            if pending_heading is not None:
                paras.append(Para(pending_heading, heading=True))
                pending_heading = None
            paras.append(Para('\n'.join(lines).replace('--', ' - '), keep_lines=True))
            continue
        joined = ' '.join(lines)
        joined = re.sub(r'\s+', ' ', joined).replace('--', ' - ')
        if looks_like_heading(joined):
            # "CHAPTER I." followed by a one-line title: merge them
            joined = joined.strip('[] ')
            if pending_heading is None:
                pending_heading = joined
                pending_chapters = 1 if CHAPTER_RE.match(joined) else 0
            elif NUMERAL_RE.match(joined) and re.match(r'^([IVXLC]+|\d{1,3})\.', pending_heading):
                pass                                   # "I." after "I. A SCANDAL IN BOHEMIA"
            elif CHAPTER_RE.match(joined) and not CHAPTER_RE.search(pending_heading):
                pending_heading = joined               # a chapter line replaces a title or part name before it
                pending_chapters = 1
            else:
                pending_heading = f'{pending_heading}. {joined}'
                pending_chapters += 1 if CHAPTER_RE.match(joined) else 0
            continue
        if pending_heading is not None:
            # three chapter lines in a row or a very long "heading" is a contents list
            if pending_chapters < 3 and len(pending_heading) <= 120:
                paras.append(Para(pending_heading, heading=True))
            pending_heading = None
        paras.append(Para(joined))
    if pending_heading is not None and pending_chapters < 3:
        paras.append(Para(pending_heading, heading=True))
    return trim(paras)


NUMERAL_RE = re.compile(r'^([IVXLC]+|\d{1,3})\.?$')
CHAPTER_RE = re.compile(r'^(CHAPTER|Chapter|PART|Part|BOOK|Book|LETTER|Letter|Глава|ГЛАВА|ЧАСТЬ|Часть)\b')
END_NOTES = re.compile(r'^(Примечания|Комментарии|Notes|Footnotes|Transcriber.s Note)', re.I)


def trim(paras: list[Para]) -> list[Para]:
    """Drops title-page noise before the first chapter and editorial notes after the text."""
    # prefer a real chapter heading; prefaces and illustration lists come before it
    strict = next((i for i, p in enumerate(paras) if p.heading and CHAPTER_RE.search(p.text) and i < len(paras) * 0.25), None)
    first = strict if strict is not None else next((i for i, p in enumerate(paras) if p.heading), None)
    if first is not None and first <= 200:
        paras = paras[first:]
    last = next((i for i, p in enumerate(paras) if p.heading and END_NOTES.match(p.text) and i > len(paras) * 0.8), None)
    if last is not None:
        paras = paras[:last]
    return paras


def wiki_paragraphs(text: str, keep_lines: bool) -> list[Para]:
    paras: list[Para] = []
    for block in text.split('\n\n'):
        block = block.strip()
        if not block:
            continue
        if block.startswith(HEADING_MARK):
            paras.append(Para(block[1:].strip(), heading=True))
            continue
        if keep_lines:
            paras.append(Para(block, keep_lines=True))
        elif looks_like_heading(block):
            paras.append(Para(block, heading=True))
        else:
            paras.append(Para(re.sub(r'\s+', ' ', block)))
    return merge_verse(paras)


def merge_verse(paras: list[Para]) -> list[Para]:
    """Wikisource puts every verse line in its own block; glue short runs back together."""
    out: list[Para] = []
    run: list[str] = []

    def flush():
        nonlocal run
        if len(run) >= 3:
            out.append(Para('\n'.join(run), keep_lines=True))
        else:
            out.extend(Para(r) for r in run)
        run = []

    for p in paras:
        # a single short line in its own block is a verse line that lost its neighbours
        short = not p.heading and '\n' not in p.text and len(p.text) < 60 and (p.keep_lines or not p.text.endswith(('.', '?', '!')))
        if short:
            run.append(p.text)
        else:
            flush()
            out.append(p)
    flush()
    return out


# ----------------------------------------------------------------------------
# pagination
# ----------------------------------------------------------------------------
def split_long(text: str, keep_lines: bool) -> list[str]:
    if len(text) <= HARD_MAX:
        return [text]
    units = text.split('\n') if keep_lines else re.split(r'(?<=[.!?…»”"])\s+', text)
    sep = '\n' if keep_lines else ' '
    parts: list[str] = []
    cur = ''
    for u in units:
        if cur and len(cur) + len(u) + 1 > TARGET:
            parts.append(cur)
            cur = u
        else:
            cur = f'{cur}{sep}{u}' if cur else u
    if cur:
        parts.append(cur)
    return parts


def paginate(paras: list[Para]) -> list[tuple[str, str | None]]:
    pages: list[tuple[str, str | None]] = []
    buf: list[str] = []
    size = 0
    heading: str | None = None

    def flush():
        nonlocal buf, size, heading
        if buf:
            pages.append(('\n\n'.join(buf), heading))
        buf, size, heading = [], 0, None

    for p in paras:
        if p.heading:
            flush()
            heading = p.text
            buf.append(p.text)
            size += len(p.text)
            continue
        for chunk in split_long(p.text, p.keep_lines):
            if buf and size + len(chunk) > TARGET and size > TARGET * 0.4:
                flush()
            buf.append(chunk)
            size += len(chunk) + 2
    flush()
    return [(c, h) for c, h in pages if not (h and len(c) <= len(h) + 4)]


# ----------------------------------------------------------------------------
# sources -> paragraphs
# ----------------------------------------------------------------------------
def load_paragraphs(src: Source) -> list[Para]:
    if src.kind == 'gutenberg':
        raw = fetch(src.ref, src.slug)
        return gutenberg_paragraphs(gutenberg_body(raw))
    if src.kind == 'wikisource':
        text = strip_ru_header(html_to_text(wiki_html(src.host, src.ref)))
        return trim(wiki_paragraphs(text, keep_lines=False))
    if src.kind == 'wikisource-author':
        page = wiki_html(src.host, src.ref)
        titles: list[str] = []
        for href in re.findall(r'href="/wiki/([^"#:]+)"', page):
            t = urllib.parse.unquote(href).replace('_', ' ')
            if t not in titles and t != src.ref:
                titles.append(t)
        paras: list[Para] = []
        for t in titles:
            try:
                text = html_to_text(wiki_html(src.host, t))
            except Exception as e:  # noqa: BLE001
                print(f'  skip {t}: {e}', file=sys.stderr)
                continue
            # drop the author line at the top of every poem
            text = re.sub(r'^\s*Абай Құнанбайұлы\s*', '', text)
            text = text.replace(HEADING_MARK, '')
            if len(text.strip()) < 40:
                continue
            paras.append(Para(t, heading=True))
            paras.extend(wiki_paragraphs(text, keep_lines=True))
        return paras
    raise ValueError(src.kind)


# ----------------------------------------------------------------------------
# SQL
# ----------------------------------------------------------------------------
TAG = '$bs_text$'


def q(value: str | None) -> str:
    if value is None:
        return 'null'
    if TAG in value:
        raise ValueError('dollar tag inside text')
    return f'{TAG}{value}{TAG}'


def book_sql(src: Source, n_pages: int) -> str:
    return f"""
insert into public.books (title, author, description, cover_url, genre, external_id, text_language, text_source)
values ({q(src.title)}, {q(src.author)}, {q(src.description)}, {q(src.cover_url)}, {q(src.genre)}, {q(src.external_id)}, {q(src.language)}, {q(src.source_label)})
on conflict (external_id) do update
  set text_language = excluded.text_language,
      text_source   = excluded.text_source,
      cover_url     = coalesce(public.books.cover_url, excluded.cover_url),
      description   = coalesce(public.books.description, excluded.description),
      genre         = coalesce(public.books.genre, excluded.genre);
delete from public.book_pages where book_id = (select id from public.books where external_id = {q(src.external_id)});
"""


def pages_sql(src: Source, pages: list[tuple[str, str | None]], offset: int) -> str:
    rows = ',\n'.join(
        f'({offset + i + 1}, {q(content)}, {q(heading)})' for i, (content, heading) in enumerate(pages)
    )
    return f"""
insert into public.book_pages (book_id, page_number, content, heading)
select b.id, v.n, v.c, v.h
  from public.books b, (values
{rows}
) as v(n, c, h)
 where b.external_id = {q(src.external_id)};
"""


def run_sql(path: Path) -> None:
    res = subprocess.run(['supabase', 'db', 'query', '--linked', '-f', str(path)], cwd=ROOT, capture_output=True, text=True)
    out = res.stdout + res.stderr
    if res.returncode != 0 or '"error"' in out.lower() or 'ERROR' in out:
        raise RuntimeError(f'{path.name}: {out[-1500:]}')


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', help='comma separated slugs')
    ap.add_argument('--dry-run', action='store_true', help='write SQL files but do not run them')
    ap.add_argument('--preview', action='store_true', help='print the first pages instead of importing')
    args = ap.parse_args()
    wanted = set(args.only.split(',')) if args.only else None
    OUT.mkdir(parents=True, exist_ok=True)

    for src in SOURCES:
        if wanted and src.slug not in wanted:
            continue
        print(f'== {src.slug}: {src.title}')
        paras = load_paragraphs(src)
        pages = paginate(paras)
        headings = sum(1 for _, h in pages if h)
        total = sum(len(c) for c, _ in pages)
        print(f'   {len(pages)} pages, {headings} headings, {total} chars, avg {total // max(len(pages), 1)}')
        if args.preview:
            for i in (0, 1, len(pages) // 2, len(pages) - 1):
                c, h = pages[i]
                print(f'--- page {i + 1} heading={h!r}\n{c[:700]}\n')
            continue
        files: list[Path] = []
        head = OUT / f'{src.slug}_00.sql'
        head.write_text(book_sql(src, len(pages)), encoding='utf-8')
        files.append(head)
        for k in range(0, len(pages), CHUNK):
            f = OUT / f'{src.slug}_{k // CHUNK + 1:02d}.sql'
            f.write_text(pages_sql(src, pages[k:k + CHUNK], k), encoding='utf-8')
            files.append(f)
        if args.dry_run:
            print(f'   wrote {len(files)} SQL files to {OUT}')
            continue
        for f in files:
            run_sql(f)
            print(f'   applied {f.name}')
    print('done')


if __name__ == '__main__':
    main()
