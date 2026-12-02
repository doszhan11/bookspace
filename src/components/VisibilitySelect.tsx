import { VISIBILITY_LABELS, type Visibility } from '../lib/types'

interface Props {
  value: Visibility
  onChange: (v: Visibility) => void
  id?: string
  className?: string
}

export function VisibilitySelect({ value, onChange, id, className = '' }: Props) {
  return (
    <select id={id} className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value as Visibility)}>
      {(Object.keys(VISIBILITY_LABELS) as Visibility[]).map((v) => (
        <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
      ))}
    </select>
  )
}
