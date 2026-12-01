"""Genera assets/famosos.json para el modo «Mobilen gætter» de quien-es.html.
Datos de Wikidata (CC0) vía QLever. Se ejecuta a mano de vez en cuando:
    python tools/build-famosos.py
El juego NO se conecta a nada: solo lee el JSON que sale de aquí."""
import json, urllib.error, urllib.request, urllib.parse, csv, io, os, sys

EP = "https://qlever.dev/api/wikidata"
PRE = """PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#> """

import hashlib, time, tempfile
CACHE = os.path.join(tempfile.gettempdir(), "famosos-cache"); os.makedirs(CACHE, exist_ok=True)
def q(sparql):
    fn = os.path.join(CACHE, hashlib.md5(sparql.encode()).hexdigest() + ".json")
    if os.path.exists(fn): return json.load(open(fn, encoding="utf-8"))
    for i in range(6):
        try: rows = q_(sparql, "https://query.wikidata.org/sparql" if i % 2 else EP); break
        except Exception as e:
            print("reintento", i, e, file=sys.stderr)
            if getattr(e, "code", 500) not in (429, 500, 502, 503, 504) or i == 5: raise
            time.sleep(5 * (i + 1))
    json.dump(rows, open(fn, "w", encoding="utf-8")); time.sleep(1.5)
    return rows
def q_(sparql, ep=EP):
    data = urllib.parse.urlencode({"query": PRE + sparql}).encode()
    req = urllib.request.Request(ep, data=data, headers={"Accept": "text/csv", "User-Agent": "clase-quien-es-builder/1.0",
                                                         "Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=300) as r:
        rows = list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))
    for row in rows:
        for k, v in row.items():
            v = v or ""; row[k] = v.rsplit("/", 1)[1] if v.startswith("http://www.wikidata.org/entity/") else v
    return rows

DK = "wd:Q756617 wd:Q35"
def pool(extra, limit):
    return q(f"""SELECT ?p (MAX(?s) AS ?sl) WHERE {{ ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?s ; wdt:P569 ?b . {extra} }}
             GROUP BY ?p ORDER BY DESC(?sl) LIMIT {limit}""")

people = {}
for rows in (pool('FILTER(?b >= "1935-01-01T00:00:00Z"^^xsd:dateTime)', 3000),
             pool('FILTER(?b < "1935-01-01T00:00:00Z"^^xsd:dateTime && ?b > "1000-01-01T00:00:00Z"^^xsd:dateTime)', 300),
             pool(f'VALUES ?c {{ {DK} }} ?p wdt:P27 ?c . FILTER(?b >= "1925-01-01T00:00:00Z"^^xsd:dateTime)', 900),
             pool('VALUES ?c { wd:Q29 } ?p wdt:P27 ?c . FILTER(?b >= "1950-01-01T00:00:00Z"^^xsd:dateTime)', 250)):   # España
    for r in rows: people.setdefault(r["p"], {"id": r["p"], "s": int(r["sl"])})
ids = list(people)
print(len(ids), "personas", file=sys.stderr)

def batched(fn):
    out = []
    for i in range(0, len(ids), 700): out += fn(" ".join("wd:" + x for x in ids[i:i+700]))
    return out

# Datos básicos
for r in batched(lambda V: q(f"""SELECT ?p ?g ?b ?d ?img ?es ?en ?da WHERE {{ VALUES ?p {{ {V} }}
      OPTIONAL {{ ?p wdt:P21 ?g }} OPTIONAL {{ ?p wdt:P569 ?b }} OPTIONAL {{ ?p wdt:P570 ?d }} OPTIONAL {{ ?p wdt:P18 ?img }}
      OPTIONAL {{ ?p rdfs:label ?es FILTER(LANG(?es)="es") }} OPTIONAL {{ ?p rdfs:label ?en FILTER(LANG(?en)="en") }}
      OPTIONAL {{ ?p rdfs:label ?da FILTER(LANG(?da)="da") }} }}""")):
    P = people[r["p"]]
    P.setdefault("g", {"Q6581097": "m", "Q6581072": "f"}.get(r["g"], P.get("g")))
    if r["b"][:4].lstrip("-").isdigit() and "y" not in P: P["y"] = int(r["b"][:4]) if not r["b"].startswith("-") else -int(r["b"][1:5])
    if r["d"]: P["dead"] = 1
    if r["img"] and "img" not in P: P["img"] = urllib.parse.unquote(r["img"].rsplit("/", 1)[1])
    for k in ("es", "en", "da"):
        if r[k] and k not in P: P[k] = r[k].strip('"').split('"@')[0]

