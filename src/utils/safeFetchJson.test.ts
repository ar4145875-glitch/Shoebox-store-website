import test from 'node:test';
import assert from 'node:assert/strict';
import { safeParseJsonResponse } from './safeFetchJson';

test('safeParseJsonResponse parses valid JSON response cleanly', async () => {
  const res = new Response(JSON.stringify({ allowed: true, remainingAttempts: 4 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const parsed = await safeParseJsonResponse<{ allowed: boolean; remainingAttempts: number }>(res);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.isJson, true);
  assert.equal(parsed.status, 200);
  assert.equal(parsed.data?.allowed, true);
  assert.equal(parsed.data?.remainingAttempts, 4);
});

test('safeParseJsonResponse handles empty body without throwing Unexpected end of JSON input', async () => {
  const res = new Response('', { status: 500 });
  const parsed = await safeParseJsonResponse(res);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.isJson, false);
  assert.equal(parsed.data, null);
  assert.equal(parsed.status, 500);
  assert.ok(parsed.error && parsed.error.includes('empty response'));
  assert.equal(parsed.error?.includes('Unexpected end of JSON input'), false);
});

test('safeParseJsonResponse handles HTML fallback from static host cleanly', async () => {
  const res = new Response('<!doctype html><html><body>SPA Fallback</body></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
  const parsed = await safeParseJsonResponse(res);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.isJson, false);
  assert.equal(parsed.data, null);
  assert.ok(parsed.error && parsed.error.includes('webpage instead of JSON'));
});

test('safeParseJsonResponse handles malformed JSON and extracts server error fields', async () => {
  const bad = new Response('{broken json', {
    status: 502,
    headers: { 'Content-Type': 'application/json' },
  });
  const badParsed = await safeParseJsonResponse(bad);
  assert.equal(badParsed.ok, false);
  assert.equal(badParsed.isJson, false);
  assert.ok(badParsed.error && badParsed.error.includes('invalid JSON'));

  const errJson = new Response(JSON.stringify({ error: 'Too many failed attempts.' }), {
    status: 429,
    headers: { 'Content-Type': 'application/json' },
  });
  const errParsed = await safeParseJsonResponse<{ error: string }>(errJson);
  assert.equal(errParsed.ok, false);
  assert.equal(errParsed.isJson, true);
  assert.equal(errParsed.status, 429);
  assert.equal(errParsed.error, 'Too many failed attempts.');
});
