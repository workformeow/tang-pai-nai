import type { LiveChannel, LiveMessage, LiveSharingMessage } from './live.type'

export const userChannel = (userId: string): `user:${string}` => `user:${userId}`
export const bookChannel = (bookId: string): LiveChannel => `book:${bookId}`

/** Sharing rule 17: "your sharing changed" for each user, once. */
export const sharingPokes = (userIds: readonly string[]): LiveSharingMessage[] =>
  [...new Set(userIds)].map((userId) => ({ channel: userChannel(userId), sharing: true }))

/** The event a message is sent under: Ably's message name, the SSE `event:`. */
export const liveEventOf = (message: LiveMessage): 'poke' | 'sharing' =>
  'poke' in message ? 'poke' : 'sharing'

/** What the message carries: the poke (rule 4), or nothing for a sharing change. */
export const liveDataOf = (message: LiveMessage): Record<string, unknown> =>
  'poke' in message ? { ...message.poke } : {}
