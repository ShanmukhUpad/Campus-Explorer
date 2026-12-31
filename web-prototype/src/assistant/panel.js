// The assistant's button and box. Everything Claude writes is put on the page as text, never as HTML; only links of the form
// [name](b12), [name](+1) and [name](@east,north) turn into buttons that fly there.
import { createTalk } from './talk.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const store = { get(k) { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} } };
const LINK = /\[([^\][\n]{1,90})\]\(([^()\n]{1,120})\)/g, SURE = /^(b\d{1,5}|\+\d{1,4}|@-?\d+(\.\d+)?,\s?-?\d+(\.\d+)?)$/;

/** What a step looks like to the person: while it runs, and once its result is in. */
const DOING = {
  find_buildings: ['Searching the buildings', (o) => `Found ${many(o.found, 'building')}`],
  get_building: ['Looking up buildings', (o) => { const n = o.buildings.map((b) => b.name).filter(Boolean); return `Looked up ${n.slice(0, 2).join(' and ')}${n.length > 2 ? ` and ${n.length - 2} more` : ''}`; }],
  find_sites: ['Looking for sites that fit', (o) => `Measured ${many((o.open_ground?.length ?? 0) + (o.after_removing_buildings?.length ?? 0), 'possible site')}`],
  get_streets: ['Looking up streets', (o) => `Looked up ${many(o.segments.length, 'street segment')}`], get_plan: ['Reading the plan', () => 'Read the plan'], get_view: ['Checking the view', () => 'Checked the view'],
  edit_buildings: ['Changing buildings', (o, i) => { const c = { add: 0, change: 0, remove: 0, reset: 0 }; for (const q of i.changes) c[q.action]++; return Object.entries(c).filter(([, n]) => n).map(([k, n], j) => { const t = `${{ add: 'added', change: 'changed', remove: 'removed', reset: 'reset' }[k]} ${many(n, 'building')}`; return j ? t : t[0].toUpperCase() + t.slice(1); }).join(', '); }],
  edit_streets: ['Changing streets', (o) => `Changed ${o.segments.length ? many(o.segments.length + (o.more_segments ?? 0), 'street segment') : many(o.intersections.length, 'intersection')}`],
  plan: ['Working on the plan', (o, i) => ({ undo: 'Undid the last step', redo: 'Did it again', clear: 'Emptied the plan', show_today: 'Showed today', show_plan: 'Showed the plan', show_impact: 'Opened the comparison', rename: 'Named the plan', link: 'Made a link', open_file: 'Opened the Plan box' }[i.action] ?? 'Saved a file')],
  set_view: ['Moving the view', () => 'Moved the view'], set_options: ['Setting switches', () => 'Set the switches'], measure: ['Measuring', (o) => `Measured ${o.straight_line_m.toLocaleString('en-US')} m`],
};
const EXAMPLES = ['Create a gym on the north side of campus and find out what could make room for it', 'Show the shadows on a December afternoon', 'Add bike lanes to Green Street between Wright and Lincoln', 'Which old buildings near the Main Quad are protected?'];

