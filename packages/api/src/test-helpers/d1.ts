import Database from 'better-sqlite3';

type D1Result<T = unknown> = {
  results: T[];
  success: boolean;
  meta?: {
    duration?: number;
    changes?: number;
    last_row_id?: number;
    served_by?: string;
    size_after?: number;
    rows_read?: number;
    rows_written?: number;
  };
};

type D1ExecResult = {
  count: number;
  duration: number;
};

export class TestD1Database {
  private db: Database.Database;

  constructor(path: string = ':memory:') {
    this.db = new Database(path);
  }

  prepare(sql: string) {
    const stmt = this.db.prepare(sql);
    let boundValues: unknown[] = [];

    return {
      bind(...values: unknown[]) {
        boundValues = values;
        return this;
      },
      first<T>(colName?: string): Promise<T | null> {
        const result = stmt.get(...boundValues) as Record<string, unknown> | undefined;
        if (!result) return Promise.resolve(null);
        if (colName) return Promise.resolve(result[colName] as T);
        return Promise.resolve(result as T);
      },
      run(): Promise<D1Result> {
        const info = stmt.run(...boundValues);
        return Promise.resolve({
          results: [],
          success: true,
          meta: {
            changes: info.changes,
            last_row_id: Number(info.lastInsertRowid),
          },
        });
      },
      all<T>(): Promise<D1Result<T>> {
        const results = stmt.all(...boundValues) as T[];
        return Promise.resolve({ results, success: true });
      },
      raw<T>(options?: { columnNames?: boolean }): Promise<T[]> {
        const rows = stmt.raw(options?.columnNames ?? false).all(...boundValues) as unknown[];
        return Promise.resolve(rows as T[]);
      },
      executeForBatch<T>(): D1Result<T> {
        if (stmt.reader) {
          return {
            results: stmt.all(...boundValues) as T[],
            success: true,
          };
        }
        const info = stmt.run(...boundValues);
        return {
          results: [],
          success: true,
          meta: {
            changes: info.changes,
            last_row_id: Number(info.lastInsertRowid),
          },
        };
      },
    };
  }

  exec(sql: string): Promise<D1ExecResult> {
    this.db.exec(sql);
    return Promise.resolve({ count: 1, duration: 0 });
  }

  async batch<T = unknown>(statements: ReturnType<typeof this.prepare>[]): Promise<D1Result<T>[]> {
    const execute = this.db.transaction((items: ReturnType<typeof this.prepare>[]) =>
      items.map((statement) => statement.executeForBatch<T>())
    );
    return execute(statements);
  }

  withSession(): never {
    throw new Error('withSession not implemented in TestD1Database');
  }

  dump(): Promise<ArrayBuffer> {
    throw new Error('dump not implemented in TestD1Database');
  }

  // Helper to close the database
  close(): void {
    this.db.close();
  }

  // Helper to apply migration SQL
  applyMigration(sql: string): void {
    this.db.exec(sql);
  }
}

export function createTestDb(): TestD1Database {
  return new TestD1Database();
}
