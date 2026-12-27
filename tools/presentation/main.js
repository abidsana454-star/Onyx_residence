// Magnolia Trace — single-file client presentation (bundled into presentation.html by build.py)
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DATA = JSON.parse($("#mt-data").textContent);
const fmt = (n) => n.toLocaleString("en-US");

/* ───────────────────────── 3D ───────────────────────── */
const CENTER = new THREE.Vector3(188, 0, -116); // middle of the 15 terraces (model metres)
const VIEWS = {
  hero: { pos: [420, 210, 130], target: [188, 0, -116] },
  aerial: { pos: [330, 260, 120], target: [188, 0, -116] },
  street: { pos: [372, 24, -8], target: [228, 2, -118] },
  plan: { pos: [188.1, 520, -115.9], target: [188, 0, -116] },
};
const look = { sat: { value: 0.32 }, lift: { value: 0.22 } }; // studio colours (shared by all materials)

function b64ToBuffer(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

function startViewer() {
  const host = $("#viewer");
  const canvas = $("#viewer canvas");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    host.classList.add("no-webgl");
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdfe6e8, 520, 1500);
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 6000);
  const hemi = new THREE.HemisphereLight(0xe8f1ff, 0x6f7a63, 1.35);
  const sun = new THREE.DirectionalLight(0xfff0dc, 3.0);
  sun.position.set(CENTER.x - 170, 240, CENTER.z + 150);
  sun.target.position.copy(CENTER);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -230, right: 230, top: 230, bottom: -230, near: 20, far: 900 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.4;
  scene.add(hemi, sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2600, 64), new THREE.MeshStandardMaterial({ color: 0xb9c2b0, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(CENTER.x, -0.25, CENTER.z);
  ground.receiveShadow = true;
  scene.add(ground);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 8;
  controls.maxDistance = 1100;
  controls.target.copy(CENTER);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  camera.position.set(...VIEWS.hero.pos);

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // phones: step back so the whole community fits the narrow screen
    camera.fov = w / h < 0.9 ? 50 : 32;
    // phones: lift the picture so the community sits above the title, not behind it
    if (w / h < 0.9 && !document.body.classList.contains("exploring")) camera.setViewOffset(w, h, 0, h * 0.2, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  // camera moves
  let tween = null;
  const go = (name) => {
    const v = VIEWS[name];
    tween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...v.pos), t1: new THREE.Vector3(...v.target) };
    controls.autoRotate = false;
    $$("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === name));
  };
  ["pointerdown", "wheel", "touchstart"].forEach((e) =>
    canvas.addEventListener(e, () => {
      controls.autoRotate = false;
      tween = null;
    }, { passive: true })
  );

  // load the model (embedded in the page as base64)
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const glb = b64ToBuffer($("#mt-glb").textContent.trim());
  loader.parse(glb, "", (gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uSat = look.sat;
          sh.uniforms.uLift = look.lift;
          sh.fragmentShader = "uniform float uSat; uniform float uLift;\n" + sh.fragmentShader.replace(
            "#include <map_fragment>",
            "#include <map_fragment>\n float l_ = dot(diffuseColor.rgb, vec3(.299,.587,.114));\n diffuseColor.rgb = mix(vec3(l_), diffuseColor.rgb, uSat);\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.94,.93,.9), uLift);"
          );
        };
        m.needsUpdate = true;
      }
    });
    scene.add(gltf.scene);
    host.classList.add("ready");
  }, (err) => {
    console.error(err);
    host.classList.add("no-webgl");
  });

  // style + time of day
  $$("[data-style]").forEach((b) =>
    b.addEventListener("click", () => {
      const studio = b.dataset.style === "studio";
      look.sat.value = studio ? 0.32 : 1;
      look.lift.value = studio ? 0.22 : 0;
      $$("[data-style]").forEach((x) => x.classList.toggle("on", x === b));
    })
  );
  $$("[data-time]").forEach((b) =>
    b.addEventListener("click", () => {
      const dusk = b.dataset.time === "dusk";
      host.classList.toggle("dusk", dusk);
      sun.color.set(dusk ? 0xffbd8a : 0xfff0dc);
      sun.intensity = dusk ? 2.0 : 3.0;
      sun.position.set(CENTER.x + (dusk ? 280 : -170), dusk ? 95 : 240, CENTER.z + (dusk ? 60 : 150));
      hemi.color.set(dusk ? 0xc4cbef : 0xe8f1ff);
      hemi.groundColor.set(dusk ? 0x6b5a55 : 0x6f7a63);
      hemi.intensity = dusk ? 1.45 : 1.35;
      scene.fog.color.set(dusk ? 0xd7b7a8 : 0xdfe6e8);
      ground.material.color.set(dusk ? 0xa99c90 : 0xb9c2b0);
      renderer.toneMappingExposure = dusk ? 1.05 : 1.08;
      $$("[data-time]").forEach((x) => x.classList.toggle("on", x === b));
    })
  );
  $$("[data-view]").forEach((b) => b.addEventListener("click", () => go(b.dataset.view)));
  $("#explore")?.addEventListener("click", () => {
    document.body.classList.add("exploring");
    resize();
    go("aerial");
  });
  $("#exit3d")?.addEventListener("click", () => {
    document.body.classList.remove("exploring");
    resize();
    go("hero");
    setTimeout(() => (controls.autoRotate = true), 1600);
  });

  // render only while the hero is on screen
  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(host);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    if (!visible) return;
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / 1.6);
      const e = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.t0, tween.t1, e);
      if (tween.t >= 1) tween = null;
    }
    controls.update();
    renderer.render(scene, camera);
  });
  window.__mt = { go, ready: () => host.classList.contains("ready") };
}

