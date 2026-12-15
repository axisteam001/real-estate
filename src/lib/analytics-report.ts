/**
 * The statistics report of one project for one period: everything shown on the Analytics page (Traffic + Property).
 *  · reportDocument(): a printable A4 page with the real charts (SVG), saved as PDF by the browser.
 *  · reportEmail(): the same report for an email (charts drawn with tables: email apps do not show SVG).
 * No DOM and no React: it runs in the browser (PDF export) and on the server (periodic email).
 */

export type AnalyticsData = {
  period: { days: number; from: string; bucketDays: number };
  traffic: {
    sessions: number; sessionsDelta: number | null; unique: number; uniqueDelta: number | null; returning: number; returningDelta: number | null;
    sources: { key: string; n: number; pct: number }[];
    qr?: { id: string; label: string; n: number }[];
    devices: { key: string; n: number; pct: number }[];
    os: { key: string; n: number; pct: number }[];
    series: { t: string; sessions: number; unique: number }[];
    geo: { location: string; visitors: number; sessions: number; avg: number }[];
    locations: number;
    engagement: { engaged: number; returning: number; quick: number };
    recent: { visitor: string; source: string; device: string; location: string; properties: string[]; duration: number; at: string }[];
  };
  property: {
    viewedUnits: number; totalUnits: number; views: number; viewsDelta: number | null; favorites: number; favoritesDelta: number | null;
    inquiries: number; inquiryRate: number;
    units: { villa: string; model: string; mesh?: string | null; viewers: number; views: number; favorites: number; inquiries: number; avgTime: number; rate: number; level: "high" | "medium" | "low" }[];
    byModel: { model: string; avgTime: number; views: number }[];
  };
};

export type ReportPlan = { image: string; width: number; height: number; units: Record<string, [number, number][]> };

export type ReportSectionKey =
  | "t-kpi" | "t-sources" | "t-devices" | "t-time" | "t-geo" | "t-engage" | "t-recent" | "t-daily"
  | "p-kpi" | "p-viewed" | "p-fav" | "p-heat" | "p-inq" | "p-model" | "p-units";

/** Everything the report can hold, in page order. */
export const REPORT_SECTIONS: { key: ReportSectionKey; group: "traffic" | "property"; label: string }[] = [
  { key: "t-kpi", group: "traffic", label: "الأرقام الرئيسية (الزوار)" },
  { key: "t-sources", group: "traffic", label: "مصادر الزيارات ورموز QR" },
  { key: "t-devices", group: "traffic", label: "توزيع الأجهزة" },
  { key: "t-time", group: "traffic", label: "الزوار والزيارات عبر الزمن" },
  { key: "t-geo", group: "traffic", label: "مواقع الزوار" },
  { key: "t-engage", group: "traffic", label: "ملخص التفاعل" },
  { key: "t-recent", group: "traffic", label: "أحدث الزيارات" },
  { key: "t-daily", group: "traffic", label: "جدول الزيارات حسب التاريخ" },
  { key: "p-kpi", group: "property", label: "الأرقام الرئيسية (العقارات)" },
  { key: "p-viewed", group: "property", label: "العقارات الأكثر مشاهدة" },
  { key: "p-fav", group: "property", label: "الوحدات الأكثر إعجاباً" },
  { key: "p-heat", group: "property", label: "خريطة الاهتمام بالعقارات" },
  { key: "p-inq", group: "property", label: "العقارات الأكثر تواصلاً" },
  { key: "p-model", group: "property", label: "متوسط التفاعل حسب نوع العقار" },
  { key: "p-units", group: "property", label: "جدول جميع الفلل" },
];
export const ALL_SECTIONS = REPORT_SECTIONS.map((s) => s.key);

export type ReportInput = {
  project: string;
  data: AnalyticsData;
  /** e.g. "آخر 30 يوماً" or "1 نوفمبر 2026 – 30 نوفمبر 2026" */
  periodLabel: string;
  sections?: ReportSectionKey[];
  /** absolute URL of the logo */
  logo: string;
  /** top-view plan of the project, with the absolute URL of its folder */
  plan?: { plan: ReportPlan; base: string } | null;
};

/* ---------------- shared labels and figures ---------------- */

const C = { blue: "#3978F6", green: "#10B981", amber: "#F59E0B", red: "#EF5362", indigo: "#7C83C9" };
const SOURCE: Record<string, { label: string; color: string }> = {
  direct: { label: "رابط مباشر", color: C.blue },
  qr: { label: "رمز QR", color: C.green },
  instagram: { label: "إنستغرام", color: C.amber },
  facebook: { label: "فيسبوك", color: C.red },
};
const DEVICE: Record<string, { label: string; color: string }> = {
  mobile: { label: "الجوال", color: C.blue },
  desktop: { label: "الكمبيوتر", color: C.green },
  tablet: { label: "الجهاز اللوحي", color: C.amber },
};
const DEVICE_AR: Record<string, string> = { mobile: "جوال", desktop: "كمبيوتر", tablet: "جهاز لوحي" };
const LEVEL: Record<string, string> = { high: "مرتفع", medium: "متوسط", low: "منخفض" };
const HEAT: Record<string, string> = { high: "#34c58a", medium: "#f5b740", low: "#c3ccda" };
const MODEL_COLORS = [C.blue, C.green, C.amber, C.red, C.indigo, C.blue];

const fmtN = (n: number) => n.toLocaleString("en-US");
const fmtDur = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const place = (s: string) => (s === "Unknown" ? "غير معروف" : s);
const dayLabel = (t: string) => new Date(t).toLocaleDateString("ar-u-nu-latn", { month: "short", day: "numeric" });
const longDate = (d: Date) => d.toLocaleDateString("ar-u-nu-latn", { month: "long", day: "numeric", year: "numeric" });
const when = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString("ar-u-nu-latn", { month: "short", day: "numeric" })}، ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};
const deltaText = (v: number | null, all: boolean) =>
  all ? "منذ إطلاق الجولة" : v === null ? "لا توجد بيانات للفترة السابقة" : `${v >= 0 ? "↑" : "↓"} ${Math.abs(v)}% مقارنة بالفترة السابقة`;
const deltaTone = (v: number | null, all: boolean) => (all || v === null ? "muted" : v >= 0 ? "up" : "down");

type Slice = { key: string; label: string; value: number; pct: number; color: string };

