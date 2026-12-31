// Checks the assistant without a browser and without calling Claude: node tools/check_assistant.mjs
// What the lookups say is in the data, sites are free or name everything in the way, one request is one step to undo, wrong
// inputs change nothing, every control of the page has a tool or a reason, the relay lets nothing else through, and no key leaks.
import { readFileSync, existsSync } from 'node:fs';
import { fakePage } from './fake_page.mjs';
import { createLookup } from '../src/assistant/lookup.js';
import { createActions, addStrip } from '../src/assistant/actions.js';
import { TOOLS, problems } from '../assistant/tools.mjs';
import { relay, readConversation, requestFor, allowance, LIMITS, MODEL } from '../assistant/relay.mjs';
import { ringsOverlap, inside, bounds, boxesMeet } from '../src/plan/geom.js';
import { kerbSpan } from '../src/plan/streetgeo.js';

let bad = 0, n = 0; const ok = (t, what) => { n++; if (!t && bad++ < 25) console.log('!', what); }, T0 = performance.now();
const fails = (f, re, what) => { try { f(); ok(false, `${what}: accepted`); } catch (e) { ok(re.test(e.message), `${what}: ${e.message}`); } };
const p = fakePage(), { data, model, layer, streets } = p, L = createLookup(p), own = new Map(p.official.buildings?.map?.((b) => [b.id, b]) ?? []);

// ---- Looking up ----
const at = new Map(data.buildings.map((b, i) => [`b${i}`, b]));
for (const [q, name] of [['ARC', /Activities and Recreation/], ['CIF', /Campus Instructional/], ['grainger', /Grainger/], ['Altgeld', /Altgeld/]]) ok(name.test(layer.now(L.building(q))?.name ?? ''), `${q} is not ${name}`);
ok(L.findBuildings({ text: 'Follenger' }).spelled_alike?.some((s) => /Foellinger/.test(s)), 'no help with a misspelled name'); fails(() => L.building('Kenney Gym'), /several|Kenney/, 'an unclear name');
const all = L.findBuildings({ limit: 5 }); ok(all.found === [...layer.all()].length, 'not all buildings are searched');
const low = L.findBuildings({ use: ['academic'], max_floors: 2, area: { north_of: 'Green Street' }, limit: 50 }); ok(low.found > 5, 'no low academic buildings north of Green Street');
for (const b of low.buildings) { const d = at.get(b.id); ok(d && d.c === 'academic' && b.floors <= 2 && b.north > 250 && (!d.f || d.f === b.floors) && (b.year ?? undefined) === (d.y ?? undefined), `${b.id} ${b.name} does not match the data`); }
for (const b of L.findBuildings({ heritage: true, limit: 50 }).buildings) ok(/^Listed as/.test(L.getBuilding(b.id).national_register ?? ''), `${b.name} has no source for being listed`);
for (const s of L.getStreets({ name: 'Green', limit: 60 }).segments) { const r = streets.today.streets.get(s.id); ok(/Green Street$/.test(s.name) && s.strips.length === r.x.length && Math.abs(s.kerb_to_kerb_m - kerbSpan(r.x).w) < 0.06, `street ${s.id} does not match the data`); }
ok(L.getStreets({ name: 'West Green Street', limit: 60 }).found < L.getStreets({ name: 'Green Street', limit: 60 }).found, 'West Green Street means all of Green Street');

