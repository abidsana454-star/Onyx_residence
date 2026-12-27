"""Build ONE self-contained presentation file (3D model, site plan, plans, data, fonts, code inside).
Usage: python3 tools/presentation/build.py <out.html>
Contact details: edit CONTACT below (empty email = the mail app opens with no address filled in)."""
import base64, json, os, subprocess, sys, html
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "../.."))
WEB = os.path.join(ROOT, "web/public")
GLB = os.environ.get("GLB", "/home/claude/client/glb/magnolia-trace-site.glb")
CONTACT = {"email": "", "phone": "", "company": "Onyx Renders"}
out = sys.argv[1]

def b64(path): return base64.b64encode(open(path, "rb").read()).decode()
def data_uri(path, mime): return f"data:{mime};base64,{b64(path)}"

# 1 · bundle the JS (three.js + loader + controls + meshopt + page code) into one IIFE
esb = os.path.join(ROOT, "backend/node_modules/esbuild/bin/esbuild")
subprocess.run([esb, os.path.join(HERE, "main.js"), "--bundle", "--minify", "--format=iife", "--target=es2020",
                f"--outfile={HERE}/bundle.js", "--log-level=warning"], check=True, env={**os.environ, "NODE_PATH": os.path.join(ROOT, "web/node_modules")},
               cwd=os.path.join(ROOT, "web"))
js = open(os.path.join(HERE, "bundle.js")).read().replace("</script", "<\\/script")

# 2 · fonts
F = os.path.join(HERE, "node_modules/@fontsource")
faces = [("Cormorant Garamond", "normal", 500, "cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2"),
         ("Montserrat", "normal", 400, "montserrat/files/montserrat-latin-400-normal.woff2"),
         ("Montserrat", "normal", 500, "montserrat/files/montserrat-latin-500-normal.woff2"),
         ("Montserrat", "normal", 600, "montserrat/files/montserrat-latin-600-normal.woff2")]
fonts = "".join(f'@font-face{{font-family:"{n}";font-style:{s};font-weight:{w};font-display:swap;src:url({data_uri(os.path.join(F, p), "font/woff2")}) format("woff2")}}' for n, s, w, p in faces)

# 3 · data
proj = json.load(open(os.path.join(WEB, "projects/magnolia/project.json")))
units = [{k: u[k] for k in ("number", "building", "type", "typeConfirmed", "end", "poly", "label")} for u in proj["units"]]
data = {"sitePlan": {"w": proj["sitePlan"]["w"], "h": proj["sitePlan"]["h"]}, "types": proj["types"], "units": units, "contact": CONTACT}
for t in data["types"].values(): t.pop("plan", None)
ca = sum(u["type"] == "A" for u in units); cb = len(units) - ca

box = "".join(f"<p>{html.escape(k)}: <b>{html.escape(v)}</b></p>" for k, v in (("Email", CONTACT["email"]), ("Phone", CONTACT["phone"])) if v) \
      or "<p><b>Onyx Renders</b></p><p>Interactive 3D sales presentations for real estate.</p><p>Ask your Onyx Renders contact for prices and availability.</p>"

t = open(os.path.join(HERE, "template.html")).read()
rep = {
  "/*FONTS*/": fonts,
  "RENDER_AERIAL": data_uri(os.path.join(WEB, "projects/magnolia/aerial-north.webp"), "image/webp"),
  "SITEPLAN_SMALL": data_uri(os.path.join(WEB, "projects/magnolia/siteplan-1200.webp"), "image/webp"),
  "SITEPLAN": data_uri(os.path.join(WEB, "projects/magnolia/siteplan.webp"), "image/webp"),
  "PLAN_A": data_uri(os.path.join(WEB, "floor-plans/magnolia/unit-a.webp"), "image/webp"),
  "PLAN_B": data_uri(os.path.join(WEB, "floor-plans/magnolia/unit-b.webp"), "image/webp"),
  "ROOMS_A": " · ".join(proj["types"]["A"]["rooms"]), "ROOMS_B": " · ".join(proj["types"]["B"]["rooms"]),
  "COUNT_A": str(ca), "COUNT_B": str(cb),
  "AMENITIES": "".join(f"<li>{html.escape(a)}</li>" for a in proj["amenities"]),
  "CONTACT_BOX": box,
  "DATA_JSON": json.dumps(data, separators=(",", ":")).replace("</", "<\\/"),
}
for k in sorted(rep, key=len, reverse=True): t = t.replace(k, rep[k])
t = t.replace("GLB_B64", b64(GLB)).replace("<script>SCRIPT</script>", f"<script>{js}</script>")
open(out, "w").write(t)
print("wrote", out, round(os.path.getsize(out) / 1e6, 1), "MB")
