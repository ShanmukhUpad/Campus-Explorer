// The relay between the page and Claude. It holds the key, which must never reach a browser, and decides everything about a request
// except the conversation: model, instructions, tools and length. So nobody can use it as a free Claude for something else.
// Runs in two places: the Cloudflare Worker (worker.mjs, for the live site) and the dev server (build.mjs, only for this computer).

import { PROMPT } from './prompt.mjs';
import { TOOLS } from './tools.mjs';

export const MODEL = 'claude-sonnet-5-5';
/** The limits for visitors. Whoever has the owner code, and the dev server, have none but `body` and `messages`. */
export const LIMITS = {
  requests: 20, // messages a visitor may write in a day
  address: 100, // messages from one internet address in a day: a dormitory or lab may share one
  everyone: 200, // messages from all visitors together in a day
  steps: 25, // calls to Claude for one message
  body: 600_000, // characters of conversation
  messages: 240,
  guesses: 10, // wrong owner codes from one address in a day
};
const BETA = 'thinking-display-updates-2026-08-18'; // Claude's short notes between tool calls
const BLOCKS = { user: ['text', 'tool_result'], assistant: ['text', 'thinking', 'redacted_thinking', 'tool_use'] };

const say = (status, type, message, headers) => new Response(JSON.stringify({ type: 'error', error: { type, message } }), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false', ...headers } });

/** Reads a conversation from the page. Returns { messages, fresh: a new message from the person, not the results of tools }, or what is wrong. */
export function readConversation(text) {
  if (text.length > LIMITS.body) return { wrong: 'This conversation has become too long. Start a new one.', status: 413 };
  let raw; try { raw = JSON.parse(text); } catch { return { wrong: 'Not readable.' }; }
  const list = raw?.messages; if (!Array.isArray(list) || !list.length) return { wrong: 'There is no conversation in this request.' };
  if (list.length > LIMITS.messages) return { wrong: 'This conversation has become too long. Start a new one.', status: 413 };
  const messages = []; let calls = new Set();
  for (const [i, m] of list.entries()) {
    if (!m || !Object.hasOwn(BLOCKS, m.role) || (i === 0 && m.role !== 'user')) return { wrong: 'Only messages from the person and from Claude are accepted.' };
    const content = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content;
    if (!Array.isArray(content) || !content.length || !content.every((b) => b && BLOCKS[m.role].includes(b.type))) return { wrong: 'This request holds something the assistant does not take.' };
    for (const b of content) if (b.type === 'tool_result' && (!calls.has(b.tool_use_id) || (typeof b.content !== 'string' && !(Array.isArray(b.content) && b.content.every((c) => c?.type === 'text'))))) return { wrong: 'This request holds a result nobody asked for.' };
    calls = new Set(m.role === 'assistant' ? content.filter((b) => b.type === 'tool_use').map((b) => b.id) : []); messages.push({ role: m.role, content: m.content });
  }
  const last = list.at(-1); if (last.role !== 'user') return { wrong: 'The last message has to come from the person.' };
  let steps = 0; for (let i = list.length - 1; i >= 0; i--) { if (list[i].role === 'assistant') steps++; else if (typeof list[i].content === 'string' || list[i].content.some((b) => b.type === 'text')) break; }
  return { messages, fresh: typeof last.content === 'string' || last.content.some((b) => b.type === 'text'), steps };
}

/** What is sent to Claude: ours, with their conversation in it. */
export const requestFor = (messages) => ({
  model: MODEL, max_tokens: 16000, stream: true, thinking: { type: 'adaptive', display: 'updates' }, output_config: { effort: 'medium' }, cache_control: { type: 'ephemeral' },
  system: PROMPT, tools: TOOLS.map((t) => ({ ...t, eager_input_streaming: true })), messages,
});

/**
 * Handles one request. `key`: the Claude key. `origin`: the only website that may ask (null on the dev server). `owner`: true when the
 * limits do not apply. `count(what)`: counts and says whether that is still allowed: { ok, left, why } (null: nothing is counted).
 */
export async function relay(request, { key, origin = null, owner = false, count = null, send = fetch }) {
  const cors = origin ? { 'access-control-allow-origin': origin, vary: 'origin', 'access-control-expose-headers': 'x-requests-left, x-should-retry' } : {};
  if (origin && request.headers.get('origin') !== origin) return say(403, 'permission_error', 'This assistant only works on the Campus Explorer website.');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': request.headers.get('access-control-request-headers') ?? 'content-type', 'access-control-max-age': '86400' } });
  if (request.method !== 'POST') return say(405, 'invalid_request_error', 'Only POST.', cors);
  if (!key) return say(503, 'api_error', 'The assistant is not set up yet: its Claude key is missing.', cors);
  if (Number(request.headers.get('content-length') ?? 0) > LIMITS.body * 1.5) return say(413, 'request_too_large', 'This conversation has become too long. Start a new one.', cors);
  const talk = readConversation(await request.text());
  if (talk.wrong) return say(talk.status ?? 400, 'invalid_request_error', talk.wrong, cors);
  if (talk.steps > LIMITS.steps + 5) return say(400, 'invalid_request_error', 'This request took too many steps.', cors);
  let left = null;
  if (count && !owner) { const c = await count(talk.fresh ? 'request' : 'step'); if (!c.ok) return say(429, 'rate_limit_error', c.why, cors); left = c.left; }
  let answer; const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  try { for (const pause of [1500, 4000, 0]) { answer = await send('https://api.anthropic.com/v1/messages', { method: 'POST', signal: request.signal, headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-beta': BETA }, body: JSON.stringify(requestFor(talk.messages)) }); if (!pause || !(answer.status === 429 || answer.status >= 500)) break; await answer.body?.cancel(); await wait(pause); } }
  catch (e) { if (request.signal?.aborted) return new Response(null, { status: 499 }); return say(502, 'api_error', 'Claude could not be reached. Try again in a moment.', cors); }
  if (!answer.ok) { // never hand on what a refused key or an empty account looks like from inside
    const own = [400, 413, 429, 529].includes(answer.status) ? await answer.json().catch(() => null) : null; console.log('Claude answered', answer.status, own?.error?.type ?? '', own?.error?.message ?? '');
    const text = answer.status === 429 || answer.status === 529 ? 'Claude is busy right now. Try again in a minute.' : answer.status === 401 || answer.status === 403 ? 'The assistant\u2019s Claude key was refused.' : /credit|billing|usage limit/i.test(own?.error?.message ?? '') ? 'The assistant has used up its budget for now.' : 'Claude could not work with this request. Start a new conversation.';
    return say(answer.status === 529 ? 529 : answer.status === 429 ? 429 : 502, 'api_error', text, cors);
  }
  return new Response(answer.body, { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', ...(left !== null && { 'x-requests-left': String(left) }), ...cors } });
}

/** The counting itself, on any store with get(key) and add(key). `who`: scrambled visitor and address. Days are UTC. */
export function allowance(store, { visitor, address }, what) {
  const v = store.get(`v:${visitor}`), a = store.get(`a:${address}`), all = store.get('all'), again = 'It starts again at midnight UTC (6 or 7 in the evening in Illinois).';
  if (what === 'guess') return { ok: store.get(`g:${address}`) < LIMITS.guesses };
  if (what === 'wrong') { store.add(`g:${address}`); return { ok: false }; }
  if (what === 'step') { // steps belong to requests that were counted
    if (store.get(`s:${address}`) >= Math.max(1, a) * LIMITS.steps || store.get('steps') >= LIMITS.everyone * LIMITS.steps) return { ok: false, why: 'This request took too many steps. Ask for something smaller.' };
    store.add(`s:${address}`); store.add('steps'); return { ok: true, left: Math.max(0, LIMITS.requests - v) };
  }
  if (v >= LIMITS.requests) return { ok: false, why: `That was request ${LIMITS.requests} of ${LIMITS.requests} for today. ${again}` };
  if (a >= LIMITS.address) return { ok: false, why: `Too many requests came from this internet connection today. ${again}` };
  if (all >= LIMITS.everyone) return { ok: false, why: `The assistant has answered as many visitors as it can today. ${again}` };
  store.add(`v:${visitor}`); store.add(`a:${address}`); store.add('all'); return { ok: true, left: LIMITS.requests - v - 1 };
}
