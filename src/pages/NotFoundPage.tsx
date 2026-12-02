import { Link } from 'react-router-dom'
import { useT } from '../i18n'

export function NotFoundPage() {
  const { t } = useT()
  return (
    <div className="py-20 text-center">
      <h1 className="text-2xl font-bold">{t('notFound.title')}</h1>
      <Link to="/" className="btn-primary mt-4">{t('notFound.home')}</Link>
    </div>
  )
}
