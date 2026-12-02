import { useState } from 'react'

export const DEFAULT_COVER = '/default-cover.svg'

interface BookCoverProps {
  url: string | null | undefined
  title: string
  className?: string
}

/** Shows the book cover, or the default BookSpace cover when missing / broken (US-03). */
export function BookCover({ url, title, className = '' }: BookCoverProps) {
  const [failed, setFailed] = useState(false)
  const src = url && !failed ? url : DEFAULT_COVER
  return (
    <img
      src={src}
      alt={title}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`rounded-md bg-stone-200 object-cover shadow-sm ${className}`}
    />
  )
}
