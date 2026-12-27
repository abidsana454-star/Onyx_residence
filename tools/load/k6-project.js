// P11 (day 9): load test — 500 visitors at once on one project page (k6, https://k6.io).
//   k6 run -e BASE=https://staging.example.com -e API=https://api-staging.example.com -e SLUG=aurelia-residences tools/load/k6-project.js
// Pass: no errors, 95% of pages under 2 s and API answers under 800 ms. Run against STAGING, never production.
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE || "http://localhost:3000";
const API = __ENV.API || "http://localhost:4000";
const SLUG = __ENV.SLUG || "aurelia-residences";

export const options = {
  stages: [
    { duration: "1m", target: 100 },
    { duration: "2m", target: 500 }, // 500 people on the site at the same time
    { duration: "2m", target: 500 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{kind:page}": ["p(95)<2000"],
    "http_req_duration{kind:api}": ["p(95)<800"],
  },
};

export default function () {
  const home = http.get(`${BASE}/`, { tags: { kind: "page" } });
  check(home, { "home 200": (r) => r.status === 200 });
  const list = http.get(`${API}/api/projects/${SLUG}/units`, { tags: { kind: "api" } });
  check(list, { "units 200": (r) => r.status === 200 });
  const page = http.get(`${BASE}/masterplan`, { tags: { kind: "page" } });
  check(page, { "masterplan 200": (r) => r.status === 200 });
  sleep(1 + Math.random() * 3); // a person reads before the next click
}
