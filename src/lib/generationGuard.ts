import "server-only";
import { getSupabase } from "./supabase";
import { ANY_BOT_UA, BLOCKED_UA } from "./bots";

// Gate in front of every PAID generation (a cache miss, or a forced refresh)
// in /api/content and /api/content/stream. Cache hits never pass through here,
// so readers — and crawlers — still get every article that already exists.
//
// Three layers, cheapest first:
//   1. Crawler user-agents never generate.
//   2. Per-IP throttle (in-process, like /api/feedback): a speed bump for one
//      client walking the tree.
//   3. A global daily cap on new articles, counted in Postgres so it holds
//      across every serverless instance — the hard ceiling on spend when a
//      crawler rotates through hundreds of IPs with a browser user-agent.

const DAILY_LIMIT = parseInt(process.env.DAILY_GENERATION_LIMIT ?? "", 10) || 300;

const RECENT = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 8;

function throttled(ip: string): boolean {
  const now = Date.now();
  const hits = (RECENT.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  RECENT.set(ip, hits);
  if (RECENT.size > 5000) RECENT.clear(); // crude bound; correctness doesn't depend on it
  return hits.length > MAX_PER_WINDOW;
}

async function generatedToday(): Promise<number> {
  const supabase = getSupabase();
  if (!supabase) return 0;
  const midnight = new Date();
  midnight.setUTCHours(0, 0, 0, 0);
  const { count, error } = await supabase
    .from("content")
    .select("node_id", { count: "exact", head: true })
    .eq("generated", true)
    .gte("created_at", midnight.toISOString());
  if (error) throw error;
  return count ?? 0;
}

export type GuardResult = { ok: true } | { ok: false; status: number; reason: string };

export async function guardGeneration(req: Request): Promise<GuardResult> {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BLOCKED_UA.test(ua) || ANY_BOT_UA.test(ua)) {
    return { ok: false, status: 403, reason: "crawler" };
  }

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (throttled(ip)) return { ok: false, status: 429, reason: "ip-throttled" };

  try {
    if ((await generatedToday()) >= DAILY_LIMIT) {
      return { ok: false, status: 429, reason: "daily-limit" };
    }
  } catch (e) {
    // Can't count → don't block real readers on a database hiccup.
    console.error("generation guard: daily count failed:", (e as Error)?.message ?? e);
  }
  return { ok: true };
}

// `refresh: true` regenerates an existing article — paid, and previously open to
// anyone who could POST. Only honoured with the CONTENT_REFRESH_SECRET header.
export function refreshAllowed(req: Request, refresh: boolean | undefined): boolean {
  const secret = process.env.CONTENT_REFRESH_SECRET;
  return !!refresh && !!secret && req.headers.get("x-refresh-secret") === secret;
}
