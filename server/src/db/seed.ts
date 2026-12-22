import { DACHAS } from '../../../src/app/core/data/mock-data';
import { dachas } from './schema';
import type { Db } from './client';
import { toRow } from '../lib/mappers';

/** Inserts the starter dachas once (idempotent). */
export async function seed(db: Db) {
  const existing = await db.select({ id: dachas.id }).from(dachas).limit(1);
  if (existing.length) return false;
  await db.insert(dachas).values(DACHAS.map((d) => ({ ...toRow(d), status: 'published' })));
  return true;
}
