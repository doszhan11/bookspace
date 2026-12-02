interface AlertProps {
  kind?: 'error' | 'success' | 'info'
  children: React.ReactNode
}

export function Alert({ kind = 'info', children }: AlertProps) {
  const colors = {
    error: 'border-red-200 bg-red-50 text-red-800',
    success: 'border-green-200 bg-green-50 text-green-800',
    info: 'border-stone-200 bg-stone-100 text-stone-700',
  }[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${colors}`}>
      {children}
    </div>
  )
}