export function createAssistant({ address, actions, lookup, model, editor, openPop, notice, wake }) {
  const button = $('ai-tool'), box = $('ai-box'), log = $('ai-log'), input = $('ai-text'), send = $('ai-send'), local = address.startsWith('/');
  if (!address) return null; button.hidden = false;
  const visitor = () => { let v = store.get('campus-visitor'); if (!v) { v = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`; store.set('campus-visitor', v); } return v; };
  let busy = null, left = null;
  const talk = createTalk({ address, actions, visitor, ownerCode: () => (local ? '' : store.get('campus-owner-code')), onLeft(n) { left = n; note(); } });
  function note() { $('ai-left').textContent = left === null ? '' : ` ${many(left, 'request')} left today.`; }

  // ---- Opening and closing ----
  function open(on = box.hidden) {
    box.hidden = !on; button.classList.toggle('on', on); button.setAttribute('aria-expanded', String(on)); document.body.classList.toggle('asking', on);
    if (on) { openPop(null); if (!log.children.length) welcome(); if (!window.matchMedia('(pointer: coarse)').matches) input.focus(); }
  }
  button.addEventListener('click', () => open()); $('ai-close').addEventListener('click', () => { open(false); button.focus(); });
  box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (busy) stop(); else { open(false); button.focus(); } });
  $('ai-new').addEventListener('click', () => { stop(); talk.forget(); log.replaceChildren(); welcome(); $('ai-new').hidden = true; input.focus(); });
  function welcome() { const d = el('div', 'ai-start'); d.append(el('p', '', 'Say what you want to see or change. I can do everything the buttons do, and look things up.')); for (const t of EXAMPLES) { const b = el('button', '', t); b.addEventListener('click', () => { input.value = t; grow(); ask(); }); d.append(b); } log.append(d); }

  // ---- Writing ----
  function grow() { input.style.height = 'auto'; input.style.height = `${Math.min(140, input.scrollHeight + 2)}px`; look(); }
  function look() { send.disabled = !busy && !input.value.trim(); send.classList.toggle('stop', !!busy); send.setAttribute('aria-label', busy ? 'Stop' : 'Send'); send.title = busy ? 'Stop' : 'Send'; }
  input.addEventListener('input', grow); input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) ask(); } });
  $('ai-form').addEventListener('submit', (e) => { e.preventDefault(); if (busy) stop(); else ask(); });
  function stop() { busy?.abort(); }

  function goTo(target) { try { actions.run.set_view({ action: 'fly_to', place: target[0] === '@' ? target.slice(1) : target }); wake(); } catch (e) { notice(e.message); } }
  /** Whether a link leads to a place in the model. Claude sometimes writes a name where an id belongs; web addresses never become links. */
  const leads = new Map(); function known(t) { if (SURE.test(t)) return true; if (!leads.has(t)) { let ok = false; try { ok = !/[/:]/.test(t) && !!lookup.place(t); } catch {} leads.set(t, ok); } return leads.get(t); }
  function line(into, text) {
    let at = 0; text = text.replace(/\*\*|__|^#+\s+/g, '');
    for (const m of text.matchAll(LINK)) { into.append(text.slice(at, m.index)); at = m.index + m[0].length; if (!known(m[2])) { into.append(m[1]); continue; } const b = el('button', 'ai-go', m[1]); b.title = 'Show it'; b.addEventListener('click', () => goTo(m[2])); into.append(b); }
    into.append(text.slice(at));
  }
  /** Paragraphs and lists, nothing else. */
  function write(into, text) {
    const out = []; let list = null;
    for (const raw of text.split('\n')) { const t = raw.trim(), m = t.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/); if (!t) { list = null; continue; } if (m) { if (!list) { list = el('ul'); out.push(list); } const li = el('li'); line(li, m[1]); list.append(li); } else { list = null; const p = el('p'); line(p, t); out.push(p); } }
    into.replaceChildren(...out);
  }
  const down = () => { log.scrollTop = log.scrollHeight; };

  async function ask() {
    const text = input.value.trim(); if (!text || busy) return; if (text.length > 4000) { notice('That is too long. Keep it under 4,000 characters.'); return; }
    log.querySelector('.ai-start')?.remove(); input.value = ''; busy = new AbortController(); grow(); $('ai-new').hidden = false;
    const me = el('p', 'ai-me', text), work = el('details', 'ai-work'), head = el('summary', 'busy', 'Thinking'), steps = el('ol'), reply = el('div', 'ai-reply'); work.append(head, steps); log.append(me, work, reply); down();
    const before = model.state, mine = busy; let queued = 0, words = '', n = 0;
    const show = () => { queued = 0; const end = log.scrollHeight - log.scrollTop - log.clientHeight < 60; write(reply, words.replace(/\[[^\]\n]*(\]\([^)\n]*)?$/, '')); if (end) down(); }; // a link still being written stays hidden
    const on = {
      text(t) { words = t; queued ||= requestAnimationFrame(show); }, note(t) { const s = t.replace(/\s+/g, ' ').slice(0, 220); head.textContent = s; steps.append(el('li', 'said', s)); down(); },
      start(name, given) { n++; const [now, then] = DOING[name], li = el('li', 'now', now); steps.append(li); head.textContent = now; down(); return (o, err) => { li.className = err ? 'no' : ''; let t = now; try { if (o) t = then(o, given); } catch {} li.textContent = err ? `${now}: ${err.message.slice(0, 140)}` : t; wake(); }; },
    };
    let problem = '';
    try {
      const { text: answer, stop: why } = await talk.ask(text, stateNow(), on, mine.signal); words = answer;
      if (why === 'refusal') problem = 'Claude declined this request. Try asking for something else.'; else if (why === 'max_tokens') problem = 'The answer became too long and was cut off.'; else if (why === 'tool_use') problem = 'This took more steps than allowed, so I stopped here. Say \u201cgo on\u201d to continue.'; else if (!answer.trim()) words = 'Done.';
    } catch (e) { problem = mine.signal.aborted ? 'Stopped.' : wordsFor(e); if (/owner code/i.test(problem) && !local) $('ai-owner').open = true; }
    cancelAnimationFrame(queued); show(); if (busy === mine) busy = null; look();
    head.className = ''; head.textContent = n ? many(n, 'step') : 'No steps needed'; if (!steps.children.length) work.remove(); if (problem) reply.append(el('p', 'ai-problem', problem));
    if (model.state !== before) after(reply, before); down();
  }
  /** Undo and the comparison, under an answer that changed the plan. */
  function after(reply, before) {
    const mine = model.state, row = el('div', 'btns'), undo = el('button', '', 'Undo this'), more = el('button', '', 'Compare with today'); undo.hidden = !model.canReturnTo(before); more.hidden = model.empty; if (undo.hidden && more.hidden) return; row.append(undo, more); reply.append(row);
    undo.addEventListener('click', () => { editor.showPlan(true); while (model.canReturnTo(before)) model.undo(); undo.textContent = 'Undone'; undo.disabled = true; }); more.addEventListener('click', () => openPop('plan'));
    const off = model.on(() => { undo.hidden = !undo.disabled && !(model.state === mine && model.canReturnTo(before)); if (!row.isConnected) off(); }); // once the plan moved on, the plan bar's own undo is the right one
  }
  const stateNow = () => { const v = actions.run.get_view({}); return { looking_at: v.looking_at, walking: v.walking || undefined, selected: v.selected, look: v.look, shows: v.shows, plan_changes: v.plan_changes, date: v.date, time: v.time, season: v.season_shown }; };
  function wordsFor(e) {
    const A = talk.Anthropic, said = e?.error?.error?.message ?? e?.error?.message;
    if (e instanceof A.APIConnectionError) return 'The assistant could not be reached. Check the connection and send it again.';
    if (e instanceof A.APIError) return said && e.status ? said : 'Claude broke off in the middle. Send it again.';
    console.error('Assistant', e); return 'Something went wrong here. Send it again, or start a new conversation.';
  }

  // ---- The owner's code: only this browser keeps it ----
  const code = $('ai-code'); $('ai-owner').hidden = local; const kept = () => { $('ai-owner-state').textContent = store.get('campus-owner-code') ? 'A code is saved in this browser: no daily limit.' : 'Lifts the daily limit. Kept in this browser only.'; }; kept();
  $('ai-code-form').addEventListener('submit', (e) => { e.preventDefault(); store.set('campus-owner-code', code.value.trim()); code.value = ''; left = null; note(); kept(); });
  look(); return { open, /** Called once the campus is loaded and the plan from last time is open. */ ready() { button.disabled = false; }, get busy() { return !!busy; } };
}
