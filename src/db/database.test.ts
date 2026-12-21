import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { HealthDb } from './database';
import { DB_NAME, stores } from './versions/v1';

let counter = 0;
const uniqueName = () => `test-database-${Date.now()}-${counter++}`;
const opened: Dexie[] = [];

afterEach(async () => {
  for (const db of opened.splice(0)) {
    db.close();
    await Dexie.delete(db.name);
  }
});

/** Dexie's own schema notation for a table, e.g. `id, nameKey, *foodIds`. */
const schemaString = (table: { schema: { primKey: { src: string }; indexes: { src: string }[] } }): string =>
  [table.schema.primKey.src, ...table.schema.indexes.map((index) => index.src)].join(', ');

describe('HealthDb v1 (AC9)', () => {
  it('defaults to the database name "healthtracker"', () => {
    expect(new HealthDb().name).toBe(DB_NAME);
    expect(DB_NAME).toBe('healthtracker');
  });

  it('opens at version 1 with exactly the 16 tables and index specs of the v1 stores', async () => {
    const db = new HealthDb(uniqueName());
    opened.push(db);
    await db.open();

    expect(db.verno).toBe(1);
    expect(db.tables).toHaveLength(16);
    const actual = Object.fromEntries(db.tables.map((table) => [table.name, schemaString(table)]));
    expect(actual).toEqual(stores);
  });

  it('creates the same schema on disk (read back without a declared version)', async () => {
    const name = uniqueName();
    const db = new HealthDb(name);
    await db.open();
    db.close();

    const raw = new Dexie(name);
    opened.push(raw);
    await raw.open();
    expect(raw.verno).toBe(1);
    const onDisk = Object.fromEntries(raw.tables.map((table) => [table.name, table.schema]));
    expect(Object.keys(onDisk).sort()).toEqual(Object.keys(stores).sort());
    for (const [name, spec] of Object.entries(stores)) {
      const schema = onDisk[name];
      expect(schema, name).toBeDefined();
      const [primKey = '', ...indexes] = spec.split(',').map((part) => part.trim());
      expect(schema?.primKey.keyPath, name).toBe(primKey.replace('++', ''));
      expect(schema?.primKey.auto, name).toBe(primKey.startsWith('++'));
      expect(schema?.indexes.map((index) => index.name).sort(), name).toEqual(
        indexes.map((index) => index.replace('*', '')).sort(),
      );
      expect(schema?.indexes.filter((index) => index.multi).map((index) => index.name), name).toEqual(
        indexes.filter((index) => index.startsWith('*')).map((index) => index.slice(1)),
      );
    }
  });
});
