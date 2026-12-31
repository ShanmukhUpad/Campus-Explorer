// The Cloudflare Worker that the live site talks to. Secrets, set on Cloudflare's website and nowhere in this project:
//   CLAUDE_KEY  the Claude API key        OWNER_CODE  whoever types it into the panel has no daily limit
import { DurableObject } from 'cloudflare:workers';
import { relay, allowance } from './relay.mjs';

const ORIGIN = 'https://shanmukhupad.github.io';
const bytes = (s) => new TextEncoder().encode(s), day = () => new Date().toISOString().slice(0, 10);
const scramble = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');

/** One counter for everybody. Holds only numbers under scrambled names, and only for today. */
export class Counter extends DurableObject {
  constructor(state, env) { super(state, env); this.sql = state.storage.sql; this.sql.exec('CREATE TABLE IF NOT EXISTS n (day TEXT, k TEXT, c INTEGER, PRIMARY KEY (day, k))'); }
  async ask(who, what) {
    const d = day(); if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.parse(`${d}T00:05:00Z`) + 864e5);
    return allowance({ get: (k) => this.sql.exec('SELECT c FROM n WHERE day = ? AND k = ?', d, k).toArray()[0]?.c ?? 0, add: (k) => { this.sql.exec('INSERT INTO n VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET c = c + 1', d, k); } }, who, what);
  }
  async alarm() { this.sql.exec('DELETE FROM n WHERE day < ?', day()); }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/v1/messages') return new Response('Not found', { status: 404 });
    let owner = false, count = null;
    if (request.method === 'POST' && request.headers.get('origin') === ORIGIN) {
      const ip = request.headers.get('cf-connecting-ip') ?? '', salt = `${day()} ${env.CLAUDE_KEY ?? ''}`; // a new scramble every day: nobody can be followed from one day to the next
      const who = { visitor: await scramble(`v ${request.headers.get('x-visitor')?.slice(0, 64) || ip} ${salt}`), address: await scramble(`a ${ip} ${salt}`) }, counter = env.COUNTER.get(env.COUNTER.idFromName('all'));
      count = (what) => counter.ask(who, what);
      const code = request.headers.get('x-owner-code');
      if (code) {
        if (!(await count('guess')).ok) return denied('Too many wrong owner codes today.');
        owner = !!env.OWNER_CODE && crypto.subtle.timingSafeEqual(await crypto.subtle.digest('SHA-256', bytes(code)), await crypto.subtle.digest('SHA-256', bytes(env.OWNER_CODE)));
        if (!owner) { await count('wrong'); return denied('This owner code is not right.'); }
      }
    }
    return relay(request, { key: env.CLAUDE_KEY, origin: ORIGIN, owner, count });
  },
};
const denied = (message) => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message } }), { status: 401, headers: { 'content-type': 'application/json', 'access-control-allow-origin': ORIGIN, vary: 'origin', 'x-should-retry': 'false' } });
