import { joinedMembers, withMeChanges } from './sharing-changes'
import type { InviteToMe, OwnerSharing, ShareGroup, SharingMember } from './sharing.type'

const invite = (id: string): InviteToMe => ({
  id,
  book: { id: 'b1', name: 'Home', icon: 'house', color: '#000' },
  role: 'editor',
  owner: { displayName: 'Alice', email: 'a@x' },
  wallets: [],
  expiresAt: 1,
})
const group = (bookId: string, role: 'editor' | 'viewer' = 'editor'): ShareGroup => ({
  bookId,
  book: { id: bookId, name: bookId, icon: 'house', color: '#000' },
  role,
  owner: { id: 'o', displayName: 'Owner', email: 'o@x' },
  wallets: [],
})
const member = (userId: string, email: string): SharingMember => ({
  userId,
  displayName: userId,
  email,
  role: 'editor',
  walletIds: [],
  addedAt: 1,
})
const owner = (members: SharingMember[], emails: string[]): OwnerSharing => ({
  members,
  invites: emails.map((email, i) => ({
    id: `i${i}`,
    email,
    role: 'editor',
    walletIds: [],
    createdAt: 1,
    expiresAt: 2,
    lastSentAt: 1,
  })),
  unsharedWalletIds: [],
})

describe('withMeChanges', () => {
  it('finds new invites, new roles and books gone', () => {
    const before = { invites: [invite('i1')], shares: [group('a'), group('b'), group('c')] }
    const after = {
      invites: [invite('i1'), invite('i2')],
      shares: [group('a'), group('b', 'viewer'), group('d')],
    }
    expect(withMeChanges(before, after)).toEqual({
      invited: [invite('i2')],
      roles: [group('b', 'viewer')],
      gone: [group('c')],
    })
  })

  it('finds nothing when nothing told changed', () => {
    const same = { invites: [invite('i1')], shares: [group('a')] }
    expect(withMeChanges(same, same)).toEqual({ invited: [], roles: [], gone: [] })
  })
})

describe('joinedMembers', () => {
  it('names a new member whose invite was pending, case aside', () => {
    const bob = member('bob', 'Bob@x')
    expect(joinedMembers(owner([], ['bob@x']), owner([bob], []))).toEqual([bob])
  })

  it('ignores members added otherwise and members already there', () => {
    const mom = member('mom', 'mom@x')
    const dad = member('dad', 'dad@x')
    expect(joinedMembers(owner([mom], ['mom@x']), owner([mom, dad], []))).toEqual([])
  })
})