/** the figures of every chart, worked out once (same rules as the Analytics page) */
function derive(d: AnalyticsData) {
  const t = d.traffic;
  const p = d.property;
  const out: Slice[] = [];
  let other = 0;
  for (const s of t.sources) {
    if (SOURCE[s.key]) out.push({ key: s.key, label: SOURCE[s.key].label, value: s.n, pct: s.pct, color: SOURCE[s.key].color });
    else other += s.n;
  }
  for (const k of Object.keys(SOURCE)) if (!out.some((x) => x.key === k)) out.push({ key: k, label: SOURCE[k].label, value: 0, pct: 0, color: SOURCE[k].color });
  if (other) out.push({ key: "other", label: "أخرى", value: other, pct: Math.round((other / Math.max(1, t.sessions)) * 1000) / 10, color: C.indigo });
  const order = ["direct", "qr", "facebook", "instagram", "other"];
  const sources = out.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));

  const units = [...p.units].sort((a, b) => a.villa.localeCompare(b.villa, undefined, { numeric: true }));
  const top = (k: "viewers" | "favorites" | "inquiries", n: number) => [...units].filter((u) => u[k] > 0).sort((a, b) => b[k] - a[k] || b.views - a.views).slice(0, n);
  const topInq = (() => {
    const head = top("inquiries", 5);
    if (!head.length) return head;
    const rest = [...units].filter((u) => !head.includes(u)).sort((a, b) => b.views - a.views || b.viewers - a.viewers);
    return [...head, ...rest].slice(0, 5);
  })();
  const models = p.byModel.filter((m) => m.views).slice(0, 6);
  const devices = ["mobile", "desktop", "tablet"].map((k) => {
    const x = t.devices.find((v) => v.key === k);
    return { key: k, label: DEVICE[k].label, pct: x?.pct ?? 0, color: DEVICE[k].color };
  });
  return {
    sources,
    devices,
    units,
    topViewed: top("viewers", 5),
    topFav: top("favorites", 20),
    topInq,
    models,
    maxModel: Math.max(1, ...models.map((m) => m.avgTime)),
    byViews: [...units].sort((x, y) => y.views - x.views || x.villa.localeCompare(y.villa, undefined, { numeric: true })),
    weekly: d.period.bucketDays > 1,
  };
}

const want = (input: ReportInput) => {
  const s = new Set(input.sections?.length ? input.sections : ALL_SECTIONS);
  return (k: ReportSectionKey) => s.has(k);
};

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : 10) * p;
}

/* ================= printable report (PDF) ================= */

function donutSvg(slices: Slice[], total: number, unit: string) {
  const size = 150, r = 58, w = 26, c = 2 * Math.PI * r;
  const sum = slices.reduce((n, s) => n + s.value, 0) || 1;
  let off = 0;
  const segs = slices
    .filter((s) => s.value > 0)
    .map((s, _, all) => {
      const len = (s.value / sum) * c;
      const gap = all.length > 1 ? 2 : 0;
      const el = `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${s.color}" stroke-width="${w}" stroke-dasharray="${Math.max(0, len - gap).toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 75 75)"/>`;
      off += len;
      return el;
    })
    .join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="75" cy="75" r="${r}" fill="none" stroke="#edf1f8" stroke-width="${w}"/>${segs}
<text x="75" y="76" text-anchor="middle" font-size="22" font-weight="700" fill="#0c1323">${fmtN(total)}</text><text x="75" y="95" text-anchor="middle" font-size="10" fill="#7a86a0">${esc(unit)}</text></svg>`;
}

function lineSvg(points: { t: string; a: number; b: number }[], width: number) {
  const h = 210, padL = 40, padR = 12, padT = 14, padB = 26;
  const iw = width - padL - padR, ih = h - padT - padB;
  const max = niceMax(Math.max(1, ...points.map((p) => Math.max(p.a, p.b))));
  const x = (i: number) => padL + (points.length > 1 ? (i / (points.length - 1)) * iw : iw / 2);
  const y = (v: number) => padT + ih - (v / max) * ih;
  const path = (k: "a" | "b") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const area = points.length ? `${path("a")}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z` : "";
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(iw / 80))));
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => `<line x1="${padL}" x2="${padL + iw}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#e9eef6"${f ? ' stroke-dasharray="4 4"' : ""}/><text x="${padL - 8}" y="${y(max * f) + 4}" text-anchor="end" font-size="10" fill="#7a86a0">${fmtN(Math.round(max * f))}</text>`)
    .join("");
  const labels = points
    .map((p, i) =>
      (i % every === 0 || i === points.length - 1) && (i === points.length - 1 || points.length - 1 - i >= every / 2)
        ? `<text x="${x(i)}" y="${h - 6}" text-anchor="${i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}" font-size="10" fill="#7a86a0">${esc(dayLabel(p.t))}</text>`
        : "",
    )
    .join("");
  return `<svg width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" direction="ltr">${grid}${labels}<path d="${area}" fill="${C.blue}" opacity="0.08"/><path d="${path("a")}" fill="none" stroke="${C.blue}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="${path("b")}" fill="none" stroke="${C.green}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function vbarsSvg(rows: { label: string; value: number }[], width: number) {
  const h = 175, padB = 46, ih = h - padB - 18;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const slot = rows.length ? width / rows.length : 0;
  const bw = Math.min(18, Math.max(4, slot - 4));
  const bars = rows
    .map((r, i) => {
      const bh = Math.max(3, (r.value / max) * ih);
      const cx = slot * i + slot / 2;
      const top = 18 + ih - bh;
      return `<rect x="${cx - bw / 2}" y="${top}" width="${bw}" height="${bh}" rx="3" fill="${C.red}"/><text x="${cx}" y="${top - 4}" text-anchor="middle" font-size="9" fill="#3f4c69">${fmtN(r.value)}</text><text x="${cx}" y="${18 + ih + 6}" transform="rotate(-90 ${cx} ${18 + ih + 6})" text-anchor="end" dominant-baseline="central" font-size="9" fill="#7a86a0">${esc(r.label)}</text>`;
    })
    .join("");
  return `<svg width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" direction="ltr"><line x1="0" x2="${width}" y1="${18 + ih}" y2="${18 + ih}" stroke="#e9eef6"/>${bars}</svg>`;
}

