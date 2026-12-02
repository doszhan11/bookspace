import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useT } from '../i18n'

type Target =
  | { type: 'user'; reportedUserId: string }
  | { type: 'post'; id: string; reportedUserId: string }
  | { type: 'comment'; id: string; reportedUserId: string }
  | { type: 'review'; id: string; reportedUserId: string }

/** "Report" control for posts, comments, reviews and profiles. */
export function ReportButton({ target, className = '' }: { target: Target; className?: string }) {
  const { user } = useAuth()
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  if (!user || user.id === target.reportedUserId) return null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('busy')
    const { error } = await supabase.from('reports').insert({
      reporter_id: user!.id,
      reported_user_id: target.reportedUserId,
      reason: reason.trim(),
      post_id: target.type === 'post' ? target.id : null,
      comment_id: target.type === 'comment' ? target.id : null,
      review_id: target.type === 'review' ? target.id : null,
    })
    setState(error ? 'error' : 'done')
    if (!error) setTimeout(() => { setOpen(false); setState('idle'); setReason('') }, 1500)
  }

  return (
    <span className={`relative inline-block ${className}`}>
      <button type="button" className="text-xs text-stone-400 hover:text-red-700" onClick={() => setOpen((o) => !o)}>
        {t('common.report')}
      </button>
      {open && (
        <form onSubmit={submit} className="absolute right-0 z-10 mt-1 w-64 rounded-lg border border-stone-200 bg-white p-3 shadow-lg">
          <label className="label">{t('report.why', { type: t(`report.type.${target.type}`) })}</label>
          <textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={1000} />
          {state === 'done' && <p className="mt-1 text-xs text-green-700">{t('report.sent')}</p>}
          {state === 'error' && <p className="mt-1 text-xs text-red-700">{t('report.failed')}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
            <button type="submit" className="btn-danger px-2 py-1 text-xs" disabled={state === 'busy' || !reason.trim()}>{t('common.send')}</button>
          </div>
        </form>
      )}
    </span>
  )
}
