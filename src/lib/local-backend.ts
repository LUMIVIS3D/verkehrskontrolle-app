/**
 * Lokales Speicher-Backend („Lokaler Modus")
 *
 * Bildet die von der App genutzte Supabase-API (from/select/insert/update/
 * upsert/delete, auth, storage) auf localStorage ab. Alle Daten bleiben
 * ausschliesslich auf dem Gerät — kein Server, keine Cloud.
 *
 * Die 72h-Löschung läuft hier clientseitig: beim App-Start und danach alle
 * 5 Minuten werden abgelaufene Protokolle von allen Personendaten bereinigt
 * (gleiche Feldliste wie die SQL-Funktion delete_expired_protocols).
 */

// ─── Persistenz ───────────────────────────────────────────────────────────────

const DB_KEY      = 'pva_local_db_v1';
const SESSION_KEY = 'pva_local_session_v1';
const FILE_PREFIX = 'pva_local_file:';

interface LocalUser { id: string; email: string; password: string; }

interface LocalDb {
  users: LocalUser[];
  officer_profiles: Record<string, unknown>[];
  checklist_items: Record<string, unknown>[];
  protocols: Record<string, unknown>[];
  audit_logs: Record<string, unknown>[];
  pdf_templates: Record<string, unknown>[];
  org_settings: Record<string, unknown>[];
}

type Row = Record<string, unknown>;

function loadDb(): LocalDb {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) {
    try {
      const db = JSON.parse(raw) as LocalDb;
      // Migration: bestehende Installationen hatten noch keine org_settings-Tabelle
      if (!Array.isArray(db.org_settings) || db.org_settings.length === 0) {
        db.org_settings = [defaultOrgSettingsRow()];
        saveDb(db);
      }
      return db;
    } catch { /* corrupted → reseed */ }
  }
  const db = seedDb();
  saveDb(db);
  return db;
}