/* ───────────────────────── site plan ───────────────────────── */
function startSitePlan() {
  const svg = $("#plan-svg");
  const NS = "http://www.w3.org/2000/svg";
  const { w, h } = DATA.sitePlan;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const tip = $("#plan-tip");
  const card = $("#unit-card");
  let filter = "all";
  let sel = null;
  const els = new Map();

  for (const u of DATA.units) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", `u t${u.type}`);
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", `Home ${u.number}, Plan ${u.type}`);
    g.dataset.n = u.number;
    const p = document.createElementNS(NS, "polygon");
    p.setAttribute("points", u.poly.join(" "));
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", u.label[0]);
    t.setAttribute("y", u.label[1]);
    t.textContent = u.number;
    g.append(p, t);
    svg.append(g);
    els.set(u.number, g);
    g.addEventListener("mouseenter", () => showTip(u));
    g.addEventListener("mouseleave", () => (tip.hidden = true));
    g.addEventListener("click", () => select(u.number));
    g.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), select(u.number)));
  }

  function showTip(u) {
    const ty = DATA.types[u.type];
    tip.innerHTML = `<b>Home ${u.number}</b> · Plan ${u.type} · ${ty.bedrooms} bed · ${fmt(ty.livingSqft)} sq ft`;
    tip.style.left = `${(u.label[0] / w) * 100}%`;
    tip.style.top = `${(u.label[1] / h) * 100}%`;
    tip.hidden = false;
  }
  function applyFilter() {
    for (const u of DATA.units) els.get(u.number).classList.toggle("off", filter !== "all" && filter !== u.type);
    $$("[data-filter]").forEach((b) => b.classList.toggle("on", b.dataset.filter === filter));
  }
  function select(n) {
    if (sel) els.get(sel)?.classList.remove("sel");
    sel = n;
    if (!n) {
      card.innerHTML = $("#card-empty").innerHTML;
      bindCard();
      return;
    }
    els.get(n).classList.add("sel");
    const u = DATA.units[n - 1];
    const ty = DATA.types[u.type];
    card.innerHTML = `
      <div class="card-top"><button class="icon" data-step="-1" aria-label="Previous home">‹</button><button class="icon" data-step="1" aria-label="Next home">›</button><button class="link" data-clear>All homes</button></div>
      <p class="eyebrow">Terrace ${Number(u.building.slice(1))} · ${u.end ? "End home" : "Middle home"}</p>
      <div class="card-title"><h3>Home ${u.number}</h3><span class="pill p${u.type}">Plan ${u.type}</span></div>
      <p class="status"><i></i>Availability on request</p>
      <button class="plan-thumb" data-plan="${u.type}" aria-label="Enlarge floor plan"><img src="${$(`#plan-${u.type}`).src}" alt="Plan ${u.type}"><span>Enlarge</span></button>
      <div class="specs"><div><b>${ty.bedrooms}</b><span>Bed</span></div><div><b>${ty.bathrooms}</b><span>Bath</span></div><div><b>1</b><span>Garage</span></div></div>
      ${sizeTable(ty)}
      ${u.typeConfirmed ? "" : '<p class="note">Plan for five-home terraces to be confirmed by the builder.</p>'}
      <a class="btn wide" href="${mail(`Magnolia Trace — Home ${u.number} (Plan ${u.type})`, `Hello,\n\nI'd like to know more about Home ${u.number} (Plan ${u.type}, ${ty.bedrooms} bed) at Magnolia Trace — price, availability and a viewing.\n\nThank you`)}">Request details for Home ${u.number}</a>`;
    bindCard();
  }
  function bindCard() {
    $$("[data-step]", card).forEach((b) => b.addEventListener("click", () => select(((sel - 1 + Number(b.dataset.step) + 65) % 65) + 1)));
    $("[data-clear]", card)?.addEventListener("click", () => select(null));
    $$("[data-plan]", card).forEach((b) => b.addEventListener("click", () => openPlan(b.dataset.plan)));
    $$("[data-show]", card).forEach((b) => b.addEventListener("click", () => ((filter = b.dataset.show), applyFilter())));
  }
  $$("[data-filter]").forEach((b) => b.addEventListener("click", () => ((filter = b.dataset.filter), applyFilter())));
  $("#find").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = Number($("#find input").value.replace(/\D/g, ""));
    if (n >= 1 && n <= 65) {
      filter = "all";
      applyFilter();
      select(n);
    }
  });
  $$("[data-showtype]").forEach((b) =>
    b.addEventListener("click", () => {
      filter = b.dataset.showtype;
      applyFilter();
      select(null);
      $("#siteplan").scrollIntoView({ behavior: "smooth" });
    })
  );
  select(null);
  window.__plan = { select };
}

function sizeTable(ty) {
  const rows = [["Living area", ty.livingSqft], ["Front porch", ty.frontPorchSqft], ["Rear porch", ty.rearPorchSqft], ["Garage", ty.garageSqft]];
  return `<table class="sizes">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${fmt(v)} sq ft</td></tr>`).join("")}<tr class="tot"><td>Total under roof</td><td>${fmt(ty.totalSqft)} sq ft</td></tr></table>`;
}
function mail(subject, body) {
  return `mailto:${DATA.contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
function openPlan(t) {
  const lb = $("#lightbox");
  $("img", lb).src = $(`#plan-${t}`).src;
  $("p", lb).textContent = `${DATA.types[t].name} · ${DATA.types[t].bedrooms} bed · ${fmt(DATA.types[t].livingSqft)} sq ft living`;
  lb.hidden = false;
}

