import test from 'node:test';
import assert from 'node:assert/strict';
import { apiUrl } from './apiUrl';

test('apiUrl keeps relative paths intact when VITE_API_BASE_URL is not set', () => {
  assert.equal(apiUrl('/api/admin/auth/password-reset'), '/api/admin/auth/password-reset');
  assert.equal(apiUrl('api/health'), '/api/health');
  assert.equal(apiUrl('https://example.com/api/health'), 'https://example.com/api/health');
});
