// Application wrapper: reads every user table (including tombstones) through its repository and returns a validated
// exportVersion 1 envelope. Spec 007 builds export/import on top of this.
import { ExportEnvelopeV1Schema, type ExportEnvelopeV1, type UserTableName } from '../../domain/schemas/export-envelope';
import { buildEnvelope } from '../../domain/transfer/build-envelope';
import type { Clock } from '../ports/clock';

/** The read side of a repository needed for export. */
export interface ExportableRepository {
  all(opts: { includeDeleted: true }): Promise<unknown[]>;
}

export type UserTableRepositories = Record<UserTableName, ExportableRepository>;

export interface EnvelopeBuilderDeps {
  repos: UserTableRepositories;
  clock: Clock;
  appVersion: string;
  dbVersion: number;
}

export async function buildExportEnvelope(deps: EnvelopeBuilderDeps): Promise<ExportEnvelopeV1> {
  const entries = await Promise.all(
    (Object.keys(deps.repos) as UserTableName[]).map(
      async (name) => [name, await deps.repos[name].all({ includeDeleted: true })] as const,
    ),
  );
  const envelope = buildEnvelope(Object.fromEntries(entries), {
    appVersion: deps.appVersion,
    dbVersion: deps.dbVersion,
    exportedAt: deps.clock.now().toISOString(),
    exportedTz: deps.clock.tz(),
  });
  return ExportEnvelopeV1Schema.parse(envelope);
}

/**
 * Serializes an envelope as UTF-8 JSON text parts, one per table (spec 007 B1: peak memory stays near one copy of the
 * data while the Blob is built). The concatenated parts equal `JSON.stringify(envelope, null, 2)`.
 */
export function envelopeJsonParts(envelope: ExportEnvelopeV1): string[] {
  const { tables, ...header } = envelope;
  const head = JSON.stringify(header, null, 2);
  const parts = [`${head.slice(0, -2)},\n  "tables": {\n`];
  const names = Object.keys(tables) as UserTableName[];
  names.forEach((name, index) => {
    // String values never contain a raw newline (JSON escapes it), so re-indenting by line is safe.
    const rows = JSON.stringify(tables[name], null, 2).replace(/\n/g, '\n    ');
    parts.push(`    ${JSON.stringify(name)}: ${rows}${index < names.length - 1 ? ',' : ''}\n`);
  });
  parts.push('  }\n}');
  return parts;
}