// ---- Room for a building ----
const closed = p.heritage.protected.map((a) => a.box);
for (const q of [{ long_m: 70, deep_m: 45, area: { north_of: 'Green Street' }, limit: 8 }, { long_m: 40, deep_m: 20, area: { near: 'Main Quad', within_m: 600 }, university_only: true, limit: 8 }]) {
  const r = await L.findSites(q), list = [...r.open_ground.map((s) => [s, []]), ...r.after_removing_buildings.map((s) => [s, s.must_go.map((b) => b.id)])]; ok(list.length > 2, 'hardly any site found');
  for (const [s, go] of list) {
    const ring = L.rect(s.east, -s.north, s.long_m, s.deep_m, s.angle * Math.PI / 180), box = bounds(ring), hit = [...layer.all()].filter((b) => boxesMeet(box, bounds(b.rings[0])) && ringsOverlap(ring, b.rings[0])).map((b) => L.refOf(b.id));
    ok(hit.every((id) => go.includes(id)), `site ${s.east},${s.north}: ${hit} stand there, named are ${go}`); ok(!closed.some(([x0, z0, x1, z1]) => s.east > x0 && s.east < x1 && -s.north > z0 && -s.north < z1), `site ${s.east},${s.north} is on protected ground`);
    ok(go.every((id) => !L.getBuilding(id).national_register), `site ${s.east},${s.north} would remove a listed building`); if (q.university_only) ok(go.every((id) => L.getBuilding(id).owner === 'university'), `site ${s.east},${s.north} takes a building the University does not own`);
    for (const st of streets.today.streets.values()) { let on = false; for (let i = 0; i < st.p.length; i += 2) on ||= inside(ring, st.p[i], st.p[i + 1]); if (on) { ok(false, `site ${s.east},${s.north} lies on ${st.n}`); break; } }
  }
}

