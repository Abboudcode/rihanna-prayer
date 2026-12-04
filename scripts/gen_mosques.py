import json, math, time, urllib.request, urllib.parse, os

CITIES = [
  ('Dearborn','USA',42.3223,-83.1763), ('Detroit','USA',42.3314,-83.0458), ('Chicago','USA',41.8781,-87.6298),
  ('Houston','USA',29.7604,-95.3698), ('Los Angeles','USA',34.0522,-118.2437), ('Toronto','Canada',43.6532,-79.3832),
  ('London','UK',51.5074,-0.1278), ('Beirut','Lebanon',33.8938,35.5018), ('Najaf','Iraq',31.9994,44.3233),
  ('Karbala','Iraq',32.6164,44.0249), ('Qom','Iran',34.6416,50.8746), ('Tehran','Iran',35.6892,51.3890),
  ('Mashhad','Iran',36.2605,59.6168), ('Mecca','Saudi Arabia',21.4225,39.8262), ('New York','USA',40.7128,-74.006),
  ('Dallas','USA',32.7767,-96.797), ('Montreal','Canada',45.5017,-73.5673), ('Vancouver','Canada',49.2827,-123.1207),
  ('Birmingham','UK',52.4862,-1.8904), ('Manchester','UK',53.4808,-2.2426), ('Baghdad','Iraq',33.3152,44.3661),
  ('Basra','Iraq',30.5085,47.7804), ('Riyadh','Saudi Arabia',24.7136,46.6753), ('Jeddah','Saudi Arabia',21.4858,39.1925),
  ('Dubai','UAE',25.2048,55.2708), ('Kuwait City','Kuwait',29.3759,47.9774), ('Manama','Bahrain',26.2285,50.586),
  ('Doha','Qatar',25.2854,51.531), ('Muscat','Oman',23.588,58.3829), ('Sydney','Australia',-33.8688,151.2093),
  ('Berlin','Germany',52.52,13.405), ('Paris','France',48.8566,2.3522), ('Stockholm','Sweden',59.3293,18.0686),
  ('Amsterdam','Netherlands',52.3676,4.9041),
]
ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
OUT = os.path.expanduser('~/workspace/noor-prayer/sources/mosques_by_city.json')

def hav(a,b,c,d):
    R=6371; x=math.radians(c-a); y=math.radians(d-b)
    h=math.sin(x/2)**2+math.cos(math.radians(a))*math.cos(math.radians(c))*math.sin(y/2)**2
    return R*2*math.atan2(math.sqrt(h), math.sqrt(1-h))

def query(lat, lng):
    q = (f'[out:json][timeout:60];(node["amenity"="place_of_worship"]["religion"="muslim"](around:30000,{lat},{lng});'
         f'way["amenity"="place_of_worship"]["religion"="muslim"](around:30000,{lat},{lng});'
         f'node["building"="mosque"](around:30000,{lat},{lng});way["building"="mosque"](around:30000,{lat},{lng}););out center tags 80;')
    body = urllib.parse.urlencode({'data': q}).encode()
    for ep in ENDPOINTS:
        for attempt in range(2):
            try:
                req = urllib.request.Request(ep, data=body, headers={'User-Agent': 'RihannaPrayer/1.0 (mosque dataset)', 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded'})
                with urllib.request.urlopen(req, timeout=150) as r:
                    return json.loads(r.read().decode('utf-8')).get('elements', [])
            except Exception as e:
                print('  retry', ep, type(e).__name__, flush=True)
                time.sleep(5)
    return None

result = {}
if os.path.exists(OUT):
    result = json.load(open(OUT))
for name, country, lat, lng in CITIES:
    if name in result and result[name]:
        print('skip (done):', name, flush=True); continue
    print('querying', name, flush=True)
    els = query(lat, lng)
    if els is None:
        print('  FAILED', name, flush=True); continue
    cands = []
    for el in els:
        la = el.get('lat') or (el.get('center') or {}).get('lat')
        lo = el.get('lon') or (el.get('center') or {}).get('lon')
        if la is None: continue
        t = el.get('tags', {})
        addr = ' '.join(x for x in [t.get('addr:housenumber'), t.get('addr:street'), t.get('addr:city')] if x)
        cands.append({'name': t.get('name') or 'Mosque (name not listed)', 'lat': la, 'lng': lo, 'addr': addr, 'd': hav(lat, lng, la, lo)})
    cands.sort(key=lambda c: c['d'])
    named = [c for c in cands if not c['name'].startswith('Mosque (')] or cands
    top = named[:10]
    for c in top: c.pop('d', None)
    result[name] = top
    print(' ', name, '->', [(c['name']) for c in top], flush=True)
    json.dump(result, open(OUT, 'w'), ensure_ascii=False, indent=1)
print('DONE', len(result), 'cities')
