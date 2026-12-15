import { NextResponse } from "next/server";
import { requireClient } from "@/lib/client-auth";
import { createServiceSupabase } from "@/lib/supabase/service";
import { listComplexIdsForUser } from "@/lib/members";
import { computeAnalytics } from "@/lib/analytics";

export async function GET(req: Request) {
  const auth = await requireClient();
  if (!auth.ok) return auth.response;
  const url = new URL(req.url);
  const complexId = url.searchParams.get("complexId") ?? "";
  const days = Math.max(0, Math.min(3650, Number(url.searchParams.get("days") ?? 30) || 0)); // 0 = all time
  const service = createServiceSupabase() ?? auth.supabase;
  const projects = await listComplexIdsForUser(service, auth.user.id);
  if (!projects.includes(complexId)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json(await computeAnalytics(service, complexId, { days }));
}