const hbarsHtml = (rows: { label: string; value: number; max: number; color: string; text: string }[]) =>
  `<div class="hb">${rows
    .map((r) => `<div class="hbr"><span class="hbl">${esc(r.label)}</span><span class="hbt"><i style="width:${r.max && r.value > 0 ? Math.max(1.5, (r.value / r.max) * 100) : 0}%;background:${r.color}"></i></span><b>${esc(r.text)}</b></div>`)
    .join("")}</div>`;

const tableHtml = (head: string[], rows: string[][], num: number[] = []) =>
  rows.length
    ? `<table class="data"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="r"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="r"' : ""}>${c}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>`
    : `<p class="empty">لا توجد بيانات في هذه الفترة بعد.</p>`;

const legendHtml = (items: [string, string][]) => `<div class="lg">${items.map(([c, l]) => `<span><i style="background:${c}"></i>${esc(l)}</span>`).join("")}</div>`;

function planSvg(plan: ReportPlan, base: string, units: AnalyticsData["property"]["units"]) {
  const byMesh = new Map(units.filter((u) => u.mesh).map((u) => [u.mesh as string, u]));
  const paths = Object.entries(plan.units)
    .map(([mesh, pts]) => {
      const u = byMesh.get(mesh);
      const d = `M${pts.map((q) => q.join(",")).join("L")}Z`;
      return u ? `<path d="${d}" fill="${HEAT[u.level]}" fill-opacity="0.85" stroke="#fff" stroke-width="1"/>` : `<path d="${d}" fill="#000" fill-opacity="0.08"/>`;
    })
    .join("");
  return `<svg class="plan" viewBox="0 0 ${plan.width} ${plan.height}"><image href="${esc(base + plan.image)}" x="0" y="0" width="${plan.width}" height="${plan.height}" preserveAspectRatio="none"/>${paths}</svg>`;
}

const card = (title: string, sub: string, body: string, cls = "") =>
  `<section class="card ${cls}"><h2>${esc(title)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ""}${body}</section>`;
const statBox = (label: string, value: string, note: string, tone: string) =>
  `<div class="st"><span>${esc(label)}</span><b>${value}</b><small class="${tone}">${esc(note)}</small></div>`;

