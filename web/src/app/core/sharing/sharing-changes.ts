import type {
  InviteToMe,
  OwnerSharing,
  ShareGroup,
  SharedWithMe,
  SharingMember,
} from './sharing.type'

/** What changed for me between two reads of `/sharing/with-me` (sharing rule 17). */
export interface WithMeChanges {
  /** Invites that weren't there before. */
  invited: InviteToMe[]
  /** Books still shared with me, with a new role. */
  roles: ShareGroup[]
  /** Books no longer shared with me. */
  gone: ShareGroup[]
}

/**
 * Sharing rule 17: the differences that are told. e.g. `withMeChanges(before, after)` with one new
 * invite → `{ invited: [that invite], roles: [], gone: [] }`
 */
export const withMeChanges = (before: SharedWithMe, after: SharedWithMe): WithMeChanges => {
  const known = new Set(before.invites.map((invite) => invite.id))
  const now = new Map(after.shares.map((group) => [group.bookId, group]))
  return {
    invited: after.invites.filter((invite) => !known.has(invite.id)),
    roles: before.shares.flatMap((group) => {
      const next = now.get(group.bookId)
      return next && next.role !== group.role ? [next] : []
    }),
    gone: before.shares.filter((group) => !now.has(group.bookId)),
  }
}

/**
 * Sharing rule 17, the owner's side: members who joined by answering an invite this device had
 * seen pending. e.g. an invite to `b@x.com` before, a member `b@x.com` after → `[that member]`
 */
export const joinedMembers = (before: OwnerSharing, after: OwnerSharing): SharingMember[] => {
  const invited = new Set(before.invites.map((invite) => invite.email))
  const members = new Set(before.members.map((member) => member.userId))
  return after.members.filter(
    (member) => invited.has(member.email.toLowerCase()) && !members.has(member.userId)
  )
}
