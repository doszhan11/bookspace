import type { Badge } from '../lib/types'

export function BadgeIcon({ badge, size = 40 }: { badge: Badge | null | undefined; size?: number }) {
  if (!badge) return null
  const style = { width: size, height: size, fontSize: size * 0.45 }
  if (badge.image_url) {
    return <img src={badge.image_url} alt={badge.name} title={badge.description ?? badge.name} style={style} className="rounded-full object-cover ring-2 ring-amber-300" />
  }
  return (
    <span style={style} title={badge.description ?? badge.name} className="inline-flex items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-amber-700 font-bold text-white ring-2 ring-amber-200">
      {badge.name.charAt(0).toUpperCase()}
    </span>
  )
}