/* ───────────────────────── page ───────────────────────── */
document.addEventListener("DOMContentLoaded", () => {
  $$(".sizes-A").forEach((el) => (el.innerHTML = sizeTable(DATA.types.A)));
  $$(".sizes-B").forEach((el) => (el.innerHTML = sizeTable(DATA.types.B)));
  $$("[data-openplan]").forEach((b) => b.addEventListener("click", () => openPlan(b.dataset.openplan)));
  $("#lightbox").addEventListener("click", (e) => (e.target.closest("img") ? null : ($("#lightbox").hidden = true)));
  document.addEventListener("keydown", (e) => e.key === "Escape" && ($("#lightbox").hidden = true));
  $$("a[data-mail]").forEach((a) => (a.href = mail("Magnolia Trace — enquiry", "Hello,\n\nI'd like prices, availability and a viewing at Magnolia Trace.\n\nThank you")));
  // header shadow + reveal on scroll
  const head = $("header");
  addEventListener("scroll", () => head.classList.toggle("solid", scrollY > innerHeight * 0.6), { passive: true });
  const reveal = () => $$(".reveal:not(.in)").forEach((el) => el.getBoundingClientRect().top < innerHeight * 0.94 && el.classList.add("in"));
  addEventListener("scroll", reveal, { passive: true });
  addEventListener("resize", reveal);
  reveal();
  setTimeout(() => $$(".reveal").forEach((el) => el.classList.add("in")), 6000); // never leave anything hidden
  startSitePlan();
  startViewer();
});
