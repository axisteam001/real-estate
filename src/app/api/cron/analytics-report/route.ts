import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/service";
import { isDue, readSettings, sendReports, writeSettings } from "@/lib/report-mail";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Daily job (vercel.json → crons): sends the statistics emails that are due.
 * Vercel calls it with "Authorization: Bearer <CRON_SECRET>"; any other caller is refused.
 */
export async function GET(req: Request) {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const site = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, "");

  const done: { user: string; sent: number; errors: string[] }[] = [];
  for (let page = 1; page < 100; page++) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return NextResponse.json({ error: error.message, done }, { status: 500 });
    for (const user of data.users) {
      const s = readSettings(user.user_metadata);
      if (!s.enabled || !user.email || !isDue(s)) continue;
      const { data: profile } = await service.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (profile?.role !== "client") continue;
      const res = await sendReports(service, user.id, user.email, s, site);
      done.push({ user: user.id, ...res });
      // marked as sent when at least one email left (or there was nothing to send); if every email failed, tried again tomorrow
      if (res.sent || !res.errors.length) {
        await writeSettings(service, user.id, {
          ...s,
          lastSentAt: new Date().toISOString(),
          sentRange: s.period === "custom" ? `${s.from}_${s.to}` : s.sentRange,
        });
      }
    }
    if (data.users.length < 1000) break;
  }
  return NextResponse.json({ ok: true, done });
}
