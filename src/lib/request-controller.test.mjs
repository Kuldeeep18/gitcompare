// Run with `npm test` (node:test).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { replaceRequestController } from './request-controller.js';

describe('replaceRequestController', () => {
  it('aborts the previous in-flight request when a new one starts', () => {
    const previous = new AbortController();
    const next = replaceRequestController(previous);

    assert.equal(previous.signal.aborted, true);
    assert.equal(next.signal.aborted, false);
    assert.notEqual(next, previous);
  });
});
