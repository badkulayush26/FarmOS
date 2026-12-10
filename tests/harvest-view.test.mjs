import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveHarvestView } from '../lib/harvest-view.ts';

test('opens Stock without a supported view', () => {
  for (const value of [undefined, 'stock', 'other', ['sales', 'stages']]) {
    assert.equal(resolveHarvestView(value), 'stock');
  }
});

test('opens each supported view from the URL', () => {
  assert.equal(resolveHarvestView('sales'), 'sales');
  assert.equal(resolveHarvestView('stages'), 'stages');
});
