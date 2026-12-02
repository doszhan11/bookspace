import type { Visibility } from '../lib/types'
import { useT } from '../i18n'

interface Props {
  value: Visibility
  onChange: (v: Visibility) => void
  id?: string
  className?: string
}

const OPTIONS: Visibility[] = ['public', 'friends', 'private']

export function VisibilitySelect({ value, onChange, id, className = '' }: Props) {
  const { t } = useT()
  return (
    <select id={id} className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value as Visibility)}>
      {OPTIONS.map((v) => (
        <option key={v} value={v}>{t(`visibility.${v}`)}</option>
      ))}
    </select>
  )
}
