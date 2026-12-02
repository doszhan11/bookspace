export function Spinner({ full = false }: { full?: boolean }) {
  const ring = (
    <div
      className="h-7 w-7 animate-spin rounded-full border-2 border-stone-300 border-t-amber-700"
      role="status"
      aria-label="Loading"
    />
  )
  if (full) return <div className="flex min-h-screen items-center justify-center">{ring}</div>
  return <div className="flex justify-center py-8">{ring}</div>
}
