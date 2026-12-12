import { openTestDatabase } from './testing-db'

/** Back to before schema step 18 (#28 tags). */
const UNDO_STEP_18 = `DROP TABLE tags; ALTER TABLE transactions DROP COLUMN tag_ids;
  ALTER TABLE recurring_rules DROP COLUMN tag_ids`

/** Back to before schema step 17 (#27): an older snapshot archives categories. */
const UNDO_STEP_17 = `ALTER TABLE categories RENAME COLUMN is_hidden TO is_archived;
  ALTER TABLE wallets RENAME COLUMN unused_category_ids TO hidden_category_ids`

/** Back to before schema step 16 (books): an older snapshot calls them profiles. */
const UNDO_STEP_16 = `ALTER TABLE books RENAME TO profiles;
  DROP INDEX wallets_book; ALTER TABLE wallets RENAME COLUMN book_id TO profile_id;
  CREATE INDEX wallets_profile ON wallets (profile_id);
  DROP INDEX categories_book; ALTER TABLE categories RENAME COLUMN book_id TO profile_id;
  CREATE INDEX categories_profile ON categories (profile_id);
  DROP INDEX transactions_book_day; ALTER TABLE transactions RENAME COLUMN book_id TO profile_id;
  CREATE INDEX transactions_profile_day ON transactions (profile_id, occurred_on);
  DROP INDEX transfers_book_day; ALTER TABLE transfers RENAME COLUMN book_id TO profile_id;
  CREATE INDEX transfers_profile_day ON transfers (profile_id, occurred_on);
  DROP INDEX recurring_rules_book; ALTER TABLE recurring_rules RENAME COLUMN book_id TO profile_id;
  CREATE INDEX recurring_rules_profile ON recurring_rules (profile_id);
  DROP INDEX debts_book; ALTER TABLE debts RENAME COLUMN book_id TO profile_id;
  CREATE INDEX debts_profile ON debts (profile_id);
  DROP INDEX debt_entries_book_day; ALTER TABLE debt_entries RENAME COLUMN book_id TO profile_id;
  CREATE INDEX debt_entries_profile_day ON debt_entries (profile_id, occurred_on);
  DROP INDEX events_book; ALTER TABLE events RENAME COLUMN book_id TO profile_id;
  CREATE INDEX events_profile ON events (profile_id)`

/** Back to before schema step 12 (#13): an older snapshot has no debts. */
const UNDO_STEP_12 = `DROP TABLE debts; DROP TABLE debt_entries;
  DROP INDEX transactions_debt; ALTER TABLE transactions DROP COLUMN debt_id;
  DROP INDEX recurring_rules_debt; ALTER TABLE recurring_rules DROP COLUMN debt_id`

/** Back to before schema step 14 (#16.2): an older snapshot has no transactions.added_by. */
const UNDO_STEP_14 = `ALTER TABLE transactions DROP COLUMN added_by`

/** Back to before schema step 15 (credit card): an older snapshot's wallets have no flag. */
const UNDO_STEP_15 = `ALTER TABLE wallets DROP COLUMN is_credit_card`

/** Back to before schema step 13 (#14): an older snapshot has no events. */
const UNDO_STEP_13 = `DROP TABLE events;
  DROP INDEX transactions_event; ALTER TABLE transactions DROP COLUMN event_id`

