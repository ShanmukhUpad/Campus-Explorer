// Find a building by name, part of a name, or acronym ("CIF", "ECEB", "DCL"), with suggestions while typing.

// What people on campus actually call these. Initials of every name are worked out below, so only names whose
// short form is not simply their initials are listed. Codes in OpenStreetMap ("ref") are included.
const SHORT = {
  'Activities and Recreation Center': ['ARC'],
  'Archives and Special Collections Facility': ['UGL', 'Undergraduate Library'],
  'Campus Recreation Center East': ['CRCE'],
  'Chemical & Life Sciences Building A': ['CLSL'],
  'Chemical & Life Sciences Building B & C': ['CLSL'],
  'Civil and Environmental Engineering Building': ['CEEB', 'CEE'],
  'Florida Avenue Residence Halls (FAR)': ['Florida Avenue Residence Halls'],
  'Funk Library': ['ACES Library'],
  'Graduate School of Library and Information Science': ['iSchool', 'GSLIS'],
  'Gies Memorial Stadium': ['Memorial Stadium', 'Football Stadium'],
  'Grainger Engineering Library': ['GELIB', 'Grainger Library'],
  'Holonyak Micro and Nanotechnology Laboratory': ['MNTL', 'HMNTL'],
  'Illinois Street Residence Halls (ISR)': ['ISR', 'Illinois Student Residence', 'ISR Dining Center', 'Illinois Street Dining Center', 'Food Service Building'],
  'Krannert Center for the Performing Arts': ['KCPA'],
  'Literatures, Cultures & Linguistics Building': ['LCLB', 'FLB', 'Foreign Languages Building'],
  'Main Library': ['Main Stacks'],
  'Natural History Building': ['NHB'],
  'Newmark Civil Engineering Laboratory': ['NCEL'],
  'NCSA Petascale Computing Facility': ['NPCF', 'Blue Waters'],
  'Noyes Laboratory': ['NOYES'],
  'Oglesby Hall': ['FAR Oglesby'],
  'Pennsylvania Avenue Residence Halls (PAR)': ['Pennsylvania Avenue Residence Halls'],
  'Babcock Hall': ['PAR Babcock'],
  'Blaisdell Hall': ['PAR Blaisdell'],
  'Carr Hall': ['PAR Carr'],
  'Saunders Hall': ['PAR Saunders'],
  'Trelease Hall': ['FAR Trelease'],
  'Henry Dale & Betty Smith Football Center': ['Smith Center', 'Smith Football Center'],
  'State Farm Center': ['SFC', 'Assembly Hall'],
  'School of Labor & Employment Relations': ['LER'],
  'Sidney Lu Mechanical Engineering Building': ['LuMEB', 'MEB'],
  'Siebel Center for Computer Science': ['CS', 'SCCS'],
  'Siebel Center for Design': ['SCD'],
  'Student Dining and Residential Programs': ['SDRP', 'Ikenberry Commons', 'Ike'],
  'Temple Hoyne Buell Hall': ['TBH', 'THBH'],
  'Townsend Hall': ['ISR Townsend'],
  'University Laboratory High School': ['Uni High'],
  'Wardall Hall': ['ISR Wardall'],
};
const SMALL = new Set(['of', 'the', 'and', 'for', 'in', 'at', 'a']);
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const tight = (s) => plain(s).replace(/ /g, '');

/** One entry per name, with everything it can be found by. */
export function makeIndex(names) {
  return names.map((name) => {
    const words = plain(name.replace(/\(.*?\)/g, '')).split(' ').filter(Boolean), main = words.filter((w) => !SMALL.has(w));
    const initials = [...new Set([main, words].map((l) => l.map((w) => w[0]).join('')))].filter((s) => s.length > 1);
    const inName = [...name.matchAll(/\(([A-Z]{2,})\)/g)].map((m) => m[1]);
    const short = [...(SHORT[name] ?? []), ...inName];
    return { name, full: plain(name), words, initials, short, badge: short.find((s) => !s.includes(' ')) ?? (main.length > 2 ? initials[0].toUpperCase() : '') };
  });
}

/** Best matches first. Lower score = better; ties go to the shorter name. */
export function search(index, text, max = 8) {
  const q = plain(text), t = tight(text), parts = q.split(' ');
  if (!t) return [];
  const out = [];
  for (const e of index) {
    const short = e.short.map(tight);
    let s = 99;
    if (e.full === q || short.includes(t)) s = 0;
    else if (t.length > 1 && e.initials.includes(t)) s = 1;
    else if (e.full.startsWith(q)) s = 2;
    else if (short.some((a) => a.startsWith(t))) s = 3;
    else if (parts.every((p) => e.words.some((w) => w.startsWith(p)))) s = 4;
    else if (t.length > 1 && e.initials.some((a) => a.startsWith(t))) s = 5;
    else if (q.length > 3 && (e.full.includes(q) || e.short.some((a) => plain(a).includes(q)))) s = 6; // letters inside a word: not for short codes ("ARC" is not "Research")
    if (s < 99) out.push([s, e]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name)).slice(0, max).map((o) => o[1]);
}

/** Wire the box: input + list below it. Arrow keys move, Enter or a click picks, Esc closes the list first. */
export function createSearch({ input, list, names, outside = {}, onPick }) {
  const index = makeIndex([...names, ...Object.keys(outside)]); // outside: campus buildings past the edge of the model, with their distance
  let found = [], at = -1;
  const mark = (i) => {
    at = i;
    [...list.children].forEach((li, k) => li.setAttribute('aria-selected', String(k === i)));
    if (found[i]) { input.setAttribute('aria-activedescendant', `hit-${i}`); list.children[i].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  };
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); mark(-1); };
  const pick = (e) => { input.value = e.name; close(); onPick(e.name); };
  const show = () => {
    found = search(index, input.value);
    list.replaceChildren(...found.map((e, i) => {
      const li = document.createElement('li'), name = document.createElement('span');
      li.id = `hit-${i}`; li.setAttribute('role', 'option');
      const k = e.name.toLowerCase().indexOf(input.value.trim().toLowerCase()), n = input.value.trim().length;
      if (k < 0) name.textContent = e.name;
      else { const b = document.createElement('b'); b.textContent = e.name.slice(k, k + n); name.append(e.name.slice(0, k), b, e.name.slice(k + n)); }
      li.append(name);
      if (e.name in outside) { li.className = 'far'; const c = document.createElement('small'); c.textContent = 'outside the model'; li.append(c); }
      else if (e.badge) { const c = document.createElement('small'); c.textContent = e.badge; li.append(c); }
      li.addEventListener('pointerdown', (ev) => { ev.preventDefault(); pick(e); }); // before the box loses focus
      li.addEventListener('pointermove', () => { if (at !== i) mark(i); });
      return li;
    }));
    const typed = input.value.trim() !== '';
    if (typed && !found.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'No building by that name'; list.append(li); }
    list.hidden = !typed; input.setAttribute('aria-expanded', String(typed)); mark(found.length ? 0 : -1);
  };
  input.addEventListener('input', show);
  input.addEventListener('focus', () => { if (input.value.trim() && !names.includes(input.value)) show(); });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { if (list.hidden) show(); if (found[Math.max(at, 0)]) pick(found[Math.max(at, 0)]); ev.preventDefault(); return; }
    if (list.hidden) { if (ev.key === 'ArrowDown') { show(); ev.preventDefault(); } return; }
    if (ev.key === 'Escape') { close(); ev.stopPropagation(); ev.preventDefault(); }
    else if (found.length && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { mark((at + (ev.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length); ev.preventDefault(); }
  });
}
