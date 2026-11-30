// =============================================================================
// SQLite-Backed Cloudflare D1 Adapter (powered by sql.js)
// Executes 0001_clean_schema.sql and enforces atomic batch() transactions with rollback
// =============================================================================

import initSqlJs, { Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import type { D1Database, D1PreparedStatement, D1Result } from '../src/types';

function bindArgs(_stmt: any, values: unknown[]): SqlValue[] {
  return values.map((v): SqlValue => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'number' || typeof v === 'string' || v instanceof Uint8Array) return v;
    return String(v);
  });
}

class SqlJsD1PreparedStatement implements D1PreparedStatement {
  private readonly db: SqlJsDatabase;
  private readonly query: string;
  private readonly values: unknown[];
  private readonly onWrite?: () => void;

  constructor(db: SqlJsDatabase, query: string, values: unknown[] = [], onWrite?: () => void) {
    this.db = db;
    this.query = query;
    this.values = values;
    this.onWrite = onWrite;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new SqlJsD1PreparedStatement(this.db, this.query, values, this.onWrite);
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const start = Date.now();
    const stmt = this.db.prepare(this.query);
    try {
      stmt.bind(bindArgs(stmt, this.values));
      if (!stmt.step()) {
        return null;
      }
      const row = stmt.getAsObject() as Record<string, unknown>;
      if (colName) {
        return (row[colName] as unknown as T) ?? null;
      }
      return row as unknown as T;
    } finally {
      stmt.free();
      void start;
    }
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const start = Date.now();
    this.db.run(this.query, bindArgs(null, this.values) as any);
    const changes = this.db.getRowsModified();
    if (this.onWrite) this.onWrite();
    return {
      results: [],
      success: true,
      meta: {
        duration: Date.now() - start,
        changes,
        last_row_id: 0,
      },
    };
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const start = Date.now();
    const stmt = this.db.prepare(this.query);
    const results: T[] = [];
    try {
      stmt.bind(bindArgs(stmt, this.values));
      while (stmt.step()) {
        results.push(stmt.getAsObject() as unknown as T);
      }
    } finally {
      stmt.free();
    }
    return {
      results,
      success: true,
      meta: {
        duration: Date.now() - start,
        changes: 0,
        last_row_id: 0,
      },
    };
  }

  /** Used internally by batch() inside an active transaction */
  executeInTx(): D1Result<any> {
    const start = Date.now();
    const trimmed = this.query.trim().toUpperCase();
    if (trimmed.startsWith('SELECT')) {
      const stmt = this.db.prepare(this.query);
      const results: any[] = [];
      try {
        stmt.bind(bindArgs(stmt, this.values));
        while (stmt.step()) {
          results.push(stmt.getAsObject());
        }
      } finally {
        stmt.free();
      }
      return {
        results,
        success: true,
        meta: { duration: Date.now() - start, changes: 0, last_row_id: 0 },
      };
    }
    this.db.run(this.query, bindArgs(null, this.values) as any);
    return {
      results: [],
      success: true,
      meta: {
        duration: Date.now() - start,
        changes: this.db.getRowsModified(),
        last_row_id: 0,
      },
    };
  }
}

export class SqlJsD1Database implements D1Database {
  public readonly sqlite: SqlJsDatabase;
  private readonly persistFn?: (bytes: Uint8Array) => void;

  constructor(sqlite: SqlJsDatabase, persistFn?: (bytes: Uint8Array) => void) {
    this.sqlite = sqlite;
    this.persistFn = persistFn;
  }

  private notifyPersist = () => {
    if (this.persistFn) {
      this.persistFn(this.sqlite.export());
    }
  };

  prepare(query: string): D1PreparedStatement {
    return new SqlJsD1PreparedStatement(this.sqlite, query, [], this.notifyPersist);
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    if (!statements || statements.length === 0) return [];
    const results: D1Result<T>[] = [];
    this.sqlite.run('BEGIN IMMEDIATE');
    try {
      for (const stmt of statements) {
        if (!(stmt instanceof SqlJsD1PreparedStatement)) {
          throw new Error('Foreign prepared statement in D1 batch');
        }
        results.push(stmt.executeInTx() as D1Result<T>);
      }
      this.sqlite.run('COMMIT');
      this.notifyPersist();
      return results;
    } catch (err) {
      try {
        this.sqlite.run('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  async exec(query: string): Promise<unknown> {
    this.sqlite.exec(query);
    this.notifyPersist();
    return { ok: true };
  }

  exportBytes(): Uint8Array {
    return this.sqlite.export();
  }

  close(): void {
    this.sqlite.close();
  }
}

let cachedSqlJs: any = null;
async function getSqlJs() {
  if (!cachedSqlJs) {
    const init = (initSqlJs as any).default || initSqlJs;
    cachedSqlJs = await init();
  }
  return cachedSqlJs;
}

export async function createD1SqliteDatabase(
  migrationSql: string,
  options?: {
    initialBytes?: Uint8Array;
    onPersist?: (bytes: Uint8Array) => void;
  }
): Promise<SqlJsD1Database> {
  const SQL = await getSqlJs();
  const db: SqlJsDatabase = options?.initialBytes
    ? new SQL.Database(options.initialBytes)
    : new SQL.Database();
  db.run('PRAGMA foreign_keys = ON;');
  db.exec(migrationSql);
  return new SqlJsD1Database(db, options?.onPersist);
}
