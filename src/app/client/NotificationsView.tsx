"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ComplexRow, LeadRow, ProjectStats } from "@/lib/types";
import { IcBell, IcChevronDown, IcEye, IcUsersRound } from "./DashIcons";

/** Older notifications kept in the list (already read). */
const EARLIER_MAX = 30;

export type NotificationTarget =
  | { kind: "lead"; complexId: string; leadId: string }
  | { kind: "visitors"; complexId: string };

type Item = {
  key: string;
  kind: "lead" | "visitors";
  title: React.ReactNode;
  sub: string;
  at: string | null;
  unread: boolean;
  target: NotificationTarget;
};

const fmt = (n: number) => n.toLocaleString("en-US");

function ago(iso: string | null) {
  if (!iso) return "منذ زيارتك الأخيرة";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "الآن";
  if (s < 3600) return `منذ ${Math.floor(s / 60)} دقيقة`;
  if (s < 86400) return `منذ ${Math.floor(s / 3600)} ساعة`;
  if (s < 86400 * 7) return `منذ ${Math.floor(s / 86400)} يوم`;
  return new Date(iso).toLocaleDateString("ar-u-nu-latn", { month: "short", day: "numeric", year: "numeric" });
}

function leadName(l: LeadRow) {
  const nom = (l.nom || "").replace(/^(السيد|السيدة|لا)\s+/, "").trim();
  return [l.prenom?.trim(), nom].filter(Boolean).join(" ") || l.email || "شخص ما";
}

