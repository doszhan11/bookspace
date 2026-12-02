// Row types for the BookSpace schema (mirrors supabase/migrations).

export type Visibility = 'public' | 'friends' | 'private'
export type ShelfStatus = 'want_to_read' | 'reading' | 'read'
export type FriendshipStatus = 'pending' | 'accepted' | 'rejected' | 'blocked'
export type ClubRole = 'owner' | 'mod' | 'member'
export type ReportStatus = 'open' | 'reviewed' | 'resolved'

export interface Profile {
  id: string
  username: string
  display_name: string | null
  bio: string | null
  avatar_url: string | null
  current_book_id: string | null
  active_theme_id: string | null
  activity_visibility: Visibility
  show_current_book: boolean
  created_at: string
  updated_at: string
}

export interface Book {
  id: string
  title: string
  author: string | null
  isbn: string | null
  description: string | null
  cover_url: string | null
  genre: string | null
  page_count: number | null
  external_id: string | null
  created_at: string
  text_pages: number
  text_language: TextLanguage | null
  text_source: string | null
}

export type TextLanguage = 'kk' | 'ru' | 'en'

/** One page of a book's text (reader). */
export interface BookPage {
  id: string
  book_id: string
  page_number: number
  content: string
  heading: string | null
  created_by: string | null
  created_at: string
}

export type NoteColor = 'amber' | 'green' | 'blue' | 'pink'

export interface ReadingNote {
  id: string
  user_id: string
  book_id: string
  page_number: number
  quote: string | null
  content: string
  color: NoteColor
  created_at: string
  updated_at: string
}

export interface Bookmark {
  id: string
  user_id: string
  book_id: string
  page_number: number
  label: string | null
  created_at: string
}

export interface ProfileTheme {
  id: string
  book_id: string
  background_image_url: string | null
  color_scheme: string | null
  is_visible: boolean
  created_at: string
}

export interface Friendship {
  id: string
  requester_id: string
  addressee_id: string
  status: FriendshipStatus
  created_at: string
  updated_at: string
}

export interface BookshelfItem {
  id: string
  user_id: string
  book_id: string
  status: ShelfStatus
  added_at: string
  updated_at: string
  book?: Book
}

export interface ReadingProgress {
  id: string
  user_id: string
  book_id: string
  current_page: number
  total_pages: number
  percentage: number
  visibility: Visibility
  updated_at: string
}

export interface Post {
  id: string
  user_id: string
  book_id: string | null
  content: string
  visibility: Visibility
  likes_count: number
  comments_count: number
  created_at: string
  updated_at: string
  author?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
  book?: Pick<Book, 'id' | 'title' | 'author' | 'cover_url'> | null
}

export interface Comment {
  id: string
  post_id: string
  user_id: string
  content: string
  created_at: string
  author?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
}

export interface Review {
  id: string
  user_id: string
  book_id: string
  rating: number
  review_text: string | null
  likes_count: number
  comments_count: number
  created_at: string
  updated_at: string
  author?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
  book?: Pick<Book, 'id' | 'title' | 'author' | 'cover_url'>
}

export interface ReviewComment {
  id: string
  review_id: string
  user_id: string
  content: string
  created_at: string
  author?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
}

export interface Conversation {
  id: string
  type: 'direct'
  created_at: string
  updated_at: string
}

export interface PrivateMessage {
  id: string
  conversation_id: string
  sender_id: string
  content: string
  created_at: string
  read_at: string | null
}

export interface Badge {
  id: string
  name: string
  image_url: string | null
  description: string | null
}

export interface BookClub {
  id: string
  owner_id: string
  badge_id: string | null
  name: string
  visibility: 'public' | 'private'
  created_at: string
  updated_at: string
  badge?: Badge | null
}

export interface ClubMember {
  id: string
  club_id: string
  user_id: string
  role: ClubRole
  joined_at: string
  profile?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
}

export interface ClubDiscussion {
  id: string
  club_id: string
  created_by: string
  book_id: string | null
  title: string
  created_at: string
  book?: Pick<Book, 'id' | 'title' | 'author' | 'cover_url'> | null
}

export interface ClubMessage {
  id: string
  discussion_id: string
  user_id: string
  content: string
  created_at: string
  author?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
}

export const SHELF_STATUSES: ShelfStatus[] = ['want_to_read', 'reading', 'read']

export const SHELF_LABELS: Record<ShelfStatus, string> = {
  want_to_read: 'Want to Read',
  reading: 'Reading',
  read: 'Read',
}

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  public: 'Public',
  friends: 'Friends only',
  private: 'Only me',
}
