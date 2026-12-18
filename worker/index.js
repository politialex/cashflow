const mutation = `mutation Feedback($input: IssueCreateInput!) {
  issueCreate(input: $input) {
    success issue { id team { id } project { id } state { id type } }
  }
}`;

async function readFeedback(request) {
  if (!request.body) return;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  for await (const chunk of request.body) {
    size += chunk.length;
    if (size > 16384) return;
    text += decoder.decode(chunk, { stream: true });
  }
  const raw = JSON.parse(text + decoder.decode());
  if (!raw || Object.keys(raw).length !== 3 || !['Idea', 'Bug'].includes(raw.kind)
      || typeof raw.title !== 'string' || typeof raw.message !== 'string'
      || raw.title.length > 120 || raw.message.length > 2000 || /[\r\n]/.test(raw.title)) return;
  const title = raw.title.trim();
  const message = raw.message.trim();
  if (title && message) return { kind: raw.kind, title, message };
}

async function submit(request, env, upstream) {
  const id = request.headers.get('Idempotency-Key');
  const linearKey = env.LINEAR_KEY || env.linear_key;
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip || !linearKey || !env.TEAM || !env.PROJECT || !env.TRIAGE || !env.DB) return 503;
  if (!/^application\/json$/i.test(request.headers.get('Content-Type'))
      || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)) return 400;
  const data = await readFeedback(request).catch(() => null);
  if (!data) return 400;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(linearKey),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  async function fingerprint(value) {
    const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  const client = await fingerprint('ip:' + ip);
  const digest = await fingerprint('body:' + JSON.stringify(data));
  const db = env.DB;
  // One atomic reservation across isolates. Never retry an uncertain mutation.
  const claim = await db.prepare(`INSERT OR IGNORE INTO submissions(id,digest,client,created)
    SELECT ?,?,?,unixepoch() WHERE
    (SELECT count(*) FROM submissions WHERE created > unixepoch()-3600 AND client=?) < 5
    AND (SELECT count(*) FROM submissions WHERE created > unixepoch()-86400) < 100
    AND NOT EXISTS (SELECT 1 FROM submissions WHERE created > unixepoch()-600 AND client=? AND digest=?)
    RETURNING id`).bind(id, digest, client, client, client, digest).first();
  if (!claim) {
    const existing = await db.prepare('SELECT digest, confirmed FROM submissions WHERE id=?').bind(id).first();
    if (!existing) return 429;
    return existing.digest === digest && existing.confirmed ? 200 : 409;
  }
  // Housekeeping must never block sending a valid new report.
  try {
    await db.prepare('DELETE FROM submissions WHERE created < unixepoch()-604800').run();
  } catch {
    console.warn('feedback: retention cleanup failed');
  }
  const input = {
    teamId: env.TEAM, projectId: env.PROJECT, stateId: env.TRIAGE,
    title: '[Cashflow · ' + data.kind + '] ' + data.title.replaceAll('@', '＠'),
    description: '    ' + data.message.replaceAll('@', '＠').replace(/\r\n?|\n/g, '\n    '),
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let payload;
  try {
    const result = await upstream('https://api.linear.app/graphql', {
      // Inspect the status without following redirects or forwarding credentials.
      method: 'POST', redirect: 'manual', signal: controller.signal,
      headers: { Authorization: linearKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: mutation, variables: { input } }),
    });
    if (!result.ok) {
      console.warn('feedback: Linear HTTP status', result.status);
      return 502;
    }
    payload = await result.json();
  } catch (error) {
    console.warn('feedback: Linear transport failed', error?.name);
    return 504;
  } finally {
    clearTimeout(timeout);
  }
  const created = payload.data?.issueCreate;
  const issue = created?.issue;
  if (payload.errors?.length || created?.success !== true || !issue?.id ||
      issue.team?.id !== env.TEAM || issue.project?.id !== env.PROJECT ||
      issue.state?.id !== env.TRIAGE || issue.state?.type !== 'triage') return 502;
  try {
    await db.prepare('UPDATE submissions SET confirmed=1 WHERE id=?').bind(id).run();
  } catch {
    console.warn('feedback: confirmation persistence failed');
  }
  return 201;
}

export async function handle(request, env, upstream = (url, options) => fetch(url, options)) {
  if (new URL(request.url).pathname !== '/feedback' || !env.ORIGIN ||
      request.headers.get('Origin') !== env.ORIGIN) return new Response(null, { status: 403 });
  const headers = {
    'Access-Control-Allow-Origin': env.ORIGIN, 'Access-Control-Allow-Methods': 'POST',
    'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key', 'Cache-Control': 'no-store',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const status = request.method === 'POST' ? await submit(request, env, upstream).catch(() => 503) : 405;
  return Response.json({ confirmed: status === 201 || status === 200 }, { status, headers });
}

export default { fetch: (request, env) => handle(request, env) };
