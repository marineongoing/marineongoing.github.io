#!/usr/bin/env python3
"""Vérification automatique des apps marineongoing.

Lance depuis la racine du dépôt :  python3 .claude/outils/verifier.py

1. Syntaxe : chaque <script> des pages et chaque sw.js passe dans `node --check`.
2. Ouverture : chaque page est ouverte dans un navigateur sans écran (Playwright),
   en largeur iPhone (390 px) et ordinateur (1440 px). On relève les erreurs JS,
   les fichiers du site introuvables et les pages qui débordent en largeur.
3. Règles du dépôt : préfixe de cache de chaque sw.js, rien de secret dans les fichiers.

Le script ne modifie rien. Il n'écrit que dans /tmp.
"""
import os, re, subprocess, sys, time, tempfile, glob

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PAGES = ["index.html", "life/index.html", "study/index.html", "body/index.html"]
SW_PREFIX = {"life/sw.js": "mon-quotidien-v", "study/sw.js": "bts-ndrc-v", "body/sw.js": "body-v"}
SECRETS = [r"sb_secret_[A-Za-z0-9_-]{10,}", r"sk-ant-[A-Za-z0-9_-]{10,}", r"sbp_[A-Za-z0-9]{20,}", r"ghp_[A-Za-z0-9]{20,}",
           r"github_pat_[A-Za-z0-9_]{20,}", r"eyJhbGciOi[A-Za-z0-9_.-]{80,}"]
problemes = []

def p(msg): problemes.append(msg); print("  PROBLÈME :", msg)

# 1. Syntaxe
print("1. Syntaxe JavaScript")
tmp = tempfile.mkdtemp(prefix="mog-check-")
for f in PAGES:
    s = open(os.path.join(ROOT, f), encoding="utf-8").read()
    for i, m in enumerate(re.finditer(r"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>", s, re.S)):
        if "json" in m.group(1): continue
        ext = ".mjs" if "module" in m.group(1) else ".js"
        path = os.path.join(tmp, f.replace("/", "_") + f"_{i}{ext}")
        open(path, "w", encoding="utf-8").write(m.group(2))
        r = subprocess.run(["node", "--check", path], capture_output=True, text=True)
        if r.returncode: p(f"{f}, script qui commence ligne {s[:m.start(2)].count(chr(10)) + 1} : {r.stderr.strip()[:400]}")
for f in glob.glob(os.path.join(ROOT, "**", "*.js"), recursive=True):
    if "/.claude/" in f or "/supabase/" in f: continue
    r = subprocess.run(["node", "--check", f], capture_output=True, text=True)
    if r.returncode: p(f"{os.path.relpath(f, ROOT)} : {r.stderr.strip()[:400]}")

# 3. Règles du dépôt (avant le navigateur, c'est rapide)
print("2. Règles du dépôt")
for sw, pre in SW_PREFIX.items():
    s = open(os.path.join(ROOT, sw), encoding="utf-8").read()
    if not re.search(r'CACHE\s*=\s*"' + re.escape(pre) + r'\d+"', s): p(f"{sw} : numéro de cache « {pre}NN » introuvable")
    for other in re.findall(r'startsWith\("([^"]+)"\)', s):
        if not pre.startswith(other): p(f"{sw} supprime des caches d'un autre préfixe : {other}")
out = subprocess.run(["git", "-C", ROOT, "ls-files"], capture_output=True, text=True).stdout.split()
for f in out:
    if not re.search(r"\.(html|js|ts|sql|md|json|webmanifest|py)$", f) or f.startswith(".claude/"): continue
    s = open(os.path.join(ROOT, f), encoding="utf-8", errors="ignore").read()
    for pat in SECRETS:
        if re.search(pat, s): p(f"{f} contient peut-être un secret (motif {pat})")

# 2. Ouverture dans le navigateur
print("3. Ouverture des pages (iPhone 390 px et ordinateur 1440 px)")
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("  (Playwright absent : étape sautée. Installe-le avec `pip install playwright && playwright install chromium`.)")
    sync_playwright = None

def supabase_local():
    """Le bac à sable n'atteint pas toujours jsdelivr : on sert une copie npm de supabase-js si on en trouve une."""
    for d in [os.path.join(tempfile.gettempdir(), "mog-deps"), os.path.expanduser("~/.cache/mog-deps")]:
        f = os.path.join(d, "node_modules/@supabase/supabase-js/dist/umd/supabase.js")
        if os.path.exists(f): return f
    d = os.path.join(tempfile.gettempdir(), "mog-deps"); os.makedirs(d, exist_ok=True)
    subprocess.run(["npm", "i", "@supabase/supabase-js@2", "--silent"], cwd=d, capture_output=True)
    f = os.path.join(d, "node_modules/@supabase/supabase-js/dist/umd/supabase.js")
    return f if os.path.exists(f) else None

if sync_playwright:
    port = 8765
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port)], cwd=ROOT,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    sb = supabase_local()
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch()
            for w, h, nom in [(390, 844, "iPhone"), (1440, 900, "ordinateur")]:
                for page in ["/", "/life/", "/study/", "/body/"]:
                    ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block")
                    if sb: ctx.route("**/supabase-js@2/**", lambda r: r.fulfill(path=sb, content_type="application/javascript"))
                    # Les polices et Supabase en ligne ne sont pas joignables ici : on les ignore.
                    ctx.route(re.compile(r"^https://(?!cdn\.jsdelivr).*"), lambda r: r.abort())
                    pg = ctx.new_page(); errs = []
                    pg.on("pageerror", lambda e: errs.append("erreur JS : " + str(e).split("\n")[0]))
                    pg.on("console", lambda m: errs.append("console : " + m.text[:200])
                          if m.type == "error" and "Failed to load resource" not in m.text and "Failed to fetch" not in m.text else None)
                    pg.on("response", lambda r: errs.append(f"fichier introuvable : {r.url}")
                          if r.status == 404 and f"localhost:{port}" in r.url else None)
                    pg.goto(f"http://localhost:{port}{page}", wait_until="load"); pg.wait_for_timeout(2500)
                    if pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"):
                        errs.append("la page déborde en largeur (défilement horizontal)")
                    for e in dict.fromkeys(errs): p(f"{nom} {page} : {e}")
                    ctx.close()
            b.close()
    finally:
        srv.kill()

print()
print("Aucun problème trouvé." if not problemes else f"{len(problemes)} problème(s) trouvé(s).")
sys.exit(1 if problemes else 0)
