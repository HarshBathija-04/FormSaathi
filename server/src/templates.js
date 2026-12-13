// Form template library (SQLite, built into Node). Stores BLANK forms only: the title, the questions and
// metadata about the form (who issues it, what it is for, documents needed). There is deliberately no
// column for anyone's answers, and nothing from a conversation is ever written here.
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// shortcut: a file on the server's disk; Render's free disk is wiped on redeploy, so use a mounted disk
// (FORMSAATHI_DB=/var/data/formsaathi.db) or a hosted database before relying on it
const file = process.env.FORMSAATHI_DB || path.join(here, "..", "data", "formsaathi.db");
if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file);
db.exec(`CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  fields TEXT NOT NULL,          -- JSON: [{label, kind, options, required}]: the questions, never answers
  organisation TEXT DEFAULT '',
  purpose TEXT DEFAULT '',
  documents TEXT DEFAULT '[]',   -- JSON: documents a person should keep ready
  website TEXT DEFAULT '',
  help TEXT DEFAULT '',
  source TEXT DEFAULT 'scan',    -- scan | company | website
  verified INTEGER DEFAULT 0,    -- 1 once the issuing company has checked it
  scans INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`);

const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const list = (a, n, m) => (Array.isArray(a) ? a : []).map((x) => clean(x, m)).filter(Boolean).slice(0, n);
const row = (r) => r && { ...r, fields: JSON.parse(r.fields), documents: JSON.parse(r.documents), verified: Boolean(r.verified) };

// The same blank form scanned twice (same title and questions) is one entry, not two.
export function templateId(title, fields) {
  return crypto.createHash("sha256").update(JSON.stringify([title.toLowerCase(), fields.map((f) => f.label.toLowerCase())])).digest("hex").slice(0, 16);
}

export function saveScanned({ title, fields, meta = {} }) {
  const id = templateId(title, fields);
  const now = new Date().toISOString();
  const old = db.prepare("SELECT id FROM templates WHERE id = ?").get(id);
  if (old) db.prepare("UPDATE templates SET scans = scans + 1, updated_at = ? WHERE id = ?").run(now, id);
  else db.prepare(`INSERT INTO templates (id, title, fields, organisation, purpose, documents, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, title, JSON.stringify(fields), clean(meta.organisation, 120), clean(meta.purpose, 400),
    JSON.stringify(list(meta.documents, 10, 120)), now, now);
  return id;
}

export function listTemplates() {
  return db.prepare("SELECT id, title, organisation, purpose, verified, scans, source, updated_at, json_array_length(fields) AS questions FROM templates ORDER BY verified DESC, scans DESC, updated_at DESC LIMIT 100")
    .all().map((r) => ({ ...r, verified: Boolean(r.verified) }));
}

export const getTemplate = (id) => row(db.prepare("SELECT * FROM templates WHERE id = ?").get(String(id)));

// What a company (or the website reader) may set about its own form.
export function updateMeta(id, m, source = "company") {
  const t = getTemplate(id);
  if (!t) return null;
  const next = {
    organisation: m.organisation !== undefined ? clean(m.organisation, 120) : t.organisation,
    purpose: m.purpose !== undefined ? clean(m.purpose, 400) : t.purpose,
    documents: JSON.stringify(m.documents !== undefined ? list(m.documents, 10, 120) : t.documents),
    website: m.website !== undefined ? clean(m.website, 200) : t.website,
    help: m.help !== undefined ? clean(m.help, 1500) : t.help,
    verified: m.verified !== undefined ? (m.verified ? 1 : 0) : (t.verified ? 1 : 0),
  };
  db.prepare(`UPDATE templates SET organisation = ?, purpose = ?, documents = ?, website = ?, help = ?, verified = ?, source = ?, updated_at = ? WHERE id = ?`)
    .run(next.organisation, next.purpose, next.documents, next.website, next.help, next.verified, source, new Date().toISOString(), t.id);
  return getTemplate(id);
}