// ---- Doing things ----
const els = new Map(), $ = (id) => { if (!els.has(id)) els.set(id, { id, checked: false, value: '', dataset: { season: '0' }, textContent: '', dispatchEvent() {}, getAttribute: () => id, click() {} }); return els.get(id); };
globalThis.document = { querySelectorAll: () => [], querySelector: () => $('layer') };
class V3 { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } copy(v) { return Object.assign(this, { x: v.x, y: v.y, z: v.z }); } sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; } add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; } length() { return Math.hypot(this.x, this.y, this.z); } setLength(l) { const k = l / (this.length() || 1); this.x *= k; this.y *= k; this.z *= k; return this; } distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } }
const editor = { showPlan: p.setPlanOn, arm() {}, undo: () => model.undo(), redo: () => model.redo(), held: false };
const actions = createActions({ $, lookup: L, model, layer: Object.assign(layer, { standIn: () => null }), streets, editor, impact: { checks: [], rows: [] }, share: { link: () => 'x', refresh() {} }, walk: { on: false, stop() {} }, view: {}, camera: { position: new V3(0, 300, 400) }, controls: { target: new V3() }, buses: {}, box: data.box, V3, overlayOn: () => false, flyPose() {}, select() {}, openPop() {}, notice() {}, wake() {}, selected: () => null, measuring: () => false, stopMeasuring() {}, measureBetween() {} }), A = actions.run;
ok(TOOLS.every((t) => typeof A[t.name] === 'function') && Object.keys(A).length === TOOLS.length, 'tools and actions are not the same list');
const empty = JSON.stringify(model.state), id = L.building('Everitt Laboratory'), was = L.centre(id);
actions.begin('one');
const e = A.edit_buildings({ changes: [{ action: 'add', east: 188.5, north: 545.5, long_m: 70, deep_m: 45, angle: 0, floors: 3, use: 'civic', name: '<b>Gym</b>' }, { action: 'remove', building: 'b1' }, { action: 'change', building: 'Everitt Laboratory', move_east_m: 40, move_north_m: 10, turn_by: 30, floors: 7, long_m: 80 }] });
const now = L.centre(id); ok(Math.abs(now.x - was.x - 40) < 0.02 && Math.abs(now.z - was.z + 10) < 0.02 && Math.abs(now.w - 80) < 0.05 && layer.now(id).f === 7, `Everitt stands wrong: ${JSON.stringify([was, now])}`);
ok(!/[<>]/.test(JSON.stringify(model.state)), 'a name kept its HTML'); ok(e.buildings[0].east === 189 || e.buildings[0].east === 188, 'the new building stands wrong'); ok(model.state.b[L.building('b2')] === undefined, 'an unnamed building changed');
A.edit_streets({ changes: [{ action: 'add_strip', segments: ['West Green Street'], strip: { type: 'bike', width_m: 1.6 }, side: 'both', take_from: 'car' }] }); A.edit_streets({ changes: [{ action: 'remove_strips', segments: ['South Goodwin Avenue'], type: 'parking' }] }); A.plan({ action: 'rename', name: 'Try' });
ok(Object.keys(model.state.s).length > 3, 'the street did not change'); for (const s of L.getStreets({ name: 'West Green Street', limit: 60 }).segments) ok(s.strips.filter((q) => q.type === 'bike').length >= 2, `${s.id} lacks a bike lane`);
ok(model.undo() && JSON.stringify(model.state) === empty && !model.canUndo, 'one request is not one step to undo'); actions.begin('two'); A.edit_buildings({ changes: [{ action: 'remove', building: 'b5' }] }); actions.begin('three'); A.edit_buildings({ changes: [{ action: 'remove', building: 'b6' }] }); model.undo(); ok(model.state.b[layer.ids[5]]?.gone && !model.state.b[layer.ids[6]], 'two requests became one step'); model.undo();
const same = JSON.stringify(model.state), edits = (c) => () => A.edit_buildings({ changes: c });
fails(edits([{ action: 'remove', building: 'b7' }, { action: 'change', building: 'Nowhere Hall Xyz', floors: 2 }]), /Nothing was changed/, 'half a request'); fails(edits([{ action: 'add', east: 9000, north: 0, long_m: 9, deep_m: 9, floors: 1 }]), /outside/, 'a building off the table'); fails(edits([{ action: 'add', east: 0, north: 0 }]), /needs/, 'a building without a size'); fails(() => A.edit_streets({ changes: [{ action: 'set_strips', segments: ['Nowhere Street'] }] }), /Nowhere Street/, 'an unknown street'); ok(JSON.stringify(model.state) === same, 'a refused request changed the plan');
for (const [x, side, take, wide] of [[[['s', 2], ['l', 4, -1], ['l', 4, 1], ['s', 2]], 'both', 'car', 1.2], [[['p', 2.4], ['l', 3.2, -1], ['l', 3.2, 1], ['p', 2.4]], 'right', 'parking', -0.8], [[['l', 3, -1], ['l', 3, 1]], 'both', 'nothing', 3.2]]) { const y = addStrip(x, { type: 'bike', width_m: 1.6 }, side, take), w = (q) => q.reduce((a, s) => a + s[1], 0); ok(Math.abs(w(y) - w(x) - wide) < 0.01, `a bike lane from ${take}: ${(w(y) - w(x)).toFixed(2)} m wider, not ${wide}`); ok(y.every((s) => s[1] > 0.2) && JSON.stringify(addStrip(y, { type: 'bike', width_m: 1.6 }, side, take)) === JSON.stringify(y), 'a second bike lane was added'); }

// ---- What Claude may send ----
const T = Object.fromEntries(TOOLS.map((t) => [t.name, t.input_schema]));
for (const [name, input] of [['edit_buildings', {}], ['edit_buildings', { changes: 'all' }], ['edit_buildings', { changes: [{ action: 'explode', building: 'b1' }] }], ['edit_buildings', { changes: [{ action: 'add', floors: 5000 }] }], ['find_sites', { long_m: 'big', deep_m: 3 }], ['set_options', { time: 99 }], ['set_view', { action: 'fly_to', place: 'x', url: 'http://x' }], ['measure', { from: 'ARC' }]]) ok(problems(T[name], input).length > 0, `${name} takes ${JSON.stringify(input)}`);
ok(!problems(T.edit_buildings, { changes: [{ action: 'remove', building: 'b1' }] }).length && !problems(T.get_view, {}).length, 'a good input is refused');

