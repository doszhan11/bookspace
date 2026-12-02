import { supabase } from './supabase'
import type { Post } from './types'

export const POST_SELECT =
  '*, author:profiles(id,username,display_name,avatar_url), book:books(id,title,author,cover_url)'

interface FetchOptions {
  userId?: string
  bookId?: string
  limit?: number
}

/** Posts visible to the current user (RLS applies: own + friends + public). */
export async function fetchPosts(me: string, opts: FetchOptions = {}): Promise<{ posts: Post[]; liked: Set<string> }> {
  let req = supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(opts.limit ?? 50)
  if (opts.userId) req = req.eq('user_id', opts.userId)
  if (opts.bookId) req = req.eq('book_id', opts.bookId)
  const { data, error } = await req
  if (error) throw error
  const posts = (data ?? []) as Post[]
  const liked = new Set<string>()
  if (posts.length > 0) {
    const { data: likes } = await supabase
      .from('post_likes')
      .select('post_id')
      .eq('user_id', me)
      .in('post_id', posts.map((p) => p.id))
    for (const l of (likes ?? []) as { post_id: string }[]) liked.add(l.post_id)
  }
  return { posts, liked }
}
