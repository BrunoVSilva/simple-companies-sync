const Database = require('better-sqlite3');
const { env } = require('../config/env');

// SQLite local é suficiente para a POC e facilita a distribuição do projeto.
const db = new Database(env.sqlitePath);

// WAL melhora concorrência de leitura/escrita sem complicar o setup.
db.pragma('journal_mode = WAL');

const createTables = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      hubspot_id TEXT PRIMARY KEY,
      cnpj_raw TEXT,
      cnpj_digits TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      merged_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_companies_cnpj_digits ON companies (cnpj_digits);

    CREATE TABLE IF NOT EXISTS sync_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS merge_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cnpj_digits TEXT NOT NULL,
      primary_hubspot_id TEXT NOT NULL,
      secondary_hubspot_id TEXT NOT NULL,
      new_hubspot_id TEXT,
      merged_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_merge_history_secondary ON merge_history (secondary_hubspot_id);
  `);
};

const getSyncState = (key) => {
  const stmt = db.prepare('SELECT value FROM sync_state WHERE key = ?');
  const row = stmt.get(key);
  return row ? row.value : null;
};

const setSyncState = (key, value) => {
  const stmt = db.prepare(`
    INSERT INTO sync_state (key, value)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  stmt.run(key, value);
};

const upsertCompany = (company) => {
  const stmt = db.prepare(`
    INSERT INTO companies (hubspot_id, cnpj_raw, cnpj_digits, created_at, updated_at)
    VALUES (@hubspot_id, @cnpj_raw, @cnpj_digits, @created_at, @updated_at)
    ON CONFLICT(hubspot_id) DO UPDATE SET
      cnpj_raw = excluded.cnpj_raw,
      cnpj_digits = excluded.cnpj_digits,
      updated_at = excluded.updated_at
  `);
  stmt.run(company);
};

const listDuplicateCnpjs = () => {
  const stmt = db.prepare(`
    SELECT cnpj_digits, GROUP_CONCAT(hubspot_id) AS hubspot_ids
    FROM companies
    WHERE cnpj_digits IS NOT NULL AND cnpj_digits != '' AND merged_at IS NULL
    GROUP BY cnpj_digits
    HAVING COUNT(*) > 1
    ORDER BY cnpj_digits ASC
  `);
  return stmt.all();
};

const getCompaniesByIds = (ids) => {
  const placeholders = ids.map(() => '?').join(',');
  const stmt = db.prepare(`
    SELECT hubspot_id, cnpj_digits, updated_at
    FROM companies
    WHERE hubspot_id IN (${placeholders})
  `);
  return stmt.all(...ids);
};

const recordMerge = ({ cnpjDigits, primaryId, secondaryId, newId }) => {
  const stmt = db.prepare(`
    INSERT INTO merge_history (cnpj_digits, primary_hubspot_id, secondary_hubspot_id, new_hubspot_id, merged_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  stmt.run(cnpjDigits, primaryId, secondaryId, newId || null, new Date().toISOString());
};

const markCompaniesMerged = (hubspotIds) => {
  const mergedAt = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE companies SET merged_at = ? WHERE hubspot_id = ?
  `);
  for (const id of hubspotIds) {
    stmt.run(mergedAt, id);
  }
};

module.exports = {
  db,
  createTables,
  getSyncState,
  setSyncState,
  upsertCompany,
  listDuplicateCnpjs,
  getCompaniesByIds,
  recordMerge,
  markCompaniesMerged,
};