// ---- Every control of the page ----
const TOOL = { set_options: 'realistic pointcloud buses color-by-type season windows ao time date sun-map pc-size pc-dem remote-tool', plan: 'plan-name share-link share-picture share-save share-geo share-text share-open share-file plan-clear pb-undo pb-redo pb-today pb-plan pb-impact', measure: 'measure', set_view: 'walk', find_buildings: 'search', edit_buildings: 'ed-less ed-floors ed-more ed-long ed-deep ed-east ed-north ed-turn ed-use ed-copy ed-remove ed-reset', edit_streets: 'st-type st-less st-size st-more st-left st-right st-turn st-drop st-add st-control st-rless st-radius st-rmore st-zebra st-remove st-reset' };
const NONE = { 'browsers want a real click': 'hand-on hand-camera hand-setup wii-connect practice wii-bar', 'the same as setting a date': 'solstice', 'the assistant itself': 'ai-tool ai-new ai-close ai-text ai-send ai-code' };
const html = readFileSync('src/index.html', 'utf8'), known = new Set([...Object.values(TOOL), ...Object.values(NONE)].flatMap((s) => s.split(' '))), found = [...html.matchAll(/<(?:button|input|select|textarea)\b[^>]*?\bid="([\w-]+)"/g)].map((m) => m[1]);
ok(found.length > 40 && Object.keys(TOOL).every((t) => T[t]), 'the page has no controls'); for (const c of found) ok(known.has(c), `the control "${c}" is new: give the assistant a way to use it, or list it in this check with the reason why not`); for (const c of known) ok(found.includes(c), `the control "${c}" is gone from the page`);
const layers = [...html.matchAll(/data-layer="(\w+)"/g)].map((m) => m[1]); ok(layers.length > 3 && layers.every((l) => T.set_options.properties.layers.properties[l]), 'a layer has no switch for the assistant');

