import { supabase } from './supabase'
import type { Friendship } from './types'

export type FriendState =
  | { kind: 'none' }
  | { kind: 'pending_out'; row: Friendship }
  | { kind: 'pending_in'; row: Friendship }
  | { kind: 'friends'; row: Friendship }
  | { kind: 'rejected_out'; row: Friendship }
  | { kind: 'rejected_in'; row: Friendship }
  | { kind: 'blocked_by_me'; row: Friendship }

export async function getFriendship(me: string, other: string): Promise<Friendship | null> {
  const { data } = await supabase
    .from('friendships')
    .select('*')
    .or(`and(requester_id.eq.${me},addressee_id.eq.${other}),and(requester_id.eq.${other},addressee_id.eq.${me})`)
    .maybeSingle()
  return (data as Friendship | null) ?? null
}

export function friendState(row: Friendship | null, me: string): FriendState {
  if (!row) return { kind: 'none' }
  const iRequested = row.requester_id === me
  switch (row.status) {
    case 'accepted':
      return { kind: 'friends', row }
    case 'pending':
      return iRequested ? { kind: 'pending_out', row } : { kind: 'pending_in', row }
    case 'rejected':
      return iRequested ? { kind: 'rejected_out', row } : { kind: 'rejected_in', row }
    case 'blocked':
      // RLS hides rows where someone else blocked me, so a visible row means I blocked them
      return { kind: 'blocked_by_me', row }
  }
}

export async function sendFriendRequest(me: string, other: string) {
  return supabase.from('friendships').insert({ requester_id: me, addressee_id: other, status: 'pending' })
}
export async function resendFriendRequest(id: string) {
  return supabase.from('friendships').update({ status: 'pending' }).eq('id', id)
}
export async function acceptFriendRequest(id: string) {
  return supabase.from('friendships').update({ status: 'accepted' }).eq('id', id)
}
export async function rejectFriendRequest(id: string) {
  return supabase.from('friendships').update({ status: 'rejected' }).eq('id', id)
}
export async function removeFriendship(id: string) {
  return supabase.from('friendships').delete().eq('id', id)
}
export async function blockUser(me: string, other: string, existing: Friendship | null) {
  if (existing) return supabase.from('friendships').update({ status: 'blocked' }).eq('id', existing.id)
  return supabase.from('friendships').insert({ requester_id: me, addressee_id: other, status: 'blocked' })
}
