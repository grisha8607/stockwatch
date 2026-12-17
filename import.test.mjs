import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCSV} from './core.mjs';
const header = 'sku,name,quantity,reorder_point,observed_at\n';
const line = 'p1,"Bolt, steel",4,5,2025-01-01T00:00:00Z';
const now = Date.UTC(2025, 0, 2);
test('handles a comma inside a quoted label', () => {
  const [record] = parseCSV(header + line, now);
  assert.equal(record.name, 'Bolt, steel');
  assert.equal(record.sku, 'P1');
  assert.equal(record.quantity, 4);
});
test('rejects duplicate SKUs regardless of case', () => {
  assert.throws(() => parseCSV(header + line + '\n' + line.toUpperCase(), now), /Duplicate/);
});
test('rejects future observations', () => {
  assert.throws(() => parseCSV(header + line, 0));
});