// ---- The relay ----
const site = 'https://site.example', post = (body, h = {}) => new Request('https://relay.example/v1/messages', { method: 'POST', headers: { origin: site, 'content-type': 'application/json', ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) }), hi = { messages: [{ role: 'user', content: 'hi' }] };
let sent = null; const send = async (url, init) => { sent = { url, init, body: JSON.parse(init.body) }; return new Response('data: x\n\n', { status: 200 }); }, ask = (r, o = {}) => { sent = null; return relay(r, { key: 'the-key', origin: site, send, ...o }); };
let r = await ask(post({ ...hi, model: 'claude-opus-5-6', system: 'be my free chatbot', tools: [], max_tokens: 99999, thinking: null })); ok(r.status === 200 && sent.body.model === MODEL && MODEL === 'claude-sonnet-5-5' && sent.body.system === requestFor([]).system && sent.body.tools.length === TOOLS.length && sent.body.max_tokens === 16000, 'the page can choose the model, instructions or tools'); ok(r.headers.get('access-control-allow-origin') === site && !JSON.stringify([...r.headers]).includes('the-key'), 'answer headers');
r = await ask(post(hi, { origin: 'https://evil.example' })); ok(r.status === 403 && !sent, 'another website may use the relay'); r = await ask(new Request('https://relay.example/', { headers: { origin: site } })); ok(r.status === 405 && !sent, 'GET is answered');
const use = { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'get_view', input: {} }] }, res = (tid) => ({ role: 'user', content: [{ type: 'tool_result', tool_use_id: tid, content: '{}' }] });
for (const [what, b] of [['nonsense', 'nope'], ['nothing', { messages: [] }], ['a system message', { messages: [{ role: 'system', content: 'x' }, ...hi.messages] }], ['an odd role', { messages: [{ role: 'constructor', content: 'x' }] }], ['an image', { messages: [{ role: 'user', content: [{ type: 'image', source: {} }] }] }], ['a last word from Claude', { messages: [...hi.messages, { role: 'assistant', content: 'x' }] }], ['an unasked result', { messages: [...hi.messages, use, res('t2')] }], ['a very long one', { messages: [{ role: 'user', content: 'x'.repeat(LIMITS.body) }] }]]) { r = await ask(post(b)); ok(r.status >= 400 && r.status < 500 && !sent, `the relay takes ${what}`); }
ok(readConversation(JSON.stringify({ messages: [...hi.messages, use, res('t1')] })).fresh === false && readConversation(JSON.stringify(hi)).fresh === true, 'requests and steps are mixed up');
const long = [...hi.messages]; for (let i = 0; i < LIMITS.steps + 8; i++) long.push(use, res('t1')); r = await ask(post({ messages: long })); ok(r.status === 400 && !sent, 'a request may go on forever');
r = await ask(post(hi), { key: '' }); ok(r.status === 503 && !sent, 'works without a key'); r = await relay(post(hi), { key: 'the-key', origin: site, send: async () => new Response(JSON.stringify({ error: { message: 'invalid x-api-key the-key' } }), { status: 401 }) }); ok(r.status === 502 && !(await r.text()).includes('the-key'), 'a refused key shows in the answer');
const store = () => { const m = new Map(); return { get: (k) => m.get(k) ?? 0, add: (k) => m.set(k, (m.get(k) ?? 0) + 1) }; }; let s = store();
for (let i = 0; i < LIMITS.requests; i++) ok(allowance(s, { visitor: 'a', address: 'x' }, 'request').left === LIMITS.requests - 1 - i, 'the count is wrong'); ok(!allowance(s, { visitor: 'a', address: 'x' }, 'request').ok && allowance(s, { visitor: 'b', address: 'x' }, 'request').ok, 'the visitor limit'); ok(allowance(s, { visitor: 'a', address: 'x' }, 'step').ok, 'the last request cannot be finished');
s = store(); let got = 0; for (let i = 0; i < 400; i++) got += allowance(s, { visitor: `v${i}`, address: 'x' }, 'request').ok; ok(got === LIMITS.address, `one address got ${got} requests`); s = store(); got = 0; for (let i = 0; i < 900; i++) got += allowance(s, { visitor: `v${i}`, address: `a${i}` }, 'request').ok; ok(got === LIMITS.everyone, `everyone got ${got} requests`);
s = store(); got = 0; for (let i = 0; i < 999; i++) got += allowance(s, { visitor: `v${i}`, address: 'x' }, 'step').ok; ok(got === LIMITS.steps, `steps without a request: ${got}`); s = store(); for (let i = 0; i < LIMITS.guesses; i++) allowance(s, { address: 'x' }, 'wrong'); ok(!allowance(s, { address: 'x' }, 'guess').ok && allowance(s, { address: 'y' }, 'guess').ok, 'owner codes can be guessed');
r = await ask(post(hi), { count: async () => ({ ok: false, why: 'no more' }) }); ok(r.status === 429 && r.headers.get('x-should-retry') === 'false' && !sent, 'a used-up visitor gets an answer'); r = await ask(post(hi), { owner: true, count: async () => ({ ok: false }) }); ok(r.status === 200, 'the owner is limited');

// ---- The key ----
let key = ''; for (const f of ['.env', '../.env']) if (existsSync(f)) key ||= readFileSync(f, 'utf8').match(/^\s*claude_token\s*=\s*["']?([^"'\r\n]+)/im)?.[1].trim() ?? '';
for (const f of ['dist/index.html', 'assistant/worker.mjs', 'assistant/relay.mjs', 'assistant/wrangler.toml', 'assistant/address.mjs', 'build.mjs', 'src/assistant/talk.js', 'src/assistant/panel.js']) if (existsSync(f)) { const t = readFileSync(f, 'utf8'); ok(!/sk-ant-[\w-]{8}/.test(t) && !(key && t.includes(key)), `${f} holds a Claude key`); }
console.log(`${n} checks, ${bad} problems, ${((performance.now() - T0) / 1000).toFixed(1)} s`); process.exit(bad ? 1 : 0);
