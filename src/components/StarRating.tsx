interface Props {
  value: number
  onChange?: (v: number) => void
  size?: 'sm' | 'md'
}

export function StarRating({ value, onChange, size = 'md' }: Props) {
  const cls = size === 'sm' ? 'text-base' : 'text-2xl'
  return (
    <span className={`inline-flex ${cls} leading-none`} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          className={`${n <= value ? 'text-amber-500' : 'text-stone-300'} ${onChange ? 'cursor-pointer hover:text-amber-600' : 'cursor-default'}`}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
        >
          ★
        </button>
      ))}
    </span>
  )
}
