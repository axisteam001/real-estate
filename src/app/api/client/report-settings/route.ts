import { NextResponse } from "next/server";
import { requireClient } from "@/lib/client-auth";
import { createServiceSupabase } from "@/lib/supabase/service";
import { cleanChoice, nextSend, readSettings, writeSettings, type ReportSettings } from "@/lib/report-mail";

/** what the Notifications page shows: the choice, where the email goes, and when the next one leaves */
const view = (s: ReportSettings, email: string | null) => ({
  enabled: s.enabled,
  period: s.period,
  from: s.from ?? null,
  to: s.to ?? null,
  email,
  next: (() => {
    const at = nextSend(s);
    return at === null ? null : new Date(at).toISOString();
  })(),
});

async function load(userId: string) {
  const service = createServiceSupabase();
  if (!service) return null;
  const { data } = await service.auth.admin.getUserById(userId);
  return { service, user: data.user };
}

export async function GET() {
  const auth = await requireClient();
  if (!auth.ok) return auth.response;
  const got = await load(auth.user.id);
  if (!got?.user) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  return NextResponse.json(view(readSettings(got.user.user_metadata), got.user.email ?? null));
}

export async function PUT(req: Request) {
  const auth = await requireClient();
  if (!auth.ok) return auth.response;
  const choice = cleanChoice(await req.json().catch(() => null));
  if ("error" in choice) return NextResponse.json({ error: choice.error }, { status: 400 });
  const got = await load(auth.user.id);
  if (!got?.user) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const before = readSettings(got.user.user_metadata);
  const changed = before.enabled !== choice.enabled || before.period !== choice.period || before.from !== choice.from || before.to !== choice.to;
  // a new choice starts counting from now; the same choice saved again keeps its dates
  const next: ReportSettings = changed
    ? { enabled: choice.enabled, period: choice.period, from: choice.from, to: choice.to, since: new Date().toISOString(), sentRange: before.sentRange }
    : before;
  const { error } = await writeSettings(got.service, auth.user.id, next);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(view(next, got.user.email ?? null));
}
