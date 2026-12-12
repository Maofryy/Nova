import { db, TABLES } from '../db/db';

const FORMAT = 'nova-backup';
const VERSION = 1;

export async function exportBackup(): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), data }, null, 2);
}

/** Remplace toutes les données locales par celles de la sauvegarde. */
export async function importBackup(text: string): Promise<void> {
  const parsed = JSON.parse(text) as { format?: string; version?: number; data?: Record<string, unknown[]> };
  if (parsed.format !== FORMAT || !parsed.data) throw new Error('Ce fichier n’est pas une sauvegarde Nova.');
  if ((parsed.version ?? 0) > VERSION) throw new Error('Sauvegarde créée par une version plus récente de Nova.');
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      const rows = parsed.data![t];
      if (Array.isArray(rows) && rows.length) await db.table(t).bulkAdd(rows);
    }
  });
}

export function download(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
