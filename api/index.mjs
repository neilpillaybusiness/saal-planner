// The planner's server on Vercel. vercel.json sends every /api/ address here. It needs two settings, and the Deploy button asks for both:
//   DATABASE_URL       a Postgres database (Neon's free one, added by the button)
//   PLANNER_PASSWORD   the owner's password, at least 8 characters
// Optional: UPDATE_HOOK, a deploy hook, so that Update now works in the planner without pasting anything
import { attachDatabasePool } from '@vercel/functions';
import pg from 'pg';
import pkg from '../package.json' with { type: 'json' };
import { createCore } from '../server/core.mjs';
import { postgresStore } from '../server/postgres.mjs';

const env = process.env; const url = env.DATABASE_URL || env.POSTGRES_URL; const owner = env.PLANNER_PASSWORD ?? '';
let store = null; if (url) { const pool = new pg.Pool({ connectionString: url, max: 4, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 }); pool.on('error', (e) => console.error('database', e.message)); attachDatabasePool(pool); store = postgresStore(pool); }
const handle = createCore({ store, owner, signup: 'closed', problem: !url ? 'database' : owner.length < 8 ? 'password' : null, version: pkg.version, host: 'vercel', hook: env.UPDATE_HOOK ?? '', repo: env.VERCEL_GIT_PROVIDER === 'github' && env.VERCEL_GIT_REPO_OWNER ? `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}` : null });

async function answer(request) {
  const at = new URL(request.url); const headers = Object.fromEntries(request.headers);
  const a = await handle({ method: request.method, path: at.pathname, query: at.searchParams, headers, hosts: [headers['x-forwarded-host'], headers.host, at.host], https: true, ip: headers['x-real-ip'] ?? '?', body: request.body });
  const out = new Headers(); for (const [k, v] of Object.entries(a.headers)) for (const x of [v].flat()) out.append(k, x); // each cookie needs a line of its own
  return new Response(JSON.stringify(a.json), { status: a.status, headers: out });
}
export const GET = answer; export const POST = answer;
