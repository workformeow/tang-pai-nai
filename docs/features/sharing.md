# Family sharing

> Status: **Built (16.1, 16.2, live updates #31)** — API `src/features/sharing/`, sync push
> (`core/database/wallet-access`); web `core/sharing`, `features/account` (Account › แชร์กระเป๋า),
> the book switcher and `layout/shared-book-step`.
> Mock-ups: [mockups/sharing.html](mockups/sharing.html) (16.1, round 2),
> [mockups/sharing-16.2.html](mockups/sharing-16.2.html) (16.2, round 2),
> [mockups/sharing-live.html](mockups/sharing-live.html) (#31, round 1),
> [mockups/sharing-add-3.html](mockups/sharing-add-3.html) (Account › แชร์กระเป๋า, 1C).

## Purpose

An owner shares some wallets of one book with family members, who see them online. #16 is two
parts: **16.1** = invitations, members and a read-only view of shared wallets; **16.2** = the
owner's book appears in the member's **book switcher** and works like their own (the same
tabs, ➕ and transaction sheet), **online only**; an editor adds, edits and deletes transactions
there (owner's choice at the start of 16.2, mock-up round 2).

## Out of scope

- Members writing anything but **transactions** of a shared wallet: no wallets, categories,
  transfers, debts, events or recurring rules. Nothing of a shared book works offline.
- Sharing a whole book, categories, rules, debts, events or tags ([tag.md](tag.md) rule 8: an
  editor's edit keeps the row's stored tags). Shared wallets count in **no**
  report or total of the member (report.md: own wallets only).
- Looking at a whole book without an account: a link does that ([book-link.md](book-link.md)), listed
  on the same page.
- Joining by link: an invitation is matched on the **verified email** only (auth.md).

## Data model

Schema: `api/src/core/database/schema/sharing.ts` (invites) and `wallet.ts` (members). Both are
**server only**, never synced; the web keeps what it reads in memory (offline-sync rule 15).

- **transactions.addedBy** (16.2, nullable, no FK): the member who added the row; `null` = the
  owner. Set by the server, never by a device; kept by every later write.
- **wallet_members** (from #6): `walletId`, `userId`, `role` (`editor` | `viewer`), `addedAt`.
  One row per shared wallet. A **member** below is one person on one book of the owner: the
  rows of that user on that book's wallets, all with **one role**.
- **wallet_invites**: `id`, `bookId` (FK, cascade), `ownerId` (FK users, cascade), `email`
  (trimmed, lower case), `role`, `walletIds` (JSON array), `createdAt`, `expiresAt`, `lastSentAt`.
  Unique (`bookId`, `email`). Rows go away when answered, cancelled or expired.

## Business rules

1. Only the wallet's owner manages sharing, per book (the one selected in the app). A member is
   a person with one role over the wallets the owner ticked; changing the role changes it for all.
2. An invite holds an email, a role (default `editor`) and at least one **open, live** wallet of
   that book (all ticked by default; archived wallets aren't offered). New wallets are **not**
   shared automatically: the owner ticks them later (the page lists wallets shared with nobody).
3. No invite to yourself, to someone already a member of that book, or a second pending one
   for the same book and email (`409`). At most **10 people per book**, members and pending
   invites together.
4. Each send (invite or resend) mails the invitee once: the inviter's display name and the wallet
   names, no free text; the link only opens sign-in with the email filled in
   (`/auth/sign-in?email=…`) and grants nothing. Limits: **10 sends per owner per day**, a
   **10-minute** cooldown per invite for resend, and every send counts toward
   `EMAIL_DAILY_LIMIT`. A refused send creates nothing.
5. An invite **expires after 14 days** (resend doesn't extend it). Expired rows are ignored
   everywhere, deleted on the next invite write, and deleted by the daily auth cleanup 7 days
   after they expire ([auth.md](auth.md) rule 20), so an unanswered address doesn't stay.
6. A signed-in user sees the pending invites addressed to their **verified** email (exact,
   case-insensitive), wherever they signed in from. Nothing joins until they **accept**; decline
   deletes the invite. Accepting adds the invite's wallets that are still open and live (none
   left → `409`, invite deleted). The web's "รับคำเชิญเข้าสมุด … แล้ว" toast has "เปิดสมุด",
   which opens that book at once; a user with no own book also reaches it from the switcher
   (book.md rule 5, #31).
7. The owner can change a member's role and wallets (an empty set removes them) or remove them;
   the member can **leave** all wallets of that owner's book at once. Every change takes
   effect on the member's next request (rule 16 of offline-sync).
8. A member sees a shared wallet while it is live and **not archived** and its book is live;
   otherwise it is gone for them (`404`), membership rows stay until the owner changes them.
9. What a member reads of a shared book (`GET /sharing/with-me/:bookId/rows`): the book
   (name, icon, colour), the owner, their role, the people who added rows (names), the shared
   wallets (name, icon, colour, currency, hidden categories, archived = gone), the owner's
   categories of that book, and the wallets' **transactions** (tombstones included, by
   `changeSeq` like a pull). Transfers and debt entries are **not listed**: their money is folded
   into the wallet's `initialBalance`, so balances stay right. No events, recurring rules, debts
   or other wallets.
10. A shared book is **online only**: the switcher's "แชร์กับฉัน" group is disabled offline or
    while the server is down, and a shared book in use shows a blocked screen until it is back
    (no old data). Opening the app always starts on an own book.
11. An **editor** adds, edits and deletes transactions of the shared wallets (any income /
    expense row, the owner's too) through `POST /sync/push`, sent at once, never queued. A
    **viewer** reads only (➕ and the sheet's save / delete are off).
12. On push, an editor's row is stored as the owner's (`userId` = the owner, so it syncs to the
    owner's devices), `updatedBy` = the editor, `addedBy` = the editor on a create; fields the
    editor can't see (`eventId`, `recurringId`, `debtId`) keep the stored values (null on a
    create). The wallet must be shared with them as editor, before and after a move, and the
    category must be one of the owner's of that book (the usual check, as the owner).
13. An editor's update or delete needs `baseSeq` = the row's current `changeSeq`; otherwise it's
    `rejected` with `STALE` (the web reloads and says "รายการนี้เพิ่งถูกแก้ไข"). A wallet no
    longer shared with them as editor is `rejected` with `NOT_SHARED` (the web says so and goes
    back to an own book).
14. **Owner wins**: when the owner's push conflicts (older `baseSeq`) with a version an editor
    wrote, the owner's version wins whatever the times, even over the editor's delete (the row
    comes back); the editor gets no notice (they see it on the next load). Between the owner's
    own devices rule 12 of offline-sync is unchanged.
15. The owner sees "เพิ่มโดย <name>" on rows with `addedBy`, offline too; the name comes from the
    book's members once read online (`GET /sharing/books/:id`), else "อดีตสมาชิก" (was
    "สมาชิก" until #21). #21 widened this to everyone in the share and added "แก้ไขโดย", plus
    an activity page: [shared-activity.md](shared-activity.md) rule 6.
16. A member removed while using the book is told and goes back to an own book: on a push
    answered `NOT_SHARED` (rule 13), a read answered `404` (rule 8), or a live update (rule 17).
17. **Live updates** (#31, owner 2026-12): after a sharing change is stored, the API sends a
    `sharing` message on the `user:<id>` live channel of each person it concerns
    ([live-sync.md](live-sync.md) rule 14). It carries nothing; an open app reads
    `GET /sharing/with-me` again (and the owner's view of every book it has read this
    session), compares, and says what changed:

    | Change                               | Poked             | The open app                                              |
    | ------------------------------------ | ----------------- | --------------------------------------------------------- |
    | Invite (a verified, signed-up email) | invitee           | Account tab dot; toast "<owner> เชิญคุณเข้าสมุด <book>" + ดู   |
    | Cancel                               | invitee           | the dot and the card go, no toast                         |
    | Accept                               | owner, invitee    | owner: toast "<name> รับคำเชิญเข้าสมุด <book> แล้ว" (+ ดู)      |
    | Decline, leave                       | owner, the member | the owner's page updates, no toast                        |
    | Role changed                         | member            | toast "สิทธิ์ของคุณในสมุด <book> เปลี่ยนเป็น<role>"; book re-read |
    | Wallets changed (some left)          | member            | the switcher and the book in use update, no toast         |
    | Removed (or every wallet taken off)  | member            | in that book: back to an own book + toast; else no toast  |

    A toast with ดู stays 8 s and leads to Account › แชร์กระเป๋า (no ดู while it is open); it
    never opens anything by itself. Several new invites at once are one toast ("มีคำเชิญใหม่ 2
    รายการ"). A first read of the session (app opened, back online) has nothing to compare and
    tells nothing: the dot is enough. The device that made the change already read the result,
    so it shows no second toast. The owner hears of an accepted invite only from a book whose
    sharing this device has read this session. A resend pokes nobody; no web push while the app
    is closed.

## Endpoints

All behind `authenticate`; anything the caller may not see is `404`.

| Method | Path                                     | What                                                             |
| ------ | ---------------------------------------- | ---------------------------------------------------------------- |
| GET    | `/sharing/books/:bookId`                 | Owner: members, pending invites, unshared wallets                |
| POST   | `/sharing/books/:bookId/invites`         | Owner: invite `{ email, role, walletIds, lang }`                 |
| POST   | `/sharing/invites/:id/resend`            | Owner: send the mail again `{ lang }`                            |
| DELETE | `/sharing/invites/:id`                   | Owner: cancel                                                    |
| PUT    | `/sharing/books/:bookId/members/:userId` | Owner: `{ role, walletIds }` (empty = remove)                    |
| DELETE | `/sharing/books/:bookId/members/:userId` | Owner: remove                                                    |
| GET    | `/sharing/with-me`                       | Member: invites to me (with their book) + shares grouped by book |
| POST   | `/sharing/invites/:id/accept`            | Member: accept                                                   |
| POST   | `/sharing/invites/:id/decline`           | Member: decline                                                  |
| DELETE | `/sharing/with-me/:bookId`               | Member: leave that owner's book                                  |
| GET    | `/sharing/with-me/:bookId/rows`          | Member: a shared book's rows `?since=&limit=`                    |

Error codes: `SHARE_SELF`, `SHARE_ALREADY_MEMBER`, `SHARE_INVITE_PENDING` (409),
`SHARE_MEMBER_LIMIT` (409), `SHARE_WALLETS_INVALID` (422), `SHARE_INVITE_EMPTY` (409),
`SHARE_DAILY_LIMIT` / `SHARE_RESEND_COOLDOWN` / `RATE_LIMITED` (429 with `Retry-After`).
Push results for editors (16.2): `rejected` with `STALE` or `NOT_SHARED`.

## Web screens

- **Account › แชร์กระเป๋า** (`/account/sharing`, a row under หมวดหมู่ with the current book
  and how many people): invites to me (accept / decline); two cards, "เชิญสมาชิก" and "สร้างลิงก์"
  ([book-link.md](book-link.md)), each saying what it gives and whether an account is needed; **one
  list**, "ใครเข้าถึงสมุด … ได้บ้าง (n)": members (role, how many wallets), pending invites (tagged
  รอตอบรับ), then links, or "มีแค่คุณคนเดียว" once everything is read; a card per wallet shared with
  nobody; and "แชร์กับฉัน (n)" grouped by owner (⋮ leave). Emails and expiry dates are in the sheets. Sheets: invite (email, role, wallet checklist) and member /
  pending invite (role, wallets, save; ⋮ remove, or resend / cancel). A badge on the row and a
  dot on the Account tab while invites to me are pending. Live updates and their toasts: rule 17.
- **Book switcher** (16.2): the own books, then "แชร์กับฉัน": one row per owner's book
  (name · ของ <owner> · how many wallets · role). Picking one makes every tab show it:
  Transactions (the shared wallets), Finance (their total and กิจกรรม; no cards or other rows),
  Reports ("รายงานดูได้เฉพาะสมุดของคุณ"); ➕ and a row open the usual transaction sheet (no
  event or repeat rows and no transfer switch: none are shared). Offline: the group is disabled, a shared book in use
  shows "ใช้งานไม่ได้ขณะออฟไลน์" with a way back. 16.1's "แชร์กับฉัน" section of the Wallets tab
  and `/wallets/shared/:id` are gone.
- The data lives in `SharingService` (memory only), loaded after the shell's first render with a
  dynamic `import()`; it is cleared when the user changes or signs out. A shared book's rows
  are put in **TEMP tables** of the in-memory database that shadow the synced ones while it is
  in use: the screens read them unchanged, and the saved snapshot (the `main` schema only) never
  holds them (offline-sync rule 15). Own sync rounds wait while a shared book is in use.
- **Look** (moved from DESIGN.md, 2026-12-12; mock-ups `sharing.html`, `sharing-16.2.html`):
  people are list rows with an initial in a muted circle, their role and wallets on the second line;
  an invite to me is a `bg-brand/10` card with ปฏิเสธ (outline) and รับคำเชิญ (filled); wallets
  shared with nobody are `bg-brand/10` cards too; the invite / member sheet has a segmented role
  with one hint line under it, then the wallets as a switch list. Offline a `bg-destructive/10`
  line says so and every action is disabled; pending invites put a small `bg-destructive` dot on
  the Account tab icon. In the switch sheet a shared book's row has a role tag and "ของ <owner> ·
  n กระเป๋า" with a users icon, the group dimmed offline. In use, every screen is the **same as an
  own book's**: the header's book switcher wears a small people badge (its label says "ของ
  <owner>"), what isn't shared is simply not there, and where nothing can show an empty state
  says why with an outline "กลับไปสมุดของฉัน". A row an editor added carries a muted "เพิ่มโดย
  <name>" line (users icon, `text-xs`).

## Interactions

- Reads `wallets`, `books`, `categories`, `transactions`, `transfers`, `debts`,
  `debt_entries`, `users` and `rate_limit_buckets` through `@/core/database/schema`, never other
  features; transfers and debts per wallet (rule 9) are `@/core/database/other-money`, shared with
  book links.
- Sync (16.2): who may write a wallet is `@/core/database/wallet-access` (`walletAccess`), read by
  `features/sync`; the transactions handler's `shared` hook says which fields an editor keeps.
- Auth: the invitee signs in the usual way; matching uses `users.email` + `emailVerifiedAt`.
