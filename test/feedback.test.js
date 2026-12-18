import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture, success } from '../scripts/feedback-fixture.js';
import { handle } from '../worker/index.js';

const sample = { kind: 'Bug', title: 'Test', message: '@test' };
function post(env, upstream, body = sample, id = crypto.randomUUID()) {
  return handle(new Request('https://worker.example/feedback', {
    method: 'POST', body: JSON.stringify(body),
    headers: { Origin: 'https://example.org', 'Content-Type': 'application/json',
      'CF-Connecting-IP': '192.0.2.1', 'Idempotency-Key': id },
  }), env, upstream);
}

test('one mutation per reservation, including concurrent requests and replay', async () => {
  const env = fixture();
  let calls = 0;
  const id = crypto.randomUUID();
  function upstream(url, options) {
    calls++;
    assert.equal(url, 'https://api.linear.app/graphql');
    assert.deepEqual(JSON.parse(options.body).variables.input, {
      teamId: 'bit', projectId: 'cashflow', stateId: 'triage', title: '[Cashflow · Bug] Test', description: '    ＠test',
    });
    return success();
  }
  const send = () => post(env, upstream, sample, id);
  const results = await Promise.all([send(), send()]);
  assert.ok(results.some(r => r.status === 201));
  assert.equal((await send()).status, 200);
  assert.equal((await post(env, upstream, sample)).status, 429);
  assert.equal((await post(env, upstream, { ...sample, title: 'changed' }, id)).status, 409);
  assert.equal(calls, 1);
});

test('reject extra data, invalid text, wrong origin and excess submissions', async () => {
  const env = fixture();
  for (const patch of [{ scenario: {} }, { title: ' ' }, { title: 'x'.repeat(121) }, { kind: 'Task' },
    { message: 1 }, { message: 'x'.repeat(2001) }]) {
    assert.equal((await post(env, success, { ...sample, ...patch })).status, 400);
  }
  assert.equal((await post({ ...env, ORIGIN: 'other' }, success)).status, 403);
  for (let i = 0; i < 6; i++) {
    assert.equal((await post(env, success, { ...sample, title: String(i) })).status, i < 5 ? 201 : 429);
  }
});

test('never confirm a wrong destination, GraphQL error or uncertain delivery', async () => {
  for (const upstream of [success, () => Response.json({ errors: [{}] }), () => { throw new Error(); }]) {
    const env = { ...fixture(), PROJECT: 'other' };
    const id = crypto.randomUUID();
    const response = await post(env, upstream, sample, id);
    assert.equal((await response.json()).confirmed, false);
    assert.equal((await post(env, success, sample, id)).status, 409);
  }
});

test('accept the configured lowercase secret and fail closed without credentials', async () => {
  const env = fixture();
  delete env.LINEAR_KEY;
  assert.equal((await post(env, success)).status, 503);
  env.linear_key = 'synthetic';
  const response = await post(env, (url, options) => {
    assert.equal(options.headers.Authorization, 'synthetic');
    return success();
  });
  assert.equal(response.status, 201);
});

test('never follows a Linear redirect or confirms delivery', async () => {
  let calls = 0;
  const response = await post(fixture(), (url, options) => {
    calls++;
    assert.equal(url, 'https://api.linear.app/graphql');
    assert.equal(options.redirect, 'manual');
    return Response.redirect('https://other.example/feedback', 307);
  });
  assert.equal(calls, 1);
  assert.equal(response.status, 502);
  assert.equal((await response.json()).confirmed, false);
});
