import type { ReactNode } from 'react'
import { LangSwitcher } from './LangSwitcher'

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-amber-50 via-stone-50 to-stone-100 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/favicon.svg" alt="" className="h-9 w-9" />
            BookSpace
          </div>
          <LangSwitcher />
        </div>
        <div className="card p-6">
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="mb-5 text-sm text-stone-500">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
