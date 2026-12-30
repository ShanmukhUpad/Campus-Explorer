// Checks the building search: node tools/check_search.mjs
import { readFileSync } from 'node:fs';
import { makeIndex, search } from '../src/search.js';
const outside = Object.keys(JSON.parse(readFileSync('data/outside.json', 'utf8')));
const names = [...new Set(JSON.parse(readFileSync('data/campus.json', 'utf8')).buildings.map((b) => b.n).filter(Boolean))], index = makeIndex([...names, ...outside]);
const want = { ARC: 'Activities and Recreation Center', arc: 'Activities and Recreation Center', CIF: 'Campus Instructional Facility', cif: 'Campus Instructional Facility', ECEB: 'Electrical and Computer Engineering Building', ece: 'Electrical and Computer Engineering Building', DCL: 'Digital Computer Laboratory',
  MEL: 'Mechanical Engineering Lab', LuMEB: 'Sidney Lu Mechanical Engineering Building', NCSA: 'National Center for Supercomputing Applications', BIF: 'Business Instructional Facility', NHB: 'Natural History Building', DKH: 'David Kinley Hall',
  MSEB: 'Materials Science & Engineering Building', IGB: 'Institute for Genomic Biology (IGB)', KCPA: 'Krannert Center for the Performing Arts', CRCE: 'Campus Recreation Center East', UGL: 'Archives and Special Collections Facility', FLB: 'Literatures, Cultures & Linguistics Building',
  altg: 'Altgeld Hall', union: 'Illini Union', 'illini un': 'Illini Union', 'siebel des': 'Siebel Center for Design', 'st johns ch': "St. John's Chapel", foell: 'Foellinger Auditorium', 'eng hall': 'Engineering Hall', 'C.I.F.': 'Campus Instructional Facility', 'grainger lib': 'Grainger Engineering Library', ncel: 'Newmark Civil Engineering Laboratory',
  ISR: 'Illinois Street Residence Halls (ISR)', 'illinois student residence': 'Illinois Street Residence Halls (ISR)', 'illinois street res': 'Illinois Street Residence Halls (ISR)' };
let bad = 0;
for (const [q, n] of Object.entries(want)) { const hit = search(index, q)[0]?.name; if (hit !== n) { bad++; console.log(`"${q}" finds ${hit}, wanted ${n}`); } }
for (const n of names) if (!search(index, n).some((e) => e.name === n)) { bad++; console.log('own name not found:', n); }
if (search(index, 'arc').some((e) => /soybean/i.test(e.name))) { bad++; console.log('"arc" matches Research'); }
if (search(index, 'zzzz').length || search(index, '  ').length) { bad++; console.log('nonsense finds something'); }
console.log(`${names.length} names, ${Object.keys(want).length} sample searches, ${bad} problems`);
process.exit(bad ? 1 : 0);
