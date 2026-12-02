import { supabase } from './supabase'
import type { Book } from './types'

/** A book as returned by an external catalogue, before it is cached in `books`. */
export interface ExternalBook {
  external_id: string
  title: string
  author: string | null
  isbn: string | null
  description: string | null
  cover_url: string | null
  genre: string | null
  page_count: number | null
}

interface GoogleVolume {
  id: string
  volumeInfo?: {
    title?: string
    authors?: string[]
    description?: string
    pageCount?: number
    categories?: string[]
    industryIdentifiers?: { type: string; identifier: string }[]
    imageLinks?: { thumbnail?: string; smallThumbnail?: string }
  }
}

interface OpenLibraryDoc {
  key: string
  title?: string
  author_name?: string[]
  isbn?: string[]
  cover_i?: number
  subject?: string[]
  number_of_pages_median?: number
  first_sentence?: string[]
}

/** ISBN-13 -> ISBN-10 (only for the 978 prefix). */
export function isbn13to10(isbn: string | null): string | null {
  if (!isbn) return null
  const digits = isbn.replace(/[^0-9Xx]/g, '')
  if (digits.length === 10) return digits.toUpperCase()
  if (digits.length !== 13 || !digits.startsWith('978')) return null
  const core = digits.slice(3, 12)
  let sum = 0
  for (let i = 0; i < 9; i++) sum += (10 - i) * Number(core[i])
  const check = (11 - (sum % 11)) % 11
  return core + (check === 10 ? 'X' : String(check))
}

/** Fast CDN cover by ISBN; Open Library covers redirect to archive.org and load slowly. */
export function coverByIsbn(isbn: string | null): string | null {
  const isbn10 = isbn13to10(isbn)
  return isbn10 ? `https://images-na.ssl-images-amazon.com/images/P/${isbn10}.01.LZZZZZZZ.jpg` : null
}

const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY as string | undefined

async function searchGoogleBooks(query: string): Promise<ExternalBook[]> {
  const key = GOOGLE_KEY ? `&key=${encodeURIComponent(GOOGLE_KEY)}` : ''
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=20&printType=books${key}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Google Books ${res.status}`)
  const json = (await res.json()) as { items?: GoogleVolume[] }
  return (json.items ?? [])
    .filter((v) => v.volumeInfo?.title)
    .map((v) => {
      const info = v.volumeInfo!
      const isbn13 = info.industryIdentifiers?.find((i) => i.type === 'ISBN_13')?.identifier
      const isbn10 = info.industryIdentifiers?.find((i) => i.type === 'ISBN_10')?.identifier
      const thumb = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail ?? null
      return {
        external_id: `gb:${v.id}`,
        title: info.title!,
        author: info.authors?.join(', ') ?? null,
        isbn: isbn13 ?? isbn10 ?? null,
        description: info.description ?? null,
        cover_url: thumb ? thumb.replace(/^http:/, 'https:') : null,
        genre: info.categories?.[0] ?? null,
        page_count: info.pageCount && info.pageCount > 0 ? info.pageCount : null,
      }
    })
}

async function searchOpenLibrary(query: string): Promise<ExternalBook[]> {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=20&fields=key,title,author_name,isbn,cover_i,subject,number_of_pages_median,first_sentence`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Open Library ${res.status}`)
  const json = (await res.json()) as { docs?: OpenLibraryDoc[] }
  return (json.docs ?? [])
    .filter((d) => d.title)
    .map((d) => ({
      external_id: `ol:${d.key}`,
      title: d.title!,
      author: d.author_name?.join(', ') ?? null,
      isbn: d.isbn?.find((i) => i.length === 13) ?? d.isbn?.[0] ?? null,
      description: d.first_sentence?.[0] ?? null,
      cover_url:
        coverByIsbn(d.isbn?.find((i) => i.length === 13) ?? d.isbn?.[0] ?? null)
        ?? (d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null),
      genre: d.subject?.[0] ?? null,
      page_count: d.number_of_pages_median ?? null,
    }))
}

/** US-03: Google Books first, Open Library as the fallback. */
export async function searchBooks(query: string): Promise<{ results: ExternalBook[]; source: 'google' | 'openlibrary' }> {
  try {
    const results = await searchGoogleBooks(query)
    if (results.length > 0) return { results, source: 'google' }
  } catch {
    // fall through to Open Library
  }
  const results = await searchOpenLibrary(query)
  return { results, source: 'openlibrary' }
}

/**
 * Save an external book into `books` (once per external_id / ISBN) and return the row.
 * Books are never updated from the client, so an existing row wins.
 */
export async function ensureBook(ext: ExternalBook): Promise<Book> {
  const byExternal = await supabase.from('books').select('*').eq('external_id', ext.external_id).maybeSingle()
  if (byExternal.data) return byExternal.data as Book
  if (ext.isbn) {
    const byIsbn = await supabase.from('books').select('*').eq('isbn', ext.isbn).maybeSingle()
    if (byIsbn.data) return byIsbn.data as Book
  }
  const inserted = await supabase.from('books').insert(ext).select('*').single()
  if (inserted.data) return inserted.data as Book
  // unique violation: someone cached it a moment ago
  if (inserted.error?.code === '23505') {
    const again = await supabase.from('books').select('*').eq('external_id', ext.external_id).maybeSingle()
    if (again.data) return again.data as Book
  }
  throw inserted.error ?? new Error('Could not save the book')
}

/** Average rating helper used on the book page (US-09). */
export function averageRating(ratings: number[]): number | null {
  if (ratings.length === 0) return null
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
}