function saveDb(db: LocalDb) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function uuid(): string {
  return crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

// ─── Seeds (erster Start) ─────────────────────────────────────────────────────

const DEMO_OFFICER_ID = '00000000-0000-0000-0000-000000000001';
const DEMO_ADMIN_ID   = '00000000-0000-0000-0000-000000000002';

/**
 * Jede neue Installation startet unlizenziert im Demo-Modus – auch für den
 * Entwickler selbst. Ein echter Lizenz-Key (z.B. Tarif "developer", per
 * scripts/generate-license.mjs erzeugt) wird einmalig unter Admin → Lizenz
 * aktiviert, genau wie bei einem zahlenden Korps.
 */
function defaultOrgSettingsRow(): Row {
  return {
    id: 'default',
    org_name: 'Kantonspolizei',
    logo_data_url: null,
    license_status: 'demo',
    license_tier: null,
    license_key: null,
    license_corps_name: null,
    license_max_officers: null,
    license_expires_at: null,
    updated_at: nowIso(),
  };
}

const TUK_OPTIONS = ['Geprüft', 'OBV', 'Anzeige', 'Nicht anwendbar', 'Nicht kontrolliert'];

function seedDb(): LocalDb {
  const t = nowIso();

  const baseChecklist: Array<[number, string, string, boolean]> = [
    [1,  'Führerausweis vorhanden und gültig?',                       'yes_no', true ],
    [2,  'Fahrzeugausweis vorhanden?',                                'yes_no', true ],
    [3,  'Haftpflichtversicherungsnachweis vorhanden?',               'yes_no', true ],
    [4,  'Fahrer/in angeschnallt?',                                   'yes_no', true ],
    [5,  'Alle Insassen angeschnallt?',                               'yes_no', false],
    [6,  'Fahrer/in scheinbar fahrtüchtig (kein Alkohol/Drogen)?',    'yes_no', true ],
    [7,  'Alkoholtest durchgeführt?',                                 'yes_no', true ],
    [8,  'Alkoholtest Ergebnis (mg/L Atemluft oder Promille)',        'text',   false],
    [9,  'Drogentest durchgeführt?',                                  'yes_no', false],
    [10, 'Drogentest Ergebnis',                                       'text',   false],
    [11, 'Mobiltelefon während der Fahrt benutzt?',                   'yes_no', false],
    [12, 'Geschwindigkeitsüberschreitung festgestellt?',              'yes_no', false],
    [13, 'Gemessene Geschwindigkeit (km/h)',                          'text',   false],
    [14, 'Zulässige Höchstgeschwindigkeit (km/h)',                    'text',   false],
    [15, 'Warndreieck / Pannenmaterial vorhanden?',                   'yes_no', false],
  ];

  // Technische Unterwegskontrolle (TUK) – Status je Prüfpunkt
  const tukChecklist: string[] = [
    'TUK: Bremsanlage und deren Bestandteile',
    'TUK: Auspuffanlage',
    'TUK: Abgastrübung (Dieselmotoren)',
    'TUK: Gasförmige Emissionen (Benzin-, Erdgas- oder Flüssiggasmotoren)',
    'TUK: Lenkanlage',
    'TUK: Beleuchtungs- und Signaleinrichtungen',
    'TUK: Räder / Reifen',
    'TUK: Federung (sichtbare Mängel)',
    'TUK: Fahrgestell (sichtbare Mängel)',
    'TUK: Fahrtschreiber (Einbau)',
    'TUK: Geschwindigkeitsbegrenzer (Einbau)',
    'TUK: Austritt von Kraftstoff und/oder Öl',
    'TUK: Gefährliche Fahrzeugteile',
    'TUK: Rückspiegel',
    'TUK: Scheiben (Sichtfeld)',
    'TUK: Unterfahrschutz (vorne, hinten, Seite)',
    'TUK: Sichtbarkeit Kontrollschildnummer',
    'TUK: Periodische Kontrolle durchgeführt?',
    'TUK: Sicherung der Ladung',
  ];

  const checklist_items: Row[] = [
    ...baseChecklist.map(([position, question, type, required]) => ({
      id: uuid(), position, question, type, options: null,
      required, is_active: true, created_by: null, created_at: t,
    })),
    ...tukChecklist.map((question, i) => ({
      id: uuid(), position: 100 + i, question, type: 'select',
      options: TUK_OPTIONS, required: false, is_active: true,
      created_by: null, created_at: t,
    })),
  ];

  return {
    users: [
      { id: DEMO_OFFICER_ID, email: 'test@polizei-demo.ch',  password: 'Demo2026!Polizei'  },
      { id: DEMO_ADMIN_ID,   email: 'admin@polizei-demo.ch', password: 'Admin2026!Polizei' },
    ],
    officer_profiles: [
      { id: DEMO_OFFICER_ID, badge_number: 'ZH-1234', full_name: 'Max Muster', rank: 'Wachtmeister', department: 'Verkehrspolizei', role: 'officer', totp_secret: null, totp_enabled: false, created_at: t, updated_at: t },
      { id: DEMO_ADMIN_ID,   badge_number: 'ZH-0001', full_name: 'Alex Admin', rank: 'Leutnant',     department: 'Kommando',        role: 'admin',   totp_secret: null, totp_enabled: false, created_at: t, updated_at: t },
    ],
    checklist_items,
    protocols: [],
    audit_logs: [],
    pdf_templates: [],
    org_settings: [defaultOrgSettingsRow()],
  };
}

// ─── 72h-Bereinigung (lokales Pendant zu delete_expired_protocols) ────────────

const PERSONAL_FIELDS = [
  'person_last_name', 'person_first_name', 'person_dob', 'person_id_number',
  'person_nationality', 'license_categories', 'license_expiry',
  'license_categories_detail', 'driven_category',
  'license_plate', 'vehicle_make', 'vehicle_model', 'vehicle_year', 'vehicle_color',
  'gps_lat', 'gps_lng', 'gps_address',
  'stop_reason', 'findings', 'measures_taken', 'remarks',
  'control_location', 'holder_name', 'holder_address', 'holder_zip_city',
  'holder_country', 'trailer_plate', 'trailer_country',
] as const;

export function purgeExpiredProtocols(): number {
  const db = loadDb();
  const cutoff = nowIso();
  let purged = 0;

  for (const p of db.protocols) {
    if (!p.deleted_at && typeof p.expires_at === 'string' && p.expires_at < cutoff) {
      for (const f of PERSONAL_FIELDS) p[f] = null;
      p.checklist_answers = {};
      p.deleted_at = cutoff;
      p.updated_at = cutoff;
      db.audit_logs.push({
        id: uuid(), officer_id: p.officer_id, action: 'protocol_auto_deleted',
        protocol_id: p.id, metadata: { reason: '72h_ttl_expired', deleted_at: cutoff },
        created_at: cutoff,
      });
      purged++;
    }
  }

  if (purged > 0) saveDb(db);
  return purged;
}

// ─── Query-Builder (Supabase-kompatible Teilmenge) ────────────────────────────

type Op = 'select' | 'insert' | 'update' | 'upsert' | 'delete';

interface Result { data: unknown; error: { message: string } | null; count?: number | null; }

class LocalQuery implements PromiseLike<Result> {
  private table: keyof LocalDb;
  private op: Op = 'select';
  private filters: Array<(r: Row) => boolean> = [];
  private orderBy: { col: string; asc: boolean } | null = null;
  private limitN: number | null = null;
  private single = false;
  private wantCount = false;
  private headOnly = false;
  private returning = false;
  private payload: Row | Row[] | null = null;
  private conflictKey = 'id';

  constructor(table: string) {
    this.table = table as keyof LocalDb;
  }

  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (this.op !== 'select') this.returning = true;
    if (opts?.count) this.wantCount = true;
    if (opts?.head) this.headOnly = true;
    return this;
  }
  insert(rows: Row | Row[]) { this.op = 'insert'; this.payload = rows; return this; }
  update(patch: Row)        { this.op = 'update'; this.payload = patch; return this; }
  upsert(rows: Row | Row[], opts?: { onConflict?: string }) {
    this.op = 'upsert'; this.payload = rows;
    if (opts?.onConflict) this.conflictKey = opts.onConflict;
    return this;
  }
  delete() { this.op = 'delete'; return this; }

  eq(col: string, val: unknown)  { this.filters.push(r => r[col] === val); return this; }
  neq(col: string, val: unknown) { this.filters.push(r => r[col] !== val); return this; }
  is(col: string, val: unknown)  { this.filters.push(r => (val === null ? r[col] == null : r[col] === val)); return this; }
  gt(col: string, val: string | number)  { this.filters.push(r => (r[col] as string | number) > val); return this; }
  gte(col: string, val: string | number) { this.filters.push(r => (r[col] as string | number) >= val); return this; }
  lt(col: string, val: string | number)  { this.filters.push(r => (r[col] as string | number) < val); return this; }
  lte(col: string, val: string | number) { this.filters.push(r => (r[col] as string | number) <= val); return this; }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, asc: opts?.ascending !== false };
    return this;
  }
  limit(n: number) { this.limitN = n; return this; }
  maybeSingle() { this.single = true; return this; }

  private defaults(row: Row): Row {
    const t = nowIso();
    const base: Row = { id: uuid(), created_at: t, ...row };
    if (this.table === 'protocols') {
      return {
        status: 'draft', checklist_answers: {}, is_violation: false,
        pdf_generated: false, email_sent: false, email_sent_at: null,
        deleted_at: null,
        expires_at: new Date(Date.now() + 72 * 3600_000).toISOString(),
        updated_at: t,
        ...base,
      };
    }
    if (this.table === 'officer_profiles' || this.table === 'pdf_templates') {
      return { updated_at: t, ...base };
    }
    return base;
  }

  private exec(): Result {
    try {
      const db = loadDb();
      const rows = db[this.table] as Row[];
      if (!Array.isArray(rows)) return { data: null, error: { message: `Unbekannte Tabelle: ${this.table}` } };

      const match = (r: Row) => this.filters.every(f => f(r));

      if (this.op === 'select') {
        let out = rows.filter(match);
        if (this.orderBy) {
          const { col, asc } = this.orderBy;
          out = [...out].sort((a, b) => {
            const av = a[col] as string | number | null;
            const bv = b[col] as string | number | null;
            if (av == null && bv == null) return 0;
            if (av == null) return 1;
            if (bv == null) return -1;
            return (av < bv ? -1 : av > bv ? 1 : 0) * (asc ? 1 : -1);
          });
        }
        if (this.limitN != null) out = out.slice(0, this.limitN);
        const count = this.wantCount ? out.length : undefined;
        if (this.headOnly) return { data: null, error: null, count };
        const data = this.single ? (out[0] ?? null) : out;
        return { data: JSON.parse(JSON.stringify(data)), error: null, count };
      }

      if (this.op === 'insert') {
        const input = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
        const inserted = input.map(r => this.defaults({ ...r }));
        rows.push(...inserted);
        saveDb(db);
        const data = this.returning || this.single
          ? (this.single ? inserted[0] : inserted)
          : null;
        return { data: JSON.parse(JSON.stringify(data)), error: null };
      }

      if (this.op === 'upsert') {
        const input = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
        const upserted: Row[] = [];
        for (const r of input) {
          const key = r[this.conflictKey];
          const existing = key != null ? rows.find(x => x[this.conflictKey] === key) : undefined;
          if (existing) {
            Object.assign(existing, r, { updated_at: nowIso() });
            upserted.push(existing);
          } else {
            const row = this.defaults({ ...r });
            rows.push(row);
            upserted.push(row);
          }
        }
        saveDb(db);
        return { data: this.returning ? JSON.parse(JSON.stringify(upserted)) : null, error: null };
      }

      if (this.op === 'update') {
        const patch = (this.payload ?? {}) as Row;
        const touched: Row[] = [];
        for (const r of rows) {
          if (match(r)) { Object.assign(r, patch, { updated_at: nowIso() }); touched.push(r); }
        }
        saveDb(db);
        const data = this.returning ? (this.single ? touched[0] ?? null : touched) : null;
        return { data: JSON.parse(JSON.stringify(data)), error: null };
      }

      // delete
      const keep = rows.filter(r => !match(r));
      (db[this.table] as Row[]) = keep;
      saveDb(db);
      return { data: null, error: null };
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : 'Lokaler Speicherfehler' } };
    }
  }

  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.exec()).then(onfulfilled, onrejected);
  }
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

