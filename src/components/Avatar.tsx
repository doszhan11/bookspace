interface AvatarProps {
  url: string | null | undefined
  name: string | null | undefined
  size?: number
  className?: string
}

export function Avatar({ url, name, size = 40, className = '' }: AvatarProps) {
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?'
  const style = { width: size, height: size, fontSize: size * 0.42 }
  if (url) {
    return (
      <img
        src={url}
        alt={name ?? 'avatar'}
        style={style}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    )
  }
  return (
    <div
      style={style}
      className={`flex shrink-0 items-center justify-center rounded-full bg-amber-100 font-semibold text-amber-800 ${className}`}
      aria-label={name ?? 'avatar'}
    >
      {initial}
    </div>
  )
}
