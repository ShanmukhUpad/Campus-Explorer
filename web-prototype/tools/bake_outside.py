"""List the university's buildings just past the edge of the model, so the search can say where they are.
Usage: python tools/bake_outside.py        (reads data/uiuc_floors.json and data/campus.json, writes data/outside.json)"""
import json, math, re
from area import inside as within
model = json.load(open('data/campus.json')); inside = {b['n'] for b in model['buildings'] if b.get('n')}; out = {}
for u in json.load(open('data/uiuc_floors.json')):
    d = math.hypot(u['x'], u['z']) if u['x'] is not None else 0
    if u['x'] is not None and not within(u['x'], u['z']) and u.get('status') == 'Active' and u.get('own') == 'Owned' and u['name'] not in inside and not re.search(r'^\d|Locker|Concessions|Press Box', u['name']): out[u['name'].replace(' & ', ' and ')] = round(d)
json.dump(dict(sorted(out.items(), key=lambda t: t[1])), open('data/outside.json', 'w'), indent=1); print(len(out), 'buildings')