export default function NotificationsView({
  complexes,
  leads,
  stats,
  onOpen,
  onReadAll,
}: {
  complexes: ComplexRow[];
  leads: LeadRow[];
  stats: Record<string, ProjectStats>;
  onOpen: (t: NotificationTarget) => void;
  onReadAll: () => void;
}) {
  const { fresh, earlier } = useMemo(() => {
    const names = new Map(complexes.map((c) => [c.id, c.name]));
    const items: Item[] = [];
    for (const c of complexes) {
      const s = stats[c.id];
      if (s?.newVisitors) {
        items.push({
          key: `v:${c.id}`,
          kind: "visitors",
          title: (
            <>
              <b>{fmt(s.newVisitors)} {s.newVisitors > 1 ? "زوار جدد" : "زائر جديد"}</b> فتحوا جولة <b>{c.name}</b>
            </>
          ),
          sub: `${c.name} · الإحصائيات`,
          at: null,
          unread: true,
          target: { kind: "visitors", complexId: c.id },
        });
      }
    }
    for (const l of leads) {
      const cid = l.complex_id || "";
      if (!names.has(cid)) continue;
      const seen = stats[cid]?.lastSeenAt;
      const unread = !seen || l.created_at > seen;
      const favs = (l.favorite_units ?? []).filter(Boolean);
      const villa = l.unit_display_id?.trim();
      items.push({
        key: `l:${l.id}`,
        kind: "lead",
        title: (
          <>
            <b>{leadName(l)}</b>
            {villa
              ? <> مهتم بـ<b>الفيلا {villa}</b></>
              : favs.length
                ? <> شارك {favs.length} {favs.length > 1 ? "فلل مفضلة" : "فيلا مفضلة"}</>
                : <> أرسل طلب تواصل</>}
          </>
        ),
        sub: `${names.get(cid)} · العملاء`,
        at: l.created_at,
        unread,
        target: { kind: "lead", complexId: cid, leadId: l.id },
      });
    }
    // visitors first (no exact time), then newest leads
    const fresh = items.filter((i) => i.unread);
    const earlier = items.filter((i) => !i.unread).slice(0, EARLIER_MAX);
    return { fresh, earlier };
  }, [complexes, leads, stats]);

  const row = (it: Item) => (
    <li key={it.key}>
      <button type="button" className={`axnt-row${it.unread ? " unread" : ""}`} onClick={() => onOpen(it.target)}>
        <span className={`axnt-ico ${it.kind}`}>
          {it.kind === "lead" ? <IcUsersRound size={20} stroke={1.8} /> : <IcEye size={20} stroke={1.8} />}
        </span>
        <span className="axnt-text">
          <span className="axnt-title">{it.title}</span>
          <span className="axnt-sub">
            {it.sub} · {ago(it.at)}
          </span>
        </span>
        {it.unread ? <span className="axnt-dot" aria-label="غير مقروء" /> : null}
        <span className="axnt-go" aria-hidden>
          <IcChevronDown size={16} stroke={2} />
        </span>
      </button>
    </li>
  );

  return (
    <section className="axd-page axnt">
      <header className="axd-head">
        <span className="axd-accent" aria-hidden="true" />
        <div className="axnt-headtext">
          <h1>الإشعارات</h1>
          <p>الزوار الجدد والمشترون المهتمون في جميع مشاريعك</p>
        </div>
        {fresh.length ? (
          <button type="button" className="axnt-readall" onClick={onReadAll}>
            تحديد الكل كمقروء
          </button>
        ) : null}
      </header>

      <ReportMailCard />

      {!fresh.length && !earlier.length ? (
        <div className="axnt-empty">
          <span className="axnt-ico"><IcBell size={22} stroke={1.8} /></span>
          <b>لا توجد إشعارات بعد</b>
          <span>ستظهر هنا الزيارات الجديدة والمشترون المهتمون.</span>
        </div>
      ) : (
        <>
          {fresh.length ? (
            <>
              <h2 className="axnt-group">جديد <span>{fresh.length}</span></h2>
              <ul className="axnt-list">{fresh.map(row)}</ul>
            </>
          ) : null}
          {earlier.length ? (
            <>
              <h2 className="axnt-group">سابقاً</h2>
              <ul className="axnt-list">{earlier.map(row)}</ul>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}

type ReportPeriod = "7" | "30" | "90" | "custom";
type ReportChoice = { enabled: boolean; period: ReportPeriod; from: string | null; to: string | null; email: string | null; next: string | null };

const REPORT_PERIODS: [ReportPeriod, string][] = [["7", "آخر 7 أيام"], ["30", "شهر"], ["90", "3 أشهر"], ["custom", "تاريخ محدد"]];

/** Statistics report by email: off by default; every 7 days unless the user picks a month, 3 months or exact dates. */
function ReportMailCard() {
  const [c, setC] = useState<ReportChoice | null>(null);
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const [err, setErr] = useState("");
  // the custom dates being typed, saved once both are filled
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/client/report-settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: ReportChoice | null) => {
        if (!alive || !j) return;
        setC(j);
        setFrom(j.from ?? "");
        setTo(j.to ?? "");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const save = async (next: { enabled: boolean; period: ReportPeriod; from?: string; to?: string }) => {
    setErr("");
    if (next.period === "custom" && (!next.from || !next.to)) {
      if (next.enabled) {
        // wait for both dates before saving
        setC((v) => (v ? { ...v, ...next, from: next.from ?? null, to: next.to ?? null, next: null } : v));
        return;
      }
      next = { enabled: false, period: "7" };
    }
    setState("saving");
    const r = await fetch("/api/client/report-settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErr(j.error || "تعذر الحفظ");
      setState("");
      return;
    }
    setC(j as ReportChoice);
    setState("saved");
    setTimeout(() => setState((v) => (v === "saved" ? "" : v)), 1800);
  };

  if (!c) return null;
  const choice = (patch: Partial<{ enabled: boolean; period: ReportPeriod; from: string; to: string }>) => {
    const next = { enabled: c.enabled, period: c.period, from: from || undefined, to: to || undefined, ...patch };
    void save(next);
  };
  const nextLabel = c.next ? new Date(c.next).toLocaleDateString("ar-u-nu-latn", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : null;

  return (
    <section className={`axnt-report${c.enabled ? " on" : ""}`}>
      <div className="axnt-report-top">
        <div>
          <h2>تقرير الإحصائيات عبر البريد</h2>
          <p>
            استلم تقرير الإحصائيات الكامل (الرسوم البيانية والجداول) لكل مشروع
            {c.email ? <> على <bdi dir="ltr">{c.email}</bdi></> : null}.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={c.enabled}
          aria-label="تفعيل تقرير الإحصائيات عبر البريد"
          className={`axnt-switch${c.enabled ? " on" : ""}`}
          onClick={() => choice({ enabled: !c.enabled })}
        >
          <i />
        </button>
      </div>
      {c.enabled ? (
        <div className="axnt-report-body">
          <div className="axnt-report-row">
            <span>الفترة</span>
            <div className="axn-seg" role="radiogroup" aria-label="فترة التقرير">
              {REPORT_PERIODS.map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={c.period === k} className={c.period === k ? "on" : ""} onClick={() => choice({ period: k })}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {c.period === "custom" ? (
            <div className="axnt-report-row">
              <RangePicker
                from={from}
                to={to}
                onChange={(f, t) => {
                  setFrom(f);
                  setTo(t);
                  choice({ from: f, to: t });
                }}
              />
            </div>
          ) : null}
          <p className="axnt-report-note">
            {c.period === "custom"
              ? from && to
                ? "يُرسل التقرير مرة واحدة بعد انتهاء الفترة المحددة."
                : "اختر تاريخ البداية وتاريخ النهاية."
              : `يُرسل كل ${c.period === "7" ? "7 أيام" : c.period === "30" ? "شهر" : "3 أشهر"} مع إحصائيات تلك الفترة.`}
            {nextLabel ? <> الإرسال القادم: <b>{nextLabel}</b>.</> : null}
            {state === "saving" ? <span className="axnt-report-state"> جارٍ الحفظ…</span> : state === "saved" ? <span className="axnt-report-state ok"> تم الحفظ</span> : null}
          </p>
          {err ? <p className="axd-err" role="alert">{err}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

/* ---------- date range calendar ---------- */

const pad = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD from a local date (no time-zone shift) */
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const show = (v: string) => (v ? v.split("-").reverse().join(" / ") : "");
const WEEK = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

/** One month: weeks start on Sunday; the grid is right to left like an Arabic calendar. */
function Month({ year, month, from, to, hover, onPick, onHover }: { year: number; month: number; from: string; to: string; hover: string; onPick: (d: string) => void; onHover: (d: string) => void }) {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const today = iso(new Date());
  // while choosing the end day, the range follows the mouse
  const end = to || (from && hover > from ? hover : "");
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(year, month, i + 1)))];
  return (
    <div className="axcal-month">
      <b className="axcal-title">{first.toLocaleDateString("ar-u-nu-latn", { month: "long", year: "numeric" })}</b>
      <div className="axcal-grid">
        {WEEK.map((w) => <span key={w} className="axcal-wd">{w}</span>)}
        {cells.map((d, i) =>
          d ? (
            <button
              key={d}
              type="button"
              className={[
                "axcal-day",
                d === from || d === end ? "edge" : "",
                from && end && d > from && d < end ? "in" : "",
                d === from && end ? "start" : "",
                d === end && from ? "end" : "",
                d === today ? "today" : "",
              ].filter(Boolean).join(" ")}
              onClick={() => onPick(d)}
              onMouseEnter={() => onHover(d)}
              aria-label={show(d)}
            >
              {Number(d.slice(8))}
            </button>
          ) : (
            <span key={`e${i}`} />
          ),
        )}
      </div>
    </div>
  );
}

/** "From – to" field: one click opens two months; click the first day, then the last day. */
function RangePicker({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const [open, setOpen] = useState(false);
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const [hover, setHover] = useState("");
  const base = from ? new Date(`${from}T00:00:00`) : new Date();
  const [view, setView] = useState(() => new Date(base.getFullYear(), base.getMonth() - (from ? 0 : 1), 1));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const openIt = () => {
    setA(from);
    setB(to);
    setHover("");
    if (from) setView(new Date(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, 1));
    setOpen(true);
  };
  const pick = (d: string) => {
    // first click (or a new choice after a full range): start day; second click: end day
    if (!a || b) {
      setA(d);
      setB("");
      return;
    }
    const [f, t] = d < a ? [d, a] : [a, d];
    setA(f);
    setB(t);
    onChange(f, t);
    setTimeout(() => setOpen(false), 250);
  };
  const next = new Date(view.getFullYear(), view.getMonth() + 1, 1);
  const shift = (n: number) => setView(new Date(view.getFullYear(), view.getMonth() + n, 1));

  return (
    <div className="axcal" ref={box}>
      <button type="button" className={`axcal-field${open ? " open" : ""}`} onClick={() => (open ? setOpen(false) : openIt())} aria-expanded={open}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
        <span className="axcal-part"><small>من</small><bdi dir="ltr">{show(from) || "—"}</bdi></span>
        <span className="axcal-arrow" aria-hidden="true">←</span>
        <span className="axcal-part"><small>إلى</small><bdi dir="ltr">{show(to) || "—"}</bdi></span>
      </button>
      {open ? (
        <div className="axcal-pop" role="dialog" aria-label="اختيار الفترة" onMouseLeave={() => setHover("")}>
          <div className="axcal-head">
            <button type="button" className="axcal-nav" onClick={() => shift(-1)} aria-label="الشهر السابق">›</button>
            <span className="axcal-hint">{!a || b ? "اختر يوم البداية" : "اختر يوم النهاية"}</span>
            <button type="button" className="axcal-nav" onClick={() => shift(1)} aria-label="الشهر التالي">‹</button>
          </div>
          <div className="axcal-months">
            <Month year={view.getFullYear()} month={view.getMonth()} from={a} to={b} hover={hover} onPick={pick} onHover={setHover} />
            <Month year={next.getFullYear()} month={next.getMonth()} from={a} to={b} hover={hover} onPick={pick} onHover={setHover} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