export function reportDocument(input: ReportInput): string {
  const { data: d } = input;
  const t = d.traffic, p = d.property;
  const all = !d.period.days;
  const x = derive(d);
  const on = want(input);
  const W = 686; // A4 portrait width inside the margins, in CSS px
  const H = 333; // half of it, minus the gap
  const parts: string[] = [];

  const trafficOn = REPORT_SECTIONS.some((s) => s.group === "traffic" && on(s.key));
  const propertyOn = REPORT_SECTIONS.some((s) => s.group === "property" && on(s.key));

  if (trafficOn) parts.push(`<h3 class="grp">إحصائيات الزيارات</h3>`);
  if (on("t-kpi"))
    parts.push(`<div class="sts three">${statBox("إجمالي الزوار", fmtN(t.sessions), deltaText(t.sessionsDelta, all), deltaTone(t.sessionsDelta, all))}${statBox("الزوار الفريدون", fmtN(t.unique), deltaText(t.uniqueDelta, all), deltaTone(t.uniqueDelta, all))}${statBox("الزوار العائدون", fmtN(t.returning), deltaText(t.returningDelta, all), deltaTone(t.returningDelta, all))}</div>`);
  if (on("t-sources")) {
    const qr = t.qr ?? [];
    const qmax = Math.max(1, ...qr.map((r) => r.n));
    const donut = t.sessions
      ? `<div class="src">${donutSvg(x.sources, t.sessions, "الزيارات")}<ul class="leg">${x.sources.map((s) => `<li><i style="background:${s.color}"></i><span>${esc(s.label)}</span><b>${s.pct}%</b><em>${fmtN(s.value)}</em></li>`).join("")}</ul></div>`
      : `<p class="empty">لا توجد زيارات في هذه الفترة بعد.</p>`;
    const qrBox = `<div class="qr"><div class="qrh"><b>الزيارات حسب رمز QR</b><span>${fmtN(qr.reduce((n, r) => n + r.n, 0))} إجمالاً</span></div>${
      qr.length
        ? hbarsHtml(qr.map((r, i) => ({ label: `QR${i + 1} · ${r.label}`, value: r.n, max: qmax, color: C.green, text: fmtN(r.n) })))
        : `<p class="empty">لا توجد رموز QR بعد.</p>`
    }</div>`;
    parts.push(card("مصادر الزيارات", `أين اكتشف الزوار هذا المجسم · ${fmtN(t.sessions)} زيارة`, `<div class="two">${donut}${qrBox}</div>`));
  }
  const devicesCard = on("t-devices")
    ? card("توزيع الأجهزة", "الأجهزة المستخدمة لدخول الجولة الافتراضية", hbarsHtml(x.devices.map((v) => ({ label: v.label, value: v.pct, max: 100, color: v.color, text: `${v.pct}%` }))) + (t.os.length ? `<p class="note">أنظمة التشغيل: ${esc(t.os.slice(0, 4).map((o) => `${o.key} ${o.pct}%`).join(" · "))}</p>` : ""))
    : "";
  const engageCard = on("t-engage")
    ? card("ملخص التفاعل", "جودة زيارات الزوار", hbarsHtml([
        { label: "زيارات متفاعلة", value: t.engagement.engaged, max: 100, color: C.blue, text: `${t.engagement.engaged}%` },
        { label: "زوار عائدون", value: t.engagement.returning, max: 100, color: C.green, text: `${t.engagement.returning}%` },
        { label: "خروج سريع", value: t.engagement.quick, max: 100, color: C.amber, text: `${t.engagement.quick}%` },
      ]) + `<p class="note">متفاعلة = بقي دقيقة أو أكثر، أو فتح فيلا. خروج سريع = غادر خلال 10 ثوانٍ دون فتح أي فيلا.</p>`)
    : "";
  if (devicesCard && engageCard) parts.push(`<div class="row">${devicesCard}${engageCard}</div>`);
  else if (devicesCard || engageCard) parts.push(devicesCard || engageCard);
  if (on("t-time"))
    parts.push(card("الزوار والزيارات عبر الزمن", x.weekly ? "النشاط الأسبوعي خلال الفترة المحددة" : "النشاط اليومي خلال الفترة المحددة", lineSvg(t.series.map((s) => ({ t: s.t, a: s.sessions, b: s.unique })), W - 30) + legendHtml([[C.blue, "الزيارات"], [C.green, "الزوار الفريدون"]])));
  if (on("t-geo"))
    parts.push(card("مواقع الزوار", `أكثر المواقع حسب عدد الزوار · ${t.locations} ${t.locations === 1 ? "موقع" : "مواقع"}`, tableHtml(["الموقع", "الزوار", "الزيارات", "متوسط الوقت"], t.geo.map((g) => [`<b>${esc(place(g.location))}</b>`, fmtN(g.visitors), fmtN(g.sessions), fmtDur(g.avg)]), [1, 2, 3])));
  if (on("t-recent"))
    parts.push(card("أحدث الزيارات", "آخر نشاط للزوار دون كشف هويتهم", tableHtml(
      ["الزائر", "المصدر", "الجهاز", "الموقع", "العقارات التي شاهدها", "المدة", "التاريخ"],
      t.recent.map((r) => [
        `<bdi>${esc(r.visitor)}</bdi>`,
        esc(SOURCE[r.source]?.label ?? cap(r.source)),
        esc(DEVICE_AR[r.device] ?? cap(r.device)),
        esc(place(r.location)),
        esc(r.properties.length ? r.properties.slice(0, 4).map((v) => `فيلا ${v}`).join("، ") + (r.properties.length > 4 ? ` +${r.properties.length - 4}` : "") : "—"),
        fmtDur(r.duration),
        esc(when(r.at)),
      ]),
    ), "tbl"));
  if (on("t-daily"))
    parts.push(card(x.weekly ? "الزيارات حسب الأسبوع" : "الزيارات حسب اليوم", "", tableHtml([x.weekly ? "أسبوع" : "التاريخ", "الزيارات", "الزوار الفريدون"], t.series.map((s) => [`<b>${s.t.slice(0, 10)}</b>`, fmtN(s.sessions), fmtN(s.unique)]), [1, 2]), "tbl"));

  if (propertyOn) parts.push(`<h3 class="grp${trafficOn ? " brk" : ""}">إحصائيات العقارات</h3>`);
  if (on("p-kpi"))
    parts.push(`<div class="sts four">${statBox("العقارات المشاهدة", `${fmtN(p.viewedUnits)} <small>/ ${fmtN(p.totalUnits)}</small>`, "وحدات فريدة تمت مشاهدتها", "muted")}${statBox("إجمالي مشاهدات العقارات", fmtN(p.views), deltaText(p.viewsDelta, all), deltaTone(p.viewsDelta, all))}${statBox("المفضلة", fmtN(p.favorites), deltaText(p.favoritesDelta, all), deltaTone(p.favoritesDelta, all))}${statBox("استفسارات العقارات", fmtN(p.inquiries), `${p.inquiryRate}% من زوار المجسم`, "muted")}</div>`);
  const viewedCard = on("p-viewed")
    ? card("العقارات الأكثر مشاهدة", "مرتبة حسب الزوار الفريدين · أفضل 5", tableHtml(["الترتيب", "العقار", "المشاهدون الفريدون", "إجمالي المشاهدات"], x.topViewed.map((u, i) => [String(i + 1).padStart(2, "0"), `<b>فيلا ${esc(u.villa)}</b>`, fmtN(u.viewers), fmtN(u.views)]), [2, 3]))
    : "";
  const inqCard = on("p-inq")
    ? card("العقارات الأكثر تواصلاً", "الوحدات التي جلبت أكثر الاستفسارات · أفضل 5", tableHtml(["الترتيب", "العقار", "الاستفسارات", "نسبة الاستفسار"], x.topInq.map((u, i) => [String(i + 1).padStart(2, "0"), `<b>فيلا ${esc(u.villa)}</b>`, fmtN(u.inquiries), `${u.rate}%`]), [2, 3]))
    : "";
  if (viewedCard && inqCard) parts.push(`<div class="row">${viewedCard}${inqCard}</div>`);
  else if (viewedCard || inqCard) parts.push(viewedCard || inqCard);
  if (on("p-fav"))
    parts.push(card("الوحدات الأكثر إعجاباً", "أفضل 20 وحدة حسب المفضلة", x.topFav.length ? vbarsSvg(x.topFav.map((u) => ({ label: u.villa, value: u.favorites })), W - 30) + `<p class="note">الأعلى: ${fmtN(x.topFav[0]?.favorites ?? 0)} إعجاب · ${x.topFav.length} وحدة معروضة</p>` : `<p class="empty">لا توجد إضافات إلى المفضلة في هذه الفترة بعد.</p>`));
  if (on("p-heat")) {
    const legend = legendHtml([[HEAT.high, "اهتمام مرتفع"], [HEAT.medium, "متوسط"], [HEAT.low, "منخفض"]]);
    const tiles = `<div class="tiles">${x.units.map((u) => `<span class="tile ${u.level}"><b>${esc(u.villa)}</b><small>${LEVEL[u.level]}</small></span>`).join("")}</div>`;
    const plan = input.plan ? planSvg(input.plan.plan, input.plan.base, x.units) : "";
    parts.push(card("خريطة الاهتمام بالعقارات", "لون كل وحدة حسب عدد مشاهداتها", (plan || "") + tiles + legend, "heat"));
  }
  if (on("p-model"))
    parts.push(card("متوسط التفاعل حسب نوع العقار", "متوسط الوقت الفعلي لكل وحدة تمت مشاهدتها", (x.models.length ? hbarsHtml(x.models.map((m, i) => ({ label: `نموذج ${m.model}`, value: m.avgTime, max: x.maxModel, color: MODEL_COLORS[i], text: fmtDur(m.avgTime) }))) : `<p class="empty">لا توجد مشاهدات للفلل في هذه الفترة بعد.</p>`) + `<p class="note">يُحتسب الوقت فقط أثناء فتح الفيلا وظهور الصفحة.</p>`));
  if (on("p-units"))
    parts.push(card("جميع الفلل", "من الأكثر إلى الأقل مشاهدة", tableHtml(
      ["الفيلا", "النموذج", "الاهتمام", "المشاهدون الفريدون", "المشاهدات", "المفضلة", "الاستفسارات", "متوسط الوقت"],
      x.byViews.map((u) => [`<b>${esc(u.villa)}</b>`, esc(u.model), `<span class="pill ${u.level}">${LEVEL[u.level]}</span>`, fmtN(u.viewers), fmtN(u.views), fmtN(u.favorites), fmtN(u.inquiries), u.views ? fmtDur(u.avgTime) : "—"]),
      [3, 4, 5, 6, 7],
    ), "tbl"));

  const date = longDate(new Date());
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(input.project)} · تقرير الإحصائيات · ${new Date().toISOString().slice(0, 10)}</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 100%; border-collapse: collapse; }
  .page > thead > tr > td { height: 12mm; padding: 0; }
  .page > tfoot > tr > td { height: 12mm; padding: 0; }
  .page > tbody > tr > td { padding: 0 12mm; }
  body { margin: 0; font: 10px/1.5 "Noto Sans Arabic", Inter, "Segoe UI", Tahoma, Arial, sans-serif; color: #0c1323; }
  header { display: flex; align-items: center; gap: 14px; padding-bottom: 12px; border-bottom: 2px solid #0c1323; }
  header img { width: 34px; height: 44px; object-fit: contain; }
  header .t { flex: 1; }
  header h1 { margin: 0; font-size: 19px; font-weight: 700; }
  header p { margin: 2px 0 0; font-size: 10.5px; color: #64708a; }
  header .meta { text-align: left; font-size: 9.5px; color: #64708a; }
  header .meta b { display: block; color: #0c1323; font-size: 10.5px; }
  .grp { margin: 16px 0 8px; font-size: 14px; font-weight: 700; padding-right: 8px; border-right: 3px solid #3978F6; }
  .grp.brk { break-before: page; margin-top: 0; }
  .sts { display: flex; gap: 8px; margin-bottom: 10px; }
  .st { flex: 1; padding: 10px 12px; border-radius: 10px; background: #f3f6fc; border: 1px solid #e3e9f5; }
  .st span { display: block; font-size: 9.5px; color: #64708a; }
  .st b { display: block; margin: 2px 0; font-size: 20px; font-weight: 700; }
  .st b small { font-size: 12px; color: #7a86a0; }
  .st small { font-size: 8.5px; color: #7a86a0; }
  .st small.up { color: #15803d; } .st small.down { color: #c62828; }
  .card { border: 1px solid #e3e9f5; border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; break-inside: avoid; background: #fff; }
  .card.tbl { break-inside: auto; }
  .card h2 { margin: 0; font-size: 12.5px; font-weight: 700; }
  .card .sub { margin: 1px 0 10px; font-size: 9.5px; color: #7a86a0; }
  .row { display: flex; gap: 10px; }
  .row > .card { flex: 1; min-width: 0; }
  .two { display: flex; gap: 14px; align-items: flex-start; }
  .src { display: flex; align-items: center; gap: 14px; flex: none; }
  .leg { list-style: none; margin: 0; padding: 0; min-width: 150px; }
  .leg li { display: flex; align-items: center; gap: 6px; padding: 3px 0; font-size: 10px; }
  .leg i, .lg i { width: 9px; height: 9px; border-radius: 50%; flex: none; display: inline-block; }
  .leg span { flex: 1; } .leg em { font-style: normal; color: #7a86a0; min-width: 34px; text-align: left; }
  .qr { flex: 1; min-width: 0; border: 1px solid #e9eef6; border-radius: 10px; padding: 8px 10px; }
  .qrh { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 10px; } .qrh span { color: #7a86a0; }
  .hb { display: flex; flex-direction: column; gap: 9px; }
  .hbr { display: flex; align-items: center; gap: 10px; font-size: 10px; }
  .hbl { width: 120px; flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hbt { flex: 1; height: 8px; border-radius: 99px; background: #eef2f8; overflow: hidden; }
  .hbt i { display: block; height: 100%; border-radius: 99px; }
  .hbr b { width: 40px; flex: none; text-align: left; direction: ltr; }
  .note { margin: 8px 0 0; font-size: 9px; color: #7a86a0; }
  .lg { display: flex; gap: 16px; justify-content: center; margin-top: 6px; font-size: 9.5px; color: #3f4c69; }
  .lg span { display: inline-flex; align-items: center; gap: 5px; }
  .data { width: 100%; border-collapse: separate; border-spacing: 0; }
  .data thead { display: table-header-group; }
  .data th { padding: 6px 8px; background: #0c1323; color: #fff; font-size: 9px; font-weight: 600; text-align: right; white-space: nowrap; }
  .data th:first-child { border-radius: 0 7px 7px 0; } .data th:last-child { border-radius: 7px 0 0 7px; }
  .data th.r, .data td.r { text-align: left; }
  .data td { padding: 5px 8px; border-bottom: 1px solid #edf1f7; white-space: nowrap; }
  .data td.r { direction: ltr; font-variant-numeric: tabular-nums; }
  .data tbody tr:nth-child(even) td { background: #f8faff; }
  .data tr { break-inside: avoid; }
  .pill { display: inline-block; padding: 1px 8px; border-radius: 99px; font-size: 8.5px; font-weight: 600; }
  .pill.high { background: #e3f7ec; color: #15803d; } .pill.medium { background: #fff3d9; color: #b45309; } .pill.low { background: #eef1f6; color: #5b6780; }
  .tiles { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
  .tile { width: 52px; padding: 4px 0; border-radius: 7px; text-align: center; color: #0c1323; }
  .tile b { display: block; font-size: 10px; } .tile small { font-size: 8px; }
  .tile.high { background: #34c58a; color: #fff; } .tile.medium { background: #f5b740; } .tile.low { background: #e6eaf1; color: #5b6780; }
  .plan { display: block; width: 100%; height: auto; max-height: 330px; border-radius: 8px; }
  .empty { margin: 8px 0; color: #7a86a0; font-size: 10.5px; }
  footer { margin-top: 8px; text-align: center; font-size: 9px; color: #9ca7bc; }
</style></head><body>
<table class="page"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td>
<header>
  <img src="${esc(input.logo)}" alt="">
  <div class="t"><h1>${esc(input.project)} · تقرير الإحصائيات</h1><p>${esc(input.periodLabel)}</p></div>
  <div class="meta"><b>${esc(date)}</b>بيانات زوار مجهولة الهوية</div>
</header>
${parts.join("\n")}
<footer>الإحصائيات · بيانات زوار مجهولة الهوية</footer>
</td></tr></tbody></table>
</body></html>`;
}

/* ================= email version ================= */
/* Email apps (Gmail, Outlook) drop SVG and most CSS layout: every chart is drawn with table cells.
   Shared looks live in one <style> block (classes), so a long villa list stays under Gmail's ~100 KB limit;
   only colours, widths and heights are written on the cells themselves. */

const EMAIL_CSS = `
body,table,td,th,p,a,span,b{font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;}
.cd{border:1px solid #e3e9f5;border-radius:12px;}
.cdi{padding:14px 16px;text-align:right;direction:rtl;}
.tt{margin:0;font-size:16px;font-weight:bold;color:#0b1424;}
.sb{margin:2px 0 10px 0;font-size:12.5px;color:#7a86a0;}
.nt{margin:8px 0 0 0;font-size:12px;color:#7a86a0;}
.em{margin:6px 0;font-size:13px;color:#7a86a0;}
.gp{margin:0;padding-right:8px;border-right:3px solid #3978F6;font-size:18px;font-weight:bold;color:#0b1424;}
.hl{padding:5px 0 5px 10px;font-size:13px;color:#1f2a3a;}
.hv{padding:5px 10px 5px 0;font-size:13px;font-weight:bold;color:#0b1424;direction:ltr;}
.bk{height:8px;border-radius:4px;font-size:0;line-height:0;}
.th{padding:7px 8px;background:#0b1424;color:#fff;font-size:12px;font-weight:600;text-align:right;}
.c{padding:6px 8px;font-size:12.5px;color:#1f2a3a;border-bottom:1px solid #edf1f7;}
.z td{background:#f8faff;}
.st{padding:12px;background:#f3f6fc;border:1px solid #e3e9f5;border-radius:10px;text-align:right;}
.sl{font-size:12px;color:#64708a;}
.sv{font-size:22px;color:#0b1424;}
.up{font-size:11px;color:#15803d;}.down{font-size:11px;color:#c62828;}.muted{font-size:11px;color:#7a86a0;}
.cl{padding:0 1px;border-bottom:1px solid #e3e9f5;}
.cx{font-size:0;line-height:0;}
.ax{padding-top:4px;font-size:9.5px;color:#7a86a0;white-space:nowrap;}
.tl{padding:6px 2px;border:3px solid #fff;border-radius:8px;font-size:12px;font-weight:bold;color:#0b1424;}
.dt{display:inline-block;width:10px;height:10px;border-radius:5px;vertical-align:middle;}
`;

/** a horizontal bar: coloured cell + empty cell */
const eBar = (pct: number, color: string) => {
  const w = Math.max(0, Math.min(100, Math.round(pct)));
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${
    w > 0 ? `<td width="${w}%" class="bk" bgcolor="${color}" style="background:${color};">&nbsp;</td>` : ""
  }${w < 100 ? `<td class="bk" bgcolor="#eef2f8" style="background:#eef2f8;">&nbsp;</td>` : ""}</tr></table>`;
};
const eHbars = (rows: { label: string; pct: number; color: string; text: string }[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows
    .map((r) => `<tr><td width="34%" class="hl">${esc(r.label)}</td><td>${eBar(r.pct, r.color)}</td><td width="56" align="left" class="hv">${esc(r.text)}</td></tr>`)
    .join("")}</table>`;
const eTable = (head: string[], rows: string[][]) =>
  rows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>${head
        .map((h) => `<th align="right" bgcolor="#0b1424" class="th">${esc(h)}</th>`)
        .join("")}</tr>${rows.map((r, i) => `<tr${i % 2 ? ' class="z"' : ""}>${r.map((c) => `<td class="c">${c}</td>`).join("")}</tr>`).join("")}</table>`
    : `<p class="em">لا توجد بيانات في هذه الفترة بعد.</p>`;
const eCard = (title: string, sub: string, body: string) =>
  `<tr><td style="padding:0 24px 14px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="cd"><tr><td class="cdi">
<p class="tt"${sub ? "" : ' style="margin-bottom:10px;"'}>${esc(title)}</p>${sub ? `<p class="sb">${esc(sub)}</p>` : ""}${body}</td></tr></table></td></tr>`;
const eStats = (items: [string, string, string, string][]) =>
  `<tr><td style="padding:0 24px 14px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="6" border="0" style="margin:0 -6px;"><tr>${items
    .map(([l, v, n, tone]) => `<td width="${Math.floor(100 / items.length)}%" valign="top" class="st"><span class="sl">${esc(l)}</span><br><b class="sv">${v}</b><br><span class="${tone}">${esc(n)}</span></td>`)
    .join("")}</tr></table></td></tr>`;
const eLegend = (items: [string, string][]) =>
  `<p class="nt" style="text-align:center;color:#3f4c69;">${items.map(([c, l]) => `<span class="dt" style="background:${c};"></span>&nbsp;${esc(l)}`).join("&nbsp;&nbsp;&nbsp;&nbsp;")}</p>`;
const eGroup = (title: string) => `<tr><td style="padding:10px 24px;text-align:right;"><p class="gp">${esc(title)}</p></td></tr>`;

/** vertical columns (time series, favorites); long series are grouped so the email stays narrow */
function eColumns(cols: { label: string; a: number; b?: number }[], colorA: string, colorB?: string) {
  const max = Math.max(1, ...cols.map((c) => Math.max(c.a, c.b ?? 0)));
  const H = 110;
  const px = (v: number) => (v > 0 ? Math.max(2, Math.round((v / max) * H)) : 0);
  const bar = (v: number, color: string) =>
    `<td valign="bottom" class="cl" title="${fmtN(v)}"><div class="cx" style="height:${H - px(v)}px;">&nbsp;</div>${px(v) ? `<div class="cx" style="height:${px(v)}px;background:${color};">&nbsp;</div>` : ""}</td>`;
  const two = colorB !== undefined;
  const every = Math.max(1, Math.ceil(cols.length / 6));
  return `<table role="presentation" dir="ltr" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;"><tr>${cols
    .map((c) => bar(c.a, colorA) + (two ? bar(c.b ?? 0, colorB as string) : ""))
    .join("")}</tr><tr>${cols
    .map((c, i) => `<td align="center" class="ax"${two ? ' colspan="2"' : ""}>${i % every === 0 ? esc(c.label) : "&nbsp;"}</td>`)
    .join("")}</tr></table>`;
}

export function reportEmail(input: ReportInput & { siteUrl: string }) {
  const { data: d } = input;
  const t = d.traffic, p = d.property;
  const all = !d.period.days;
  const x = derive(d);
  const on = want(input);
  const rows: string[] = [];
  const site = input.siteUrl.replace(/\/$/, "");

  rows.push(eGroup("إحصائيات الزيارات"));
  if (on("t-kpi"))
    rows.push(eStats([
      ["إجمالي الزوار", fmtN(t.sessions), deltaText(t.sessionsDelta, all), deltaTone(t.sessionsDelta, all)],
      ["الزوار الفريدون", fmtN(t.unique), deltaText(t.uniqueDelta, all), deltaTone(t.uniqueDelta, all)],
      ["الزوار العائدون", fmtN(t.returning), deltaText(t.returningDelta, all), deltaTone(t.returningDelta, all)],
    ]));
  if (on("t-sources")) {
    const stack = t.sessions
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:8px;"><tr>${x.sources
          .filter((s) => s.pct > 0)
          .map((s) => `<td width="${Math.max(1, Math.round(s.pct))}%" class="bk" bgcolor="${s.color}" style="height:14px;background:${s.color};border-radius:0;">&nbsp;</td>`)
          .join("")}</tr></table>`
      : "";
    const qr = t.qr ?? [];
    const qmax = Math.max(1, ...qr.map((r) => r.n));
    rows.push(eCard("مصادر الزيارات", `أين اكتشف الزوار هذا المجسم · ${fmtN(t.sessions)} زيارة`,
      stack +
        eHbars(x.sources.map((s) => ({ label: s.label, pct: s.pct, color: s.color, text: `${s.pct}%` }))) +
        (qr.length ? `<p class="tt" style="margin-top:12px;font-size:13.5px;">الزيارات حسب رمز QR · ${fmtN(qr.reduce((n, r) => n + r.n, 0))} إجمالاً</p>` + eHbars(qr.map((r, i) => ({ label: `QR${i + 1} · ${r.label}`, pct: (r.n / qmax) * 100, color: C.green, text: fmtN(r.n) }))) : "")));
  }
  if (on("t-devices"))
    rows.push(eCard("توزيع الأجهزة", "الأجهزة المستخدمة لدخول الجولة الافتراضية",
      eHbars(x.devices.map((v) => ({ label: v.label, pct: v.pct, color: v.color, text: `${v.pct}%` }))) +
        (t.os.length ? `<p class="nt">أنظمة التشغيل: ${esc(t.os.slice(0, 4).map((o) => `${o.key} ${o.pct}%`).join(" · "))}</p>` : "")));
  if (on("t-time")) {
    // at most ~31 columns: longer series are added up by groups
    const s = t.series;
    const group = Math.max(1, Math.ceil(s.length / 31));
    const cols: { label: string; a: number; b: number }[] = [];
    for (let i = 0; i < s.length; i += group) {
      const part = s.slice(i, i + group);
      cols.push({ label: dayLabel(part[0].t), a: part.reduce((n, v) => n + v.sessions, 0), b: part.reduce((n, v) => n + v.unique, 0) });
    }
    rows.push(eCard("الزوار والزيارات عبر الزمن", group > 1 || x.weekly ? "النشاط خلال الفترة المحددة (مجمّع)" : "النشاط اليومي خلال الفترة المحددة", eColumns(cols, C.blue, C.green) + eLegend([[C.blue, "الزيارات"], [C.green, "الزوار الفريدون"]])));
  }
  if (on("t-geo"))
    rows.push(eCard("مواقع الزوار", `أكثر المواقع حسب عدد الزوار · ${t.locations} ${t.locations === 1 ? "موقع" : "مواقع"}`, eTable(["الموقع", "الزوار", "الزيارات", "متوسط الوقت"], t.geo.map((g) => [`<b>${esc(place(g.location))}</b>`, fmtN(g.visitors), fmtN(g.sessions), fmtDur(g.avg)]))));
  if (on("t-engage"))
    rows.push(eCard("ملخص التفاعل", "جودة زيارات الزوار", eHbars([
      { label: "زيارات متفاعلة", pct: t.engagement.engaged, color: C.blue, text: `${t.engagement.engaged}%` },
      { label: "زوار عائدون", pct: t.engagement.returning, color: C.green, text: `${t.engagement.returning}%` },
      { label: "خروج سريع", pct: t.engagement.quick, color: C.amber, text: `${t.engagement.quick}%` },
    ])));
  if (on("t-recent"))
    rows.push(eCard("أحدث الزيارات", "آخر نشاط للزوار دون كشف هويتهم", eTable(["الزائر", "المصدر", "الجهاز", "الموقع", "العقارات", "المدة", "التاريخ"], t.recent.map((r) => [
      esc(r.visitor), esc(SOURCE[r.source]?.label ?? cap(r.source)), esc(DEVICE_AR[r.device] ?? cap(r.device)), esc(place(r.location)),
      esc(r.properties.length ? r.properties.slice(0, 3).join("، ") + (r.properties.length > 3 ? ` +${r.properties.length - 3}` : "") : "—"),
      fmtDur(r.duration), esc(when(r.at)),
    ]))));
  if (on("t-daily"))
    rows.push(eCard(x.weekly ? "الزيارات حسب الأسبوع" : "الزيارات حسب اليوم", "", eTable([x.weekly ? "أسبوع" : "التاريخ", "الزيارات", "الزوار الفريدون"], t.series.map((s) => [`<b>${s.t.slice(0, 10)}</b>`, fmtN(s.sessions), fmtN(s.unique)]))));

  rows.push(eGroup("إحصائيات العقارات"));
  if (on("p-kpi"))
    rows.push(eStats([
      ["العقارات المشاهدة", `${fmtN(p.viewedUnits)}<span class="muted" style="font-size:13px;"> / ${fmtN(p.totalUnits)}</span>`, "وحدات تمت مشاهدتها", "muted"],
      ["مشاهدات العقارات", fmtN(p.views), deltaText(p.viewsDelta, all), deltaTone(p.viewsDelta, all)],
      ["المفضلة", fmtN(p.favorites), deltaText(p.favoritesDelta, all), deltaTone(p.favoritesDelta, all)],
      ["الاستفسارات", fmtN(p.inquiries), `${p.inquiryRate}% من الزوار`, "muted"],
    ]));
  if (on("p-viewed"))
    rows.push(eCard("العقارات الأكثر مشاهدة", "مرتبة حسب الزوار الفريدين · أفضل 5", eTable(["الترتيب", "العقار", "المشاهدون الفريدون", "إجمالي المشاهدات"], x.topViewed.map((u, i) => [String(i + 1).padStart(2, "0"), `<b>فيلا ${esc(u.villa)}</b>`, fmtN(u.viewers), fmtN(u.views)]))));
  if (on("p-fav"))
    rows.push(eCard("الوحدات الأكثر إعجاباً", "أفضل 20 وحدة حسب المفضلة", x.topFav.length ? eColumns(x.topFav.map((u) => ({ label: u.villa, a: u.favorites })), C.red) : `<p class="em">لا توجد إضافات إلى المفضلة في هذه الفترة بعد.</p>`));
  if (on("p-heat")) {
    const perRow = 10;
    const lines: string[] = [];
    for (let i = 0; i < x.units.length; i += perRow) {
      const part = x.units.slice(i, i + perRow);
      lines.push(`<tr>${part.map((u) => {
        const bg = u.level === "low" ? "#e6eaf1" : HEAT[u.level];
        return `<td align="center" bgcolor="${bg}" class="tl" style="background:${bg};${u.level === "high" ? "color:#fff;" : ""}">${esc(u.villa)}</td>`;
      }).join("")}${"<td></td>".repeat(perRow - part.length)}</tr>`);
    }
    rows.push(eCard("خريطة الاهتمام بالعقارات", "لون كل وحدة حسب عدد مشاهداتها", `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;">${lines.join("")}</table>` + eLegend([[HEAT.high, "اهتمام مرتفع"], [HEAT.medium, "متوسط"], [HEAT.low, "منخفض"]])));
  }
  if (on("p-inq"))
    rows.push(eCard("العقارات الأكثر تواصلاً", "الوحدات التي جلبت أكثر الاستفسارات · أفضل 5", eTable(["الترتيب", "العقار", "الاستفسارات", "نسبة الاستفسار"], x.topInq.map((u, i) => [String(i + 1).padStart(2, "0"), `<b>فيلا ${esc(u.villa)}</b>`, fmtN(u.inquiries), `${u.rate}%`]))));
  if (on("p-model"))
    rows.push(eCard("متوسط التفاعل حسب نوع العقار", "متوسط الوقت الفعلي لكل وحدة تمت مشاهدتها", x.models.length ? eHbars(x.models.map((m, i) => ({ label: `نموذج ${m.model}`, pct: (m.avgTime / x.maxModel) * 100, color: MODEL_COLORS[i], text: fmtDur(m.avgTime) }))) : `<p class="em">لا توجد مشاهدات للفلل في هذه الفترة بعد.</p>`));
  if (on("p-units"))
    rows.push(eCard("جميع الفلل", "من الأكثر إلى الأقل مشاهدة", eTable(["الفيلا", "النموذج", "الاهتمام", "الفريدون", "المشاهدات", "المفضلة", "الاستفسارات", "متوسط الوقت"], x.byViews.map((u) => [`<b>${esc(u.villa)}</b>`, esc(u.model), LEVEL[u.level], fmtN(u.viewers), fmtN(u.views), fmtN(u.favorites), fmtN(u.inquiries), u.views ? fmtDur(u.avgTime) : "—"]))));

  const subject = `تقرير الإحصائيات · ${input.project} · ${input.periodLabel}`;
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet"><title>${esc(subject)}</title><style>${EMAIL_CSS}</style></head>
<body dir="rtl" style="margin:0;padding:0;background:#f1f4f8;">
<table dir="rtl" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f4f8;"><tr><td align="center" style="padding:24px 8px;">
<table dir="rtl" role="presentation" width="680" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:680px;background:#fff;border-radius:16px;overflow:hidden;">
<tr><td style="background:#0b1424;padding:26px 24px;"><table dir="ltr" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="34%" align="left" valign="middle"><img src="${site}/email/designscape-logo-white.png" width="150" alt="Designscape" style="display:block;width:100%;max-width:150px;height:auto;border:0;color:#fff;"></td>
<td dir="rtl" align="right" valign="middle" style="text-align:right;direction:rtl;"><p style="margin:0 0 4px 0;font-size:22px;font-weight:bold;color:#fff;">تقرير الإحصائيات</p><p style="margin:0;font-size:14px;color:#c9d3e0;">${esc(input.project)} · ${esc(input.periodLabel)}</p></td>
</tr></table></td></tr>
<tr><td style="height:16px;font-size:0;line-height:0;">&nbsp;</td></tr>
${rows.join("\n")}
<tr><td align="center" style="padding:6px 24px 26px 24px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#1a6fe0" style="border-radius:12px;background:#1a6fe0;"><a href="${site}/client" target="_blank" style="display:inline-block;padding:13px 36px;font-size:15px;font-weight:bold;color:#fff;text-decoration:none;border-radius:12px;">فتح لوحة الإحصائيات</a></td></tr></table>
<p class="nt">يصلك هذا البريد لأنك فعّلت تقرير الإحصائيات في صفحة الإشعارات. يمكنك إيقافه من هناك في أي وقت.</p></td></tr>
<tr><td align="center" style="background:#0b1424;padding:18px 24px;"><p style="margin:0;font-size:12px;letter-spacing:4px;color:#c9d3e0;">BUILD &nbsp;•&nbsp; EXPLORE &nbsp;•&nbsp; MANAGE</p></td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    `تقرير الإحصائيات · ${input.project}`,
    input.periodLabel,
    "",
    `إجمالي الزوار: ${fmtN(t.sessions)}`,
    `الزوار الفريدون: ${fmtN(t.unique)}`,
    `الزوار العائدون: ${fmtN(t.returning)}`,
    `مشاهدات العقارات: ${fmtN(p.views)}`,
    `المفضلة: ${fmtN(p.favorites)}`,
    `الاستفسارات: ${fmtN(p.inquiries)}`,
    "",
    `لوحة الإحصائيات: ${site}/client`,
  ].join("\n");
  return { subject, html, text };
}