describe('LocalDatabase', () => {
  it('creates every table of the current schema', async () => {
    const db = await openTestDatabase()
    const tables = db
      .selectObjects(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
      .map((row) => row['name'])
    expect(tables).toEqual(
      expect.arrayContaining([
        'categories',
        'currencies',
        'outbox',
        'books',
        'sync_meta',
        'sync_notices',
        'recurring_rules',
        'debts',
        'debt_entries',
        'events',
        'tags',
        'transactions',
        'transfers',
        'wallets',
      ])
    )
    expect(tables).not.toContain('sync_probes')
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    db.close()
  })

  it('brings a 4a.1 snapshot (schema step 1) up to date and keeps its data', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec('DROP TABLE recurring_rules')
    old.exec('DROP TABLE transfers')
    old.exec(
      'DROP TABLE currencies; DROP TABLE outbox; DROP TABLE sync_notices; DROP TABLE profiles; DROP TABLE wallets; DROP TABLE categories; DROP TABLE transactions'
    )
    old.exec('PRAGMA user_version = 1')
    old.exec(`INSERT INTO sync_meta (key, value) VALUES ('deviceId', 'd1')`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue(`SELECT value FROM sync_meta WHERE key = 'deviceId'`)).toBe('d1')
    expect(db.selectValue('SELECT count(*) FROM outbox')).toBe(0)
    expect(db.selectValue('SELECT count(*) FROM books')).toBe(0)
    expect(db.selectValue('SELECT count(*) FROM wallets')).toBe(0)
    expect(db.selectValue('SELECT count(*) FROM categories')).toBe(0)
    expect(db.selectValue('SELECT count(*) FROM transactions')).toBe(0)
    db.close()
  })

  it('drops the dev-only sync_probes with its ops and notices (step 5), keeping the rest', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec('DROP TABLE recurring_rules')
    old.exec('DROP TABLE transfers')
    old.exec(`DROP TABLE transactions;
      DROP TABLE categories;
      ALTER TABLE wallets DROP COLUMN hidden_category_ids;
      CREATE TABLE sync_probes (id TEXT PRIMARY KEY, title TEXT NOT NULL) STRICT;
      INSERT INTO sync_probes VALUES ('p1', 'Tea');
      INSERT INTO outbox (op_id, tbl, row_id, op, row, created_at)
        VALUES ('o1', 'sync_probes', 'p1', 'upsert', '{}', 1), ('o2', 'profiles', 'x', 'upsert', '{}', 1);
      INSERT INTO sync_notices (id, tbl, row_id, previous, created_at)
        VALUES ('n1', 'sync_probes', 'p1', '{}', 1), ('n2', 'profiles', 'x', '{}', 1);
      PRAGMA user_version = 4`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue(`SELECT count(*) FROM sqlite_master WHERE name = 'sync_probes'`)).toBe(0)
    expect(db.selectObjects('SELECT op_id FROM outbox')).toEqual([{ op_id: 'o2' }])
    expect(db.selectObjects('SELECT id FROM sync_notices')).toEqual([{ id: 'n2' }])
    db.close()
  })

  it('adds categories (step 6) to a 6.2 snapshot', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec('DROP TABLE recurring_rules')
    old.exec('DROP TABLE transfers')
    old.exec(`DROP TABLE transactions;
      DROP TABLE categories;
      ALTER TABLE wallets DROP COLUMN hidden_category_ids;
      INSERT INTO sync_meta (key, value) VALUES ('deviceId', 'd1');
      PRAGMA user_version = 5`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue('SELECT count(*) FROM categories')).toBe(0)
    expect(db.selectValue(`SELECT value FROM sync_meta WHERE key = 'deviceId'`)).toBe('d1')
    db.close()
  })

  it('adds wallets.hidden_category_ids (step 7) to a 7.1 snapshot, [] for its wallets', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec('DROP TABLE recurring_rules')
    old.exec('DROP TABLE transfers')
    old.exec(`DROP TABLE transactions;
      ALTER TABLE categories DROP COLUMN merged_into_id;
      ALTER TABLE wallets DROP COLUMN hidden_category_ids;
      INSERT INTO wallets (id, profile_id, name, currency_code, initial_balance, icon, color,
        exclude_from_total, is_archived, sort_order, created_at, updated_at)
        VALUES ('w1', 'p1', 'Cash', 'THB', 0, 'lucideWallet', '#16a34a', 0, 0, 0, 1, 1);
      PRAGMA user_version = 6`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue('SELECT unused_category_ids FROM wallets')).toBe('[]')
    db.close()
  })

  it('adds transactions (step 8) with its indexes to a 7.2 snapshot', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec('DROP TABLE recurring_rules')
    old.exec('DROP TABLE transfers')
    old.exec(`DROP TABLE transactions;
      ALTER TABLE categories DROP COLUMN merged_into_id;
      INSERT INTO sync_meta (key, value) VALUES ('deviceId', 'd1');
      PRAGMA user_version = 7`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue('SELECT count(*) FROM transactions')).toBe(0)
    expect(
      db
        .selectObjects(
          `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'transactions'
            AND name NOT LIKE 'sqlite_%' ORDER BY name`
        )
        .map((row) => row['name'])
    ).toEqual([
      'transactions_book_day',
      'transactions_category',
      'transactions_debt',
      'transactions_event',
      'transactions_wallet',
    ])
    db.close()
  })

  it('adds categories.merged_into_id (step 10) to a #9 snapshot, null for its categories', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec(`DROP TABLE recurring_rules;
      ALTER TABLE transactions DROP COLUMN recurring_id;
      ALTER TABLE transfers DROP COLUMN recurring_id;
      ALTER TABLE categories DROP COLUMN merged_into_id;
      INSERT INTO categories (id, profile_id, type, parent_id, name, icon, color, is_archived,
        sort_order, created_at, updated_at)
        VALUES ('c1', 'p1', 'expense', NULL, 'Food', 'lucideShapes', '#475569', 0, 0, 1, 1);
      PRAGMA user_version = 9`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue('SELECT merged_into_id FROM categories')).toBeNull()
    db.close()
  })

  it('adds recurring_rules and recurring_id (step 11) to a 7.3 snapshot, null for its rows', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec(`DROP TABLE recurring_rules;
      ALTER TABLE transactions DROP COLUMN recurring_id;
      ALTER TABLE transfers DROP COLUMN recurring_id;
      INSERT INTO transactions (id, profile_id, wallet_id, category_id, amount, occurred_on, note,
        exclude_from_report, created_at, updated_at)
        VALUES ('t1', 'p1', 'w1', 'c1', 100, '2026-11-01', '', 0, 1, 1);
      PRAGMA user_version = 10`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue('SELECT recurring_id FROM transactions')).toBeNull()
    expect(db.selectValue('SELECT count(*) FROM recurring_rules')).toBe(0)
    db.close()
  })

  it('adds debts, debt_entries and debt_id (step 12) to a #12 snapshot, null for its rows', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(UNDO_STEP_12)
    old.exec(`INSERT INTO transactions (id, profile_id, wallet_id, category_id, amount, occurred_on,
        note, exclude_from_report, created_at, updated_at)
        VALUES ('t1', 'p1', 'w1', 'c1', 100, '2026-11-01', '', 0, 1, 1);
      PRAGMA user_version = 11`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue('SELECT debt_id FROM transactions')).toBeNull()
    expect(db.selectValue('SELECT count(*) FROM debts')).toBe(0)
    expect(db.selectValue('SELECT count(*) FROM debt_entries')).toBe(0)
    db.close()
  })

  it('adds events and event_id (step 13) to a #13 snapshot, null for its rows', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(UNDO_STEP_13)
    old.exec(`INSERT INTO transactions (id, profile_id, wallet_id, category_id, amount, occurred_on,
        note, exclude_from_report, created_at, updated_at)
        VALUES ('t1', 'p1', 'w1', 'c1', 100, '2026-11-01', '', 0, 1, 1);
      PRAGMA user_version = 12`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue('SELECT event_id FROM transactions')).toBeNull()
    expect(db.selectValue('SELECT count(*) FROM events')).toBe(0)
    db.close()
  })

  it('rolls a transaction back when the work throws', async () => {
    const db = await openTestDatabase()
    expect(() =>
      db.transaction((tx) => {
        tx.exec(`INSERT INTO sync_meta (key, value) VALUES ('cursor', '5')`)
        throw new Error('boom')
      })
    ).toThrow('boom')
    expect(db.selectValue(`SELECT count(*) FROM sync_meta`)).toBe(0)
    db.close()
  })

  it('adds transactions.added_by (step 14) to a #14 snapshot, null for its rows', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(UNDO_STEP_14)
    old.exec(`INSERT INTO transactions (id, profile_id, wallet_id, category_id, amount,
        occurred_on, note, exclude_from_report, created_at, updated_at)
        VALUES ('t1', 'p1', 'w1', 'c1', 100, '2026-11-09', '', 0, 1, 1);
      PRAGMA user_version = 13`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue(`SELECT added_by FROM transactions WHERE id = 't1'`)).toBeNull()
    db.close()
  })

  it('adds wallets.is_credit_card (step 15) to a #16.2 snapshot, off for its rows', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(UNDO_STEP_15)
    old.exec(`INSERT INTO wallets (id, profile_id, name, currency_code, initial_balance, icon,
        color, exclude_from_total, is_archived, sort_order, created_at, updated_at)
        VALUES ('w1', 'p1', 'Card', 'THB', 0, 'lucideWallet', '#16a34a', 1, 0, 0, 1, 1);
      PRAGMA user_version = 14`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue(`SELECT is_credit_card FROM wallets WHERE id = 'w1'`)).toBe(0)
    db.close()
  })

  it('renames profiles to books (step 16), their ops and notices too, keeping the rows', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(UNDO_STEP_16)
    old.exec(`INSERT INTO profiles (id, name, icon, color, sort_order, created_at, updated_at)
        VALUES ('p1', 'Home', 'lucideHouse', '#16a34a', 0, 1, 1);
      INSERT INTO wallets (id, profile_id, name, currency_code, initial_balance, icon, color,
        exclude_from_total, is_archived, sort_order, created_at, updated_at)
        VALUES ('w1', 'p1', 'Cash', 'THB', 0, 'lucideWallet', '#16a34a', 0, 0, 0, 1, 1);
      INSERT INTO outbox (op_id, tbl, row_id, op, row, created_at)
        VALUES ('o1', 'profiles', 'p1', 'upsert', '{"id":"p1"}', 1),
          ('o2', 'wallets', 'w1', 'upsert', '{"id":"w1","profileId":"p1"}', 1);
      INSERT INTO sync_notices (id, tbl, row_id, previous, created_at)
        VALUES ('n1', 'profiles', 'p1', '{}', 1);
      PRAGMA user_version = 15`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectObjects('SELECT id, name FROM books')).toEqual([{ id: 'p1', name: 'Home' }])
    expect(db.selectValue(`SELECT book_id FROM wallets WHERE id = 'w1'`)).toBe('p1')
    expect(db.selectObjects('SELECT tbl, row FROM outbox ORDER BY op_id')).toEqual([
      { tbl: 'books', row: '{"id":"p1"}' },
      { tbl: 'wallets', row: '{"id":"w1","bookId":"p1"}' },
    ])
    expect(db.selectValue('SELECT tbl FROM sync_notices')).toBe('books')
    db.close()
  })

  it('renames is_archived and hidden_category_ids (step 17), in ops and notices too', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(UNDO_STEP_17)
    old.exec(`INSERT INTO books (id, name, icon, color, sort_order, created_at, updated_at)
        VALUES ('b1', 'Home', 'lucideHouse', '#16a34a', 0, 1, 1);
      INSERT INTO wallets (id, book_id, name, currency_code, initial_balance, icon, color,
        exclude_from_total, is_archived, sort_order, hidden_category_ids, created_at, updated_at)
        VALUES ('w1', 'b1', 'Cash', 'THB', 0, 'lucideWallet', '#16a34a', 0, 1, 0, '["c1"]', 1, 1);
      INSERT INTO categories (id, book_id, type, name, icon, color, is_archived, sort_order,
        created_at, updated_at)
        VALUES ('c1', 'b1', 'expense', 'Food', 'lucideUtensils', '#ea580c', 1, 0, 1, 1);
      INSERT INTO outbox (op_id, tbl, row_id, op, row, created_at)
        VALUES ('o1', 'categories', 'c1', 'upsert', '{"id":"c1","isArchived":true}', 1),
          ('o2', 'wallets', 'w1', 'upsert', '{"isArchived":true,"hiddenCategoryIds":["c1"]}', 1);
      INSERT INTO sync_notices (id, tbl, row_id, previous, created_at)
        VALUES ('n1', 'categories', 'c1', '{"isArchived":false}', 1),
          ('n2', 'wallets', 'w1', '{"isArchived":false,"hiddenCategoryIds":[]}', 1);
      PRAGMA user_version = 16`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue(`SELECT is_hidden FROM categories WHERE id = 'c1'`)).toBe(1)
    expect(db.selectObjects('SELECT is_archived, unused_category_ids FROM wallets')).toEqual([
      { is_archived: 1, unused_category_ids: '["c1"]' },
    ])
    expect(db.selectObjects('SELECT row FROM outbox ORDER BY op_id')).toEqual([
      { row: '{"id":"c1","isHidden":true}' },
      { row: '{"isArchived":true,"unusedCategoryIds":["c1"]}' },
    ])
    expect(db.selectObjects('SELECT previous FROM sync_notices ORDER BY id')).toEqual([
      { previous: '{"isHidden":false}' },
      { previous: '{"isArchived":false,"unusedCategoryIds":[]}' },
    ])
    db.close()
  })

  it('adds tags and tag_ids (step 18) to a #27 snapshot, [] for its rows', async () => {
    const old = await openTestDatabase()
    old.exec(UNDO_STEP_18)
    old.exec(`INSERT INTO transactions (id, book_id, wallet_id, category_id, amount,
        occurred_on, note, exclude_from_report, created_at, updated_at)
        VALUES ('t1', 'b1', 'w1', 'c1', 100, '2026-11-09', '', 0, 1, 1);
      PRAGMA user_version = 17`)
    const snapshot = old.export()
    old.close()

    const db = await openTestDatabase(snapshot)
    expect(db.selectValue('PRAGMA user_version')).toBe(18)
    expect(db.selectValue(`SELECT tag_ids FROM transactions WHERE id = 't1'`)).toBe('[]')
    expect(db.selectValue('SELECT count(*) FROM tags')).toBe(0)
    expect(
      db.selectObjects(
        `SELECT name FROM pragma_table_info('recurring_rules') WHERE name = 'tag_ids'`
      )
    ).toEqual([{ name: 'tag_ids' }])
    db.close()
  })

  it('shadows tables with TEMP copies that every query reads and no export holds', async () => {
    const db = await openTestDatabase()
    db.exec(`INSERT INTO wallets (id, book_id, name, currency_code, initial_balance, icon,
        color, exclude_from_total, is_archived, sort_order, created_at, updated_at)
        VALUES ('mine', 'p1', 'Mine', 'THB', 0, 'lucideWallet', '#16a34a', 0, 0, 0, 1, 1)`)
    db.createShadows(['wallets', 'outbox'])
    expect(db.selectValue('SELECT count(*) FROM wallets')).toBe(0)
    db.exec(`INSERT INTO wallets (id, book_id, name, currency_code, initial_balance, icon,
        color, exclude_from_total, is_archived, sort_order, created_at, updated_at)
        VALUES ('theirs', 'p2', 'Theirs', 'THB', 0, 'lucideWallet', '#16a34a', 0, 0, 0, 1, 1)`)
    expect(db.selectObjects('SELECT id FROM wallets')).toEqual([{ id: 'theirs' }])
    // Keys and indexes come along: one pending op per row.
    const op = `INSERT INTO outbox (op_id, tbl, row_id, op, row, created_at)
      VALUES (?, 'wallets', 'theirs', 'upsert', '{}', 1)`
    db.exec(op, ['o1'])
    expect(() => db.exec(op, ['o2'])).toThrow()
    expect(
      db.selectValue(`SELECT count(*) FROM temp.sqlite_master WHERE name = 'outbox_pending_row'`)
    ).toBe(1)

    const saved = await openTestDatabase(db.export())
    expect(saved.selectObjects('SELECT id FROM wallets')).toEqual([{ id: 'mine' }])
    expect(saved.selectValue('SELECT count(*) FROM outbox')).toBe(0)
    saved.close()

    db.dropShadows(['wallets', 'outbox'])
    expect(db.selectObjects('SELECT id FROM wallets')).toEqual([{ id: 'mine' }])
    db.close()
  })
})
