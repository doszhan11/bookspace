import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ensureBook, searchBooks, type ExternalBook } from '../lib/books'
import { fetchReadableBooks } from '../lib/reader'
import type { Book } from '../lib/types'
import { BookCover } from '../components/BookCover'
import { Alert } from '../components/Alert'
import { Spinner } from '../components/Spinner'
import { useT } from '../i18n'

/** US-03: search books by title or author through Google Books (fallback Open Library). */
export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const { t } = useT()
  const navigate = useNavigate()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [results, setResults] = useState<ExternalBook[] | null>(null)
  const [source, setSource] = useState<'google' | 'openlibrary' | null>(null)
  const [loading, setLoading] = useState(false)
  const [opening, setOpening] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [readable, setReadable] = useState<Book[] | null>(null)

  useEffect(() => {
    fetchReadableBooks().then(setReadable).catch(() => setReadable([]))
  }, [])

  async function runSearch(q: string) {
    const trimmed = q.trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    setParams({ q: trimmed })
    try {
      const { results, source } = await searchBooks(trimmed)
      setResults(results)
      setSource(source)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('search.failed'))
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void runSearch(query)
  }

  async function open(book: ExternalBook) {
    setOpening(book.external_id)
    setError(null)
    try {
      const saved = await ensureBook(book)
      navigate(`/books/${saved.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('search.openFailed'))
      setOpening(null)
    }
  }

  // run the search from the URL on first render (e.g. /search?q=Abai)
  useEffect(() => {
    const q = params.get('q')
    if (q) void runSearch(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('search.title')}</h1>
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          className="input"
          placeholder={t('search.placeholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <button type="submit" className="btn-primary" disabled={loading || !query.trim()}>
          {loading ? t('search.busy') : t('search.button')}
        </button>
      </form>

      {error && <Alert kind="error">{error}</Alert>}
      {loading && <Spinner />}

      {!loading && results !== null && results.length === 0 && (
        <p className="py-10 text-center text-stone-500">{t('search.none')}</p>
      )}

      {!loading && results && results.length > 0 && (
        <>
          <p className="text-xs text-stone-500">
            {t('search.results', { n: results.length, source: source === 'google' ? 'Google Books' : 'Open Library' })}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((b) => (
              <li key={b.external_id}>
                <button
                  type="button"
                  onClick={() => open(b)}
                  disabled={opening !== null}
                  className="card flex w-full gap-3 text-left transition hover:border-amber-300 hover:shadow disabled:opacity-60"
                >
                  <BookCover url={b.cover_url} title={b.title} className="h-28 w-20 shrink-0" />
                  <div className="min-w-0">
                    <div className="line-clamp-2 font-semibold">{b.title}</div>
                    <div className="truncate text-sm text-stone-600">{b.author ?? t('common.unknownAuthor')}</div>
                    {b.page_count && <div className="mt-1 text-xs text-stone-500">{t('common.pages', { n: b.page_count })}</div>}
                    {b.genre && <div className="truncate text-xs text-stone-500">{b.genre}</div>}
                    {opening === b.external_id && <div className="mt-1 text-xs text-amber-700">{t('search.opening')}</div>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {results === null && !loading && (
        <>
          <p className="text-sm text-stone-500">{t('search.intro')}</p>
          <section className="space-y-3 pt-2">
            <div>
              <h2 className="text-lg font-bold">{t('reader.readable')}</h2>
              <p className="text-sm text-stone-500">{t('reader.readableHint')}</p>
            </div>
            {readable === null ? <Spinner /> : readable.length === 0 ? null : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {readable.map((b) => (
                  <li key={b.id}>
                    <Link to={`/books/${b.id}`} className="card flex gap-3 transition hover:border-amber-300 hover:shadow">
                      <BookCover url={b.cover_url} title={b.title} className="h-28 w-20 shrink-0" />
                      <div className="min-w-0">
                        <div className="line-clamp-2 font-semibold">{b.title}</div>
                        <div className="truncate text-sm text-stone-600">{b.author ?? t('common.unknownAuthor')}</div>
                        <div className="mt-2 flex flex-wrap gap-1 text-xs">
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">{t('reader.read')}</span>
                          {b.text_language && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{t(`reader.lang.${b.text_language}`)}</span>}
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{t('common.pages', { n: b.text_pages })}</span>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
