import { NavLink, Outlet, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Avatar } from './Avatar'
import { displayName } from '../lib/format'
import { useT } from '../i18n'
import { LangSwitcher } from './LangSwitcher'

const NAV = [
  { to: '/', key: 'nav.home' as const, icon: 'M3 11l9-8 9 8v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z' },
  { to: '/search', key: 'nav.search' as const, icon: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16l-4.3-4.3' },
  { to: '/bookshelf', key: 'nav.shelf' as const, icon: 'M4 4h4v16H4zM10 4h4v16h-4zM16 6l4-1 3 15-4 1z' },
  { to: '/friends', key: 'nav.friends' as const, icon: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0' },
  { to: '/messages', key: 'nav.messages' as const, icon: 'M4 5h16v11H8l-4 4z' },
  { to: '/clubs', key: 'nav.clubs' as const, icon: 'M12 2l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 9l6-1z' },
]

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}

export function Layout() {
  const { profile, signOut } = useAuth()
  const { t } = useT()
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-amber-100 text-amber-900' : 'text-stone-600 hover:bg-stone-100'
    }`

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2">
          <Link to="/" className="flex shrink-0 items-center gap-2 text-lg font-bold text-amber-800">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            <span className="hidden lg:inline">BookSpace</span>
          </Link>
          <nav className="hidden flex-1 items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={linkClass}>
                <Icon d={n.icon} />
                <span className="hidden lg:inline">{t(n.key)}</span>
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {profile && (
              <Link
                to={`/u/${profile.username}`}
                className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-stone-100"
                title={t('nav.myProfile')}
              >
                <Avatar url={profile.avatar_url} name={displayName(profile)} size={30} />
                <span className="max-w-24 truncate text-sm font-medium sm:max-w-40">{displayName(profile)}</span>
              </Link>
            )}
            <LangSwitcher className="hidden sm:block" />
            <NavLink to="/settings" className={linkClass} title={t('nav.settings')}>
              <Icon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L14.8 3H9.2l-.4 2.6a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.6h5.6l.4-2.6a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6c.1-.3.1-.7.1-1z" />
            </NavLink>
            <button onClick={signOut} className="btn-secondary" type="button">
              {t('common.logout')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 md:pb-10">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-stone-200 bg-white md:hidden"
        aria-label="Mobile"
      >
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) =>
              `flex min-w-0 flex-col items-center gap-0.5 px-1 py-2 text-[10px] ${isActive ? 'text-amber-800' : 'text-stone-500'}`
            }
          >
            <Icon d={n.icon} />
            <span className="w-full truncate text-center">{t(n.key)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
