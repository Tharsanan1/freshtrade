import fs from 'fs';
import path from 'path';
import type { TestD1Database } from './d1';

export function applyAllMigrations(testDb: TestD1Database): void {
  const migrationsDir = path.resolve(__dirname, '../../migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    testDb.applyMigration(sql);
  }
}
