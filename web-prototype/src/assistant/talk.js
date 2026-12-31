// The conversation with Claude. The page sends it to the relay (assistant/relay.mjs), which adds the key, the instructions and the
// tools; the tools themselves run here, because they work this page. Anthropic's own SDK does the loop: call, run tools, call again.
import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { TOOLS, problems } from '../../assistant/tools.mjs';

const MOST = 26000; // characters of one tool result
const STEPS = 25; // calls to Claude for one request, as in the relay's limits
const STOPPED = 'I was stopped before I finished this.';

export function createTalk({ address, actions, visitor, ownerCode, onLeft }) {
  let history = [], runs = 0;
  const client = new Anthropic({
    baseURL: new URL(address, location.href).href.replace(/\/$/, ''), apiKey: 'held-by-the-relay', dangerouslyAllowBrowser: true, maxRetries: 0,
    fetch: async (url, init) => { const h = new Headers(init.headers); h.set('x-visitor', visitor()); const code = ownerCode(); if (code) h.set('x-owner-code', code); const r = await fetch(url, { ...init, headers: h }), n = r.headers.get('x-requests-left'); onLeft(n === null ? null : Number(n)); return r; },
  });
  /** Ends a history that was cut off in a way Claude accepts next time: every tool call answered, Claude's turn last. Nothing earlier is touched. */
  function close(list) {
    const last = list.at(-1), calls = last?.role === 'assistant' && Array.isArray(last.content) ? last.content.filter((b) => b.type === 'tool_use') : [];
    if (calls.length) list = [...list, { role: 'user', content: calls.map((b) => ({ type: 'tool_result', tool_use_id: b.id, content: 'The person stopped this.', is_error: true })) }];
    return list.at(-1).role === 'user' ? [...list, { role: 'assistant', content: [{ type: 'text', text: STOPPED }] }] : list;
  }

  /** Sends one request. on: { text(soFar), note(text), start(name, input) -> done(result or null, error) }. Returns { text, stop }. */
  async function ask(text, state, on, signal) {
    actions.begin(`${Date.now().toString(36)}-${++runs}`); let used = 0;
    const tools = TOOLS.map((t) => betaTool({ name: t.name, description: t.description, inputSchema: t.input_schema, run: async (input) => {
      signal.throwIfAborted(); used++; const done = on.start(t.name, input), wrong = problems(t.input_schema, input);
      try {
        if (wrong.length) throw new Error(`This input does not fit: ${wrong.slice(0, 5).join('; ')}.`);
        const out = await actions.run[t.name](input); done(out, null); const s = JSON.stringify(out); return s.length > MOST ? `${s.slice(0, MOST)} … cut off here. Ask for less at a time.` : s;
      } catch (e) { done(null, e); if (!(e instanceof Error) || /is not a function|undefined|null/.test(e.message)) console.error('Assistant tool', t.name, e); throw e; }
    } }));
    const mine = [...history, { role: 'user', content: [{ type: 'text', text: `<page>${JSON.stringify(state)}</page>` }, { type: 'text', text }] }];
    // thread: false sends the whole conversation each time; the relay checks it and keeps nothing.
    const runner = client.beta.messages.toolRunner({ model: 'claude-sonnet-5-5', max_tokens: 16000, messages: mine, tools, stream: true, max_iterations: STEPS, thread: false }, { signal });
    let last = null, stop = null;
    try {
      for await (const stream of runner) {
        let so = ''; last = null; stream.on('text', (d) => { so += d; on.text(so); });
        stream.on('contentBlock', (b) => { if (b.type === 'thinking' && b.thinking?.trim()) on.note(b.thinking.trim()); });
        last = await stream.finalMessage(); stop = last.stop_reason;
        if (stop !== 'tool_use') break; // a call that was cut off is never run
        if (so.trim()) { on.note(so.trim()); on.text(''); }
      }
    } catch (e) {
      if (used) history = close([...runner.params.messages]); // what was done stays known; a request that did nothing is forgotten
      throw e;
    }
    if (stop === 'refusal') return { text: '', stop }; // forgotten: Claude would decline the next one because of it
    const list = [...runner.params.messages]; if (last && list.at(-1)?.role !== 'assistant') list.push({ role: 'assistant', content: last.content });
    history = close(list); return { text: last?.content.filter((b) => b.type === 'text').map((b) => b.text).join('') ?? '', stop };
  }
  return { ask, forget() { history = []; }, get length() { return history.length; }, Anthropic };
}