# País (normalizado: Reino de Dinamarca → Dinamarca) y continente
ctry = {}
for r in batched(lambda V: q(f"""SELECT ?p ?c ?cont WHERE {{ VALUES ?p {{ {V} }} ?p wdt:P27 ?c . OPTIONAL {{ ?c wdt:P30 ?cont }} }}""")):
    c = {"Q756617": "Q35", "Q174193": "Q145", "Q161885": "Q145", "Q15180": "Q159", "Q34266": "Q159", "Q713750": "Q183", "Q16957": "Q183", "Q7318": "Q183", "Q43287": "Q183", "Q12560": "Q43", "Q172579": "Q38"}.get(r["c"], r["c"])
    P = people[r["p"]]; P.setdefault("c", []); P.setdefault("k", [])
    if c not in P["c"]: P["c"].append(c)
    cont = {"Q49": "am", "Q18": "am", "Q46": "eu", "Q48": "as", "Q15": "af", "Q55643": "oc", "Q538": "oc"}.get(r["cont"])
    if cont and cont not in P["k"]: P["k"].append(cont)

# Oficios: categoría A1 ← cualquier ocupación que sea subclase
OCC = {"futbolista": "Q937857", "tenista": "Q10833314", "baloncesto": "Q3665646", "piloto": "Q378622", "ciclista": "Q2309784",
       "balonmano": "Q12840545", "deportista": "Q2066131", "cantante": "Q177220", "rapero": "Q2252262", "musico": "Q639669",
       "actor": "Q33999", "politico": "Q82955", "youtuber": "Q17125263", "cientifico": "Q901", "escritor": "Q36180",
       "pintor": "Q1028181", "empresario": "Q43845", "modelo": "Q4610556", "comico": "Q245068", "director": "Q2526255",
       "inventor": "Q205375", "astronauta": "Q11631", "rey": "Q116", "boxeador": "Q11338576"}
OCC["presidente"] = "Q30461"; OCC["jefe"] = "Q48352"
AW = {"oscar": "Q19020", "grammy": "Q41254", "nobel": "Q7191", "balondeoro": "Q166177"}
# 1) valores crudos de cada persona  2) a qué categoría pertenece cada valor (consulta pequeña)
raw = batched(lambda V: q(f"""SELECT DISTINCT ?p ?v WHERE {{ VALUES ?p {{ {V} }} {{ ?p wdt:P106 ?v }} UNION {{ ?p wdt:P39 ?v }} UNION {{ ?p wdt:P166 ?v }} }}"""))
vals = sorted({r["v"] for r in raw})
cat = {}
for name, Q in list(OCC.items()) + list(AW.items()):
    for i in range(0, len(vals), 1500):
        V = " ".join("wd:" + x for x in vals[i:i+1500])
        for r in q(f"""SELECT DISTINCT ?v WHERE {{ VALUES ?v {{ {V} }} ?v (wdt:P279|wdt:P31)* wd:{Q} }}"""):
            cat.setdefault(r["v"], set()).add(name)
for r in raw:
    for name in cat.get(r["v"], ()):
        if name == "jefe": name = "presidente"
        key = "a" if name in AW else "o"
        L = people[r["p"]].setdefault(key, [])
        if name not in L: L.append(name)

# Equipos (solo los que salen mucho, se eligen en el juego)
for r in batched(lambda V: q(f"""SELECT DISTINCT ?p ?t WHERE {{ VALUES ?p {{ {V} }} ?p wdt:P54 ?t . ?t wdt:P31 wd:Q476028 }}""")):
    people[r["p"]].setdefault("t", []).append(r["t"])

# Nombres de países y equipos frecuentes
from collections import Counter
cc = Counter(c for P in people.values() for c in P.get("c", []))
tc = Counter(t for P in people.values() for t in P.get("t", []))
topc = [c for c, n in cc.most_common(40) if n >= 12]
topt = [t for t, n in tc.most_common(25) if n >= 8]
lab = {r["x"]: r for r in q(f"""SELECT ?x ?es ?da WHERE {{ VALUES ?x {{ {' '.join('wd:'+x for x in topc+topt)} }}
       OPTIONAL {{ ?x rdfs:label ?es FILTER(LANG(?es)="es") }} OPTIONAL {{ ?x rdfs:label ?da FILTER(LANG(?da)="da") }} }}""")}
clean = lambda s: s.strip('"').split('"@')[0]
out = []
for P in people.values():
    name = P.get("es") or P.get("en")
    if not name or name.startswith("Q") or "g" not in P or "y" not in P: continue
    P["n"] = name
    if P.get("da") and P["da"] != name: P["nd"] = P["da"]
    for k in ("es", "en", "da"): P.pop(k, None)
    P["c"] = [c for c in P.get("c", []) if c in topc]
    P["t"] = [t for t in P.get("t", []) if t in topt]
    for k in ("c", "k", "o", "a", "t"):
        if not P.get(k): P.pop(k, None)
    out.append(P)
out.sort(key=lambda P: -P["s"])
data = {"fuente": "Wikidata (CC0) · fotos: Wikimedia Commons",
        "paises": {c: [clean(lab[c]["es"]), clean(lab[c]["da"])] for c in topc if c in lab and lab[c]["es"]},
        "equipos": {t: clean(lab[t]["es"] or lab[t]["da"]) for t in topt if t in lab},
        "p": out}
dst = os.path.join(os.path.dirname(__file__), "..", "assets", "famosos.json")
with open(dst, "w", encoding="utf-8") as f: json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print(len(out), "guardadas,", os.path.getsize(dst)//1024, "KB", file=sys.stderr)
