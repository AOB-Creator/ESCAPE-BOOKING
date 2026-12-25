import { DACHAS } from '../../../src/app/core/data/mock-data';
import { dachas } from './schema';
import type { Db } from './client';
import { toRow } from '../lib/mappers';

/** Inserts the starter dachas once (idempotent). */
export async function seed(db: Db) {
  const existing = await db.select({ id: dachas.id }).from(dachas).limit(1);
  if (existing.length) return false;
  // Demo discounts are for the in-browser demo only: on a server, discounts come from hosts.
  await db.insert(dachas).values(DACHAS.map(({ deals: _demo, prices: _demoPrices, ...d }) => ({ ...toRow(d), status: 'published' })));
  return true;
}
