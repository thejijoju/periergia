import { NextResponse } from "next/server";
import type { Depth, Level } from "@/lib/types";
import { type Mode, contentMode, getMode } from "@/lib/modes";
import { normalizeLang } from "@/lib/i18n";
import { getNodeById, getCachedContent, putCachedContent } from "@/lib/store";
import { generateContent } from "@/lib/generate";
import { guardGeneration, refreshAllowed } from "@/lib/generationGuard";

export const runtime = "nodejs";
// Claude generation (esp. detailed/research depth) can run well past 60s —
// fluid compute allows up to 300s even on Hobby.
export const maxDuration = 300;

// POST { nodeId, depth, level, format } → { body, generated }
// Cache hit returns instantly; a miss generates with Claude (or a placeholder),
// stores it, and returns. Generate-once per (node, depth, level, format).
export async function POST(req: Request) {
  let payload: {
    nodeId?: string;
    depth?: Depth;
    level?: Level;
    mode?: Mode;
    lang?: string;
    refresh?: boolean;
  };
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { nodeId, depth, level } = payload;
  // Tolerate stale clients that omit or send an unknown mode — default to read.
  const mode: Mode = payload.mode && getMode(payload.mode).id === payload.mode ? payload.mode : "read";
  if (!nodeId || !depth || !level) {
    return NextResponse.json({ error: "Missing nodeId/depth/level" }, { status: 400 });
  }

  const node = await getNodeById(nodeId);
  if (!node) return NextResponse.json({ error: "Unknown node" }, { status: 404 });

  // "Listen" reads the article aloud client-side (Web Speech API), so it shares
  // the "read" cache rather than generating a separate body.
  const key = { nodeId, depth, level, format: contentMode(mode), lang: normalizeLang(payload.lang) };

  // Only trust a real (Claude-generated) cache hit. Placeholder rows (from runs
  // without a key) are treated as a miss so they regenerate once a key is set.
  // refresh: true skips the cache and re-caches — for upgrading old articles
  // after generation improvements (the fresh result overwrites the row). Needs
  // the CONTENT_REFRESH_SECRET header; otherwise it is ignored.
  if (!refreshAllowed(req, payload.refresh)) {
    const cached = await getCachedContent(key);
    if (cached && cached.generated) {
      return NextResponse.json({ body: cached.body, generated: cached.generated, reviewed: cached.reviewed });
    }
  }

  // Cache miss → a paid Claude call. Crawlers, floods and the daily cap stop here.
  const guard = await guardGeneration(req);
  if (!guard.ok) {
    console.warn(`generation refused for ${nodeId}: ${guard.reason}`);
    return NextResponse.json({ body: "", generated: false, error: guard.reason }, { status: guard.status });
  }

  try {
    const content = await generateContent(node, key);
    if (content.generated) await putCachedContent(content); // never cache placeholders
    return NextResponse.json({ body: content.body, generated: content.generated, reviewed: content.reviewed });
  } catch (e) {
    // Surface the real failure in Vercel logs instead of a silent 500 that the
    // client renders as the "set ANTHROPIC_API_KEY" placeholder.
    const err = e as { status?: number; message?: string };
    console.error(`content generation failed for ${nodeId}:`, err.status, err.message ?? e);
    return NextResponse.json(
      { body: "", generated: false, error: String(err.message ?? e).slice(0, 300) },
      { status: 200 },
    );
  }
}
