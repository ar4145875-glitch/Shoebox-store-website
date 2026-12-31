import test from 'node:test';
import assert from 'node:assert/strict';
import { apiUrl, PRODUCTION_RENDER_API_URL, resolveApiBaseUrl } from './apiUrl';

test('apiUrl keeps relative paths intact when no env var or production host is active', () => {
  assert.equal(apiUrl('/api/admin/auth/password-reset'), '/api/admin/auth/password-reset');
  assert.equal(apiUrl('api/health'), '/api/health');
  assert.equal(apiUrl('https://example.com/api/health'), 'https://example.com/api/health');
});

test('resolveApiBaseUrl routes Netlify and shoeboxstore.in directly to Render backend', () => {
  assert.equal(
    resolveApiBaseUrl({ hostname: 'shoeboxstore.in' }),
    PRODUCTION_RENDER_API_URL
  );
  assert.equal(
    resolveApiBaseUrl({ hostname: 'www.shoeboxstore.in' }),
    PRODUCTION_RENDER_API_URL
  );
  assert.equal(
    resolveApiBaseUrl({ hostname: 'shoebox-preview.netlify.app' }),
    PRODUCTION_RENDER_API_URL
  );
  assert.equal(resolveApiBaseUrl({ hostname: 'localhost' }), '');
  assert.equal(resolveApiBaseUrl({ hostname: 'shoe-box-api.onrender.com' }), '');
});

test('resolveApiBaseUrl honors explicit env override and strips trailing /api', () => {
  assert.equal(
    resolveApiBaseUrl({
      envBaseUrl: 'https://custom-api.example.com/api/',
      hostname: 'shoeboxstore.in',
    }),
    'https://custom-api.example.com'
  );
});
