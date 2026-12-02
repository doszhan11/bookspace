import { supabase } from './supabase'
import type { Book, BookPage, NoteColor, TextLanguage } from './types'

export const NOTE_COLORS: NoteColor[] = ['amber', 'green', 'blue', 'pink']
export const TEXT_LANGUAGES: TextLanguage[] = ['kk', 'ru', 'en']

const TARGET = 1800
const HARD_MAX = 2400
const HEADING_RE = /^(chapter|part|book|letter|глава|часть|книга|тарау|бөлім)\b.{0,70}$|^[IVXLC]+\.?$|^\d{1,3}\.?$/i

export async function fetchPage(bookId: string, n: number): Promise<BookPage | null> {
  const { data, error } = await supabase.from('book_pages').select('*').eq('book_id', bookId).eq('page_number', n).maybeSingle()
  if (error) throw error
  return (data as BookPage | null) ?? null
}

export async function fetchHeadings(bookId: string): Promise<{ page_number: number; heading: string }[]> {
  const { data } = await supabase
    .from('book_pages')
    .select('page_number, heading')
    .eq('book_id', bookId)
    .not('heading', 'is', null)
    .order('page_number')
  return (data ?? []) as { page_number: number; heading: string }[]
}

/** Books that have a full text on the site. */
export async function fetchReadableBooks(limit = 30): Promise<Book[]> {
  const { data } = await supabase.from('books').select('*').gt('text_pages', 0).order('title').limit(limit)
  return (data ?? []) as Book[]
}

function looksLikeHeading(par: string): boolean {
  if (par.includes('\n') || par.length > 80) return false
  if (HEADING_RE.test(par.trim())) return true
  const words = par.split(/\s+/)
  return par === par.toUpperCase() && par !== par.toLowerCase() && words.length <= 8 && !/[.,;]$/.test(par)
}

function splitLong(text: string): string[] {
  if (text.length <= HARD_MAX) return [text]
  const units = text.split(/(?<=[.!?…»”"])\s+/)
  const parts: string[] = []
  let cur = ''
  for (const u of units) {
    if (cur && cur.length + u.length + 1 > TARGET) { parts.push(cur); cur = u }
    else cur = cur ? `${cur} ${u}` : u
  }
  if (cur) parts.push(cur)
  return parts
}

/**
 * Cuts a plain text into pages of about 1800 characters on paragraph boundaries.
 * Same rules as scripts/import_texts.py, so uploaded and seeded books look alike.
 */
export function splitIntoPages(raw: string): { content: string; heading: string | null }[] {
  const text = raw.replace(/\r\n?/g, '\n').replace(/\t/g, ' ')
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  const paras: { text: string; heading: boolean }[] = []
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
    // verse or lists keep their line breaks, prose is re-flowed
    const verse = lines.length >= 3 && lines.every((l) => l.length < 70)
    const joined = verse ? lines.join('\n') : lines.join(' ').replace(/\s+/g, ' ')
    paras.push({ text: joined, heading: !verse && looksLikeHeading(joined) })
  }

  const pages: { content: string; heading: string | null }[] = []
  let buf: string[] = []
  let size = 0
  let heading: string | null = null
  const flush = () => {
    if (buf.length) pages.push({ content: buf.join('\n\n'), heading })
    buf = []; size = 0; heading = null
  }
  for (const p of paras) {
    if (p.heading) {
      flush()
      heading = p.text
      buf.push(p.text)
      size += p.text.length
      continue
    }
    for (const chunk of splitLong(p.text)) {
      if (buf.length && size + chunk.length > TARGET && size > TARGET * 0.4) flush()
      buf.push(chunk)
      size += chunk.length + 2
    }
  }
  flush()
  return pages.filter((p) => !(p.heading && p.content.length <= p.heading.length + 4))
}

/** Uploads a plain text as pages of the given book. Returns the number of pages. */
export async function uploadBookText(
  book: Book,
  userId: string,
  text: string,
  language: TextLanguage,
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const pages = splitIntoPages(text)
  if (pages.length === 0) throw new Error('empty')
  const BATCH = 100
  for (let i = 0; i < pages.length; i += BATCH) {
    const rows = pages.slice(i, i + BATCH).map((p, j) => ({
      book_id: book.id,
      page_number: i + j + 1,
      content: p.content,
      heading: p.heading,
      created_by: userId,
    }))
    const { error } = await supabase.from('book_pages').insert(rows)
    if (error) {
      // leave no half-uploaded book behind
      await supabase.from('book_pages').delete().eq('book_id', book.id).eq('created_by', userId)
      throw error
    }
    onProgress?.(Math.min(i + BATCH, pages.length), pages.length)
  }
  const { error } = await supabase.rpc('set_book_text_language', { p_book_id: book.id, p_language: language })
  if (error) throw error
  return pages.length
}
