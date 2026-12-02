import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { LoginPage } from './pages/LoginPage'
import { SignupPage } from './pages/SignupPage'
import { HomePage } from './pages/HomePage'
import { SearchPage } from './pages/SearchPage'
import { BookPage } from './pages/BookPage'
import { BookshelfPage } from './pages/BookshelfPage'
import { ProfilePage } from './pages/ProfilePage'
import { EditProfilePage } from './pages/EditProfilePage'
import { FriendsPage } from './pages/FriendsPage'
import { MessagesPage } from './pages/MessagesPage'
import { ClubsPage } from './pages/ClubsPage'
import { ClubPage } from './pages/ClubPage'
import { DiscussionPage } from './pages/DiscussionPage'
import { SettingsPage } from './pages/SettingsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ReaderPage } from './pages/ReaderPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route element={<ProtectedRoute />}>
        {/* the reader has its own chrome, so it sits outside the main layout */}
        <Route path="/read/:id" element={<ReaderPage />} />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/books/:id" element={<BookPage />} />
          <Route path="/bookshelf" element={<BookshelfPage />} />
          <Route path="/profile" element={<Navigate to="/profile/edit" replace />} />
          <Route path="/profile/edit" element={<EditProfilePage />} />
          <Route path="/u/:username" element={<ProfilePage />} />
          <Route path="/friends" element={<FriendsPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/messages/:conversationId" element={<MessagesPage />} />
          <Route path="/clubs" element={<ClubsPage />} />
          <Route path="/clubs/:id" element={<ClubPage />} />
          <Route path="/clubs/:id/discussions/:discussionId" element={<DiscussionPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