interface LocalSession {
  access_token: string;
  token_type: 'bearer';
  user: { id: string; email: string };
  expires_at: number;
}

type AuthCallback = (event: string, session: LocalSession | null) => void;
const authListeners = new Set<AuthCallback>();

function getStoredSession(): LocalSession | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as LocalSession; } catch { return null; }
}

function setStoredSession(s: LocalSession | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

function emitAuth(event: string, session: LocalSession | null) {
  // Asynchron wie supabase-js, damit React-Setup nicht blockiert
  setTimeout(() => authListeners.forEach(cb => cb(event, session)), 0);
}

function makeSession(user: LocalUser): LocalSession {
  return {
    access_token: `local-${user.id}`,
    token_type: 'bearer',
    user: { id: user.id, email: user.email },
    expires_at: Math.floor(Date.now() / 1000) + 12 * 3600,
  };
}

const localAuth = {
  async getSession() {
    return { data: { session: getStoredSession() }, error: null };
  },

  onAuthStateChange(cb: AuthCallback) {
    authListeners.add(cb);
    return {
      data: { subscription: { unsubscribe: () => authListeners.delete(cb) } },
    };
  },

  async signInWithPassword({ email, password }: { email: string; password: string }) {
    const db = loadDb();
    const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user || user.password !== password) {
      return { data: { user: null, session: null }, error: { message: 'E-Mail oder Passwort ist falsch.' } };
    }
    const session = makeSession(user);
    setStoredSession(session);
    emitAuth('SIGNED_IN', session);
    return { data: { user: session.user, session }, error: null };
  },

  async signUp({ email, password }: { email: string; password: string }) {
    const db = loadDb();
    if (db.users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
      return { data: { user: null, session: null }, error: { message: 'Diese E-Mail ist bereits registriert.' } };
    }
    const user: LocalUser = { id: uuid(), email, password };
    db.users.push(user);
    saveDb(db);
    const session = makeSession(user);
    setStoredSession(session);
    emitAuth('SIGNED_IN', session);
    return { data: { user: session.user, session }, error: null };
  },

  async signOut() {
    setStoredSession(null);
    emitAuth('SIGNED_OUT', null);
    return { error: null };
  },
};

