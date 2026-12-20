"""Fetch the official floor list of every University building near the Main Quad.

Source: UIUC Facilities & Services Archibus database, through the public "Facility Access Maps" site
(https://facilityaccessmaps.fs.illinois.edu). That site shows accessible floor plans and loads each building's
floors with the same read-only query this script sends (AbCommonResources-getDataRecords on the bl and fl tables).

Ownership (Owned / Leased / P3) and status come from the F&S building list (fs.illinois.edu/building-list-by-building-number).
A leased entry may cover only the floors the University rents inside someone else's building.

Output: data/uiuc_floors.json = [{"id": "0067", "name": "...", "lat", "lon", "x", "z", "year", "addr", "own", "status",
         "floors": [["00", "Basement"], ["01", "First"], ...]}, ...] for buildings within 1.25 km.
x, z are meters around the Main Quad (same projection as bake_campus.py).

Usage: python tools/fetch_uiuc_floors.py data/uiuc_floors.json
"""
import json, math, re, sys, urllib.parse as up
import requests

OUT = sys.argv[1]
LAT, LON = 40.1074, -88.2272
KX = math.cos(math.radians(LAT)) * 111320.0
KY = 110540.0
HOST = 'https://facilityaccessmaps.fs.illinois.edu'
PAGE = '/archibus/schema/ab-products/essential/workplace/index.html'

s = requests.Session(); s.headers['User-Agent'] = 'campus-table-prototype'
s.get(HOST + PAGE).raise_for_status()  # session cookie

def dwr(script, method, lines, batch):
    body = '\n'.join(['callCount=1', 'nextReverseAjaxIndex=0', f'c0-scriptName={script}', f'c0-methodName={method}', 'c0-id=0',
                      *lines, f'batchId={batch}', 'instanceId=0', 'page=' + up.quote(PAGE, safe=''),
                      f'scriptSessionId={SSID}/campus', ''])
    r = s.post(f'{HOST}/archibus/dwr/call/plaincall/{script}.{method}.dwr', data=body, headers={'Content-Type': 'text/plain'})
    r.raise_for_status(); return r.text

# DWR's CSRF check wants a script session id that matches the DWRSESSIONID cookie.
SSID = ''
SSID = re.findall(r'"([A-Za-z0-9!~*]{20,})"', dwr('__System', 'generateId', [], 0))[-1]
s.cookies.set('DWRSESSIONID', SSID, domain=up.urlparse(HOST).hostname, path='/archibus')

def records(table, fields, batch):
    enc = lambda v: up.quote(json.dumps(v), safe='')
    reply = dwr('workflow', 'runWorkflowRule', [
        'c0-param0=string:AbCommonResources-getDataRecords', f'c0-e1=string:{table}', f'c0-e2=string:{enc(fields)}',
        f'c0-e3=string:{enc({})}', 'c0-e4=string:0',
        'c0-param1=Object_Object:{tableName:reference:c0-e1, fieldNames:reference:c0-e2, restriction:reference:c0-e3, recordLimit:reference:c0-e4}',
        'c0-param2=null:null'], batch)
    m = re.search(r'jsonExpression:"((?:[^"\\]|\\.)*)"', reply)
    if not m: sys.exit('Unexpected reply: ' + reply[:300])
    data = json.loads(json.loads('"' + m.group(1) + '"'))
    if data.get('hasMoreRecords'): print('warning: more records than returned for', table)
    return data['records']

bl = records('bl', ['bl.bl_id', 'bl.name', 'bl.lat', 'bl.lon', 'bl.date_bl', 'bl.address1'], 1)
fl = records('fl', ['fl.bl_id', 'fl.fl_id', 'fl.name'], 2)
floors = {}
for f in fl: floors.setdefault(f['fl.bl_id'], []).append([f['fl.fl_id'], f.get('fl.name') or ''])

# Ownership and status from the published building list
html = s.get('https://fs.illinois.edu/building-list-by-building-number').text
cell = lambda c: re.sub(r'<[^>]+>|\s+', ' ', c).strip()
owner = {}
for row in re.findall(r'<tr[^>]*>(.*?)</tr>', html, flags=re.S):
    c = [cell(x) for x in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', row, flags=re.S)]
    if len(c) == 7 and c[0].isdigit(): owner[c[0]] = (c[5], c[6])

out = []
for b in bl:
    try: lat, lon = float(b['bl.lat']), float(b['bl.lon'])
    except (KeyError, ValueError): continue
    x, z = (lon - LON) * KX, -(lat - LAT) * KY
    if math.hypot(x, z) > 1250: continue
    out.append({'id': b['bl.bl_id'], 'name': b.get('bl.name'), 'lat': lat, 'lon': lon, 'x': round(x, 1), 'z': round(z, 1),
                'year': b.get('bl.date_bl') or None, 'addr': b.get('bl.address1') or None,
                'own': owner.get(b['bl.bl_id'], (None, None))[0], 'status': owner.get(b['bl.bl_id'], (None, None))[1],
                'floors': sorted(floors.get(b['bl.bl_id'], []))})
json.dump(out, open(OUT, 'w'), indent=0, separators=(',', ':'))
print(len(bl), 'University buildings,', len(fl), 'floor records;', len(out), 'within 1.25 km,',
      sum(bool(b['floors']) for b in out), 'with floors;', 'ownership:', dict(__import__('collections').Counter(b['own'] for b in out)))
