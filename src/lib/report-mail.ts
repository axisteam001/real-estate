/**
 * Statistics report by email (Notifications page → "تقرير الإحصائيات عبر البريد").
 * The choice is kept in the client's Supabase Auth user_metadata (no table needed):
 *   7 / 30 / 90 → every 7, 30 or 90 days, the report of the last 7, 30 or 90 days;
 *   custom      → once, the day after the chosen end date, the report of that date range.
 * A daily job (/api/cron/analytics-report) sends the reports that are due.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeAnalytics, type AnalyticsRange } from "@/lib/analytics";
import { reportEmail } from "@/lib/analytics-report";
import { listComplexIdsForUser } from "@/lib/members";
import { sendMail } from "@/lib/mail";

export type ReportPeriod = "7" | "30" | "90" | "custom";
export type ReportSettings = {
  enabled: boolean;
  period: ReportPeriod;
  /** custom range, YYYY-MM-DD, both days included */
  from?: string;
  to?: string;
  /** when the current choice was saved: the first periodic report goes one period later */
  since?: string;
  lastSentAt?: string;
  /** the custom range already sent ("from_to") */
  sentRange?: string;
};

export const META_KEY = "analytics_report";
const DAY = 864e5;
export const DEFAULT_SETTINGS: ReportSettings = { enabled: false, period: "7" };

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function readSettings(meta: Record<string, unknown> | null | undefined): ReportSettings {
  const raw = (meta?.[META_KEY] ?? null) as Partial<ReportSettings> | null;
  if (!raw || typeof raw !== "object") return { ...DEFAULT_SETTINGS };
  const period: ReportPeriod = raw.period === "30" || raw.period === "90" || raw.period === "custom" ? raw.period : "7";
  return {
    enabled: raw.enabled === true,
    period,
    from: isDay(raw.from) ? raw.from : undefined,
    to: isDay(raw.to) ? raw.to : undefined,
    since: typeof raw.since === "string" ? raw.since : undefined,
    lastSentAt: typeof raw.lastSentAt === "string" ? raw.lastSentAt : undefined,
    sentRange: typeof raw.sentRange === "string" ? raw.sentRange : undefined,
  };
}

/** checks what the page sent; returns an error message or the cleaned choice */
export function cleanChoice(body: unknown): { error: string } | { enabled: boolean; period: ReportPeriod; from?: string; to?: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const period = String(b.period ?? "7") as ReportPeriod;
  if (!["7", "30", "90", "custom"].includes(period)) return { error: "Invalid period" };
  const enabled = b.enabled === true;
  if (period !== "custom") return { enabled, period };
  if (!isDay(b.from) || !isDay(b.to)) return { error: "اختر تاريخ البداية وتاريخ النهاية" };
  if (b.from > b.to) return { error: "تاريخ البداية بعد تاريخ النهاية" };
  return { enabled, period, from: b.from, to: b.to };
}

/** start of the range and its end (excluded) for a custom choice; days are counted in UTC */
const customRange = (s: ReportSettings) => ({ from: Date.parse(`${s.from}T00:00:00Z`), to: Date.parse(`${s.to}T00:00:00Z`) + DAY });

/** when the next email goes out (null = nothing planned) */
export function nextSend(s: ReportSettings, now = Date.now()): number | null {
  if (!s.enabled) return null;
  if (s.period === "custom") {
    if (!s.from || !s.to || s.sentRange === `${s.from}_${s.to}`) return null;
    return Math.max(now, customRange(s).to);
  }
  const anchor = Date.parse(s.lastSentAt ?? s.since ?? "") || now;
  return anchor + Number(s.period) * DAY;
}

/** due now (the daily job may run a little early or late: two hours of slack) */
export function isDue(s: ReportSettings, now = Date.now()) {
  const at = nextSend(s, now);
  return at !== null && at - 2 * 3600e3 <= now;
}

const fmtDay = (ms: number) => new Date(ms).toLocaleDateString("ar-u-nu-latn", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** the period of the report about to be sent, and its label */
export function reportRange(s: ReportSettings): { range: AnalyticsRange; label: string } {
  if (s.period === "custom" && s.from && s.to) {
    const r = customRange(s);
    return { range: { days: 0, from: r.from, to: r.to }, label: `${fmtDay(r.from)} – ${fmtDay(r.to - DAY)}` };
  }
  const days = Number(s.period);
  return { range: { days }, label: `آخر ${days} ${days === 7 ? "أيام" : "يوماً"}` };
}

/** one email per project of the client, with the whole report */
export async function sendReports(service: SupabaseClient, userId: string, email: string, s: ReportSettings, siteUrl: string) {
  const ids = await listComplexIdsForUser(service, userId);
  if (!ids.length) return { sent: 0, errors: [] as string[] };
  const { data: rows } = await service.from("complexes").select("id, name").in("id", ids);
  const { range, label } = reportRange(s);
  let sent = 0;
  const errors: string[] = [];
  for (const cx of rows ?? []) {
    const data = await computeAnalytics(service, cx.id as string, range);
    const mail = reportEmail({ project: String(cx.name ?? ""), data, periodLabel: label, logo: `${siteUrl}/branding/designscape-vertical.png`, siteUrl });
    const res = await sendMail({ to: email, ...mail });
    if (res.ok) sent += 1;
    else errors.push(`${cx.name}: ${res.error}`);
  }
  return { sent, errors };
}

/** saves the choice back into the user's metadata, keeping their other metadata */
export async function writeSettings(service: SupabaseClient, userId: string, next: ReportSettings) {
  const { data } = await service.auth.admin.getUserById(userId);
  const meta = { ...(data.user?.user_metadata ?? {}), [META_KEY]: next };
  return service.auth.admin.updateUserById(userId, { user_metadata: meta });
}