// ─── Storage (Dateien als Base64 in localStorage) ─────────────────────────────

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const localStorageApi = {
  from(bucket: string) {
    const keyFor = (path: string) => `${FILE_PREFIX}${bucket}/${path}`;
    return {
      async upload(path: string, file: Blob) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          localStorage.setItem(keyFor(path), bytesToBase64(bytes));
          return { data: { path }, error: null };
        } catch {
          return { data: null, error: { message: 'Datei zu gross für den lokalen Speicher (max. ca. 2.5 MB).' } };
        }
      },
      async download(path: string) {
        const b64 = localStorage.getItem(keyFor(path));
        if (!b64) return { data: null, error: { message: 'Datei nicht gefunden.' } };
        const bytes = base64ToBytes(b64);
        return { data: new Blob([bytes], { type: 'application/pdf' }), error: null };
      },
      async remove(paths: string[]) {
        for (const p of paths) localStorage.removeItem(keyFor(p));
        return { data: null, error: null };
      },
    };
  },
};

// ─── Client-Fabrik ────────────────────────────────────────────────────────────

export function createLocalClient() {
  // Erststart: DB anlegen + abgelaufene Protokolle bereinigen, dann alle 5 Min.
  loadDb();
  purgeExpiredProtocols();
  setInterval(purgeExpiredProtocols, 5 * 60_000);

  return {
    from: (table: string) => new LocalQuery(table),
    auth: localAuth,
    storage: localStorageApi,
  };
}
