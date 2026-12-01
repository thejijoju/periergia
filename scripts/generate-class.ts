/**
 * Deliberately generate (and cache) one class on the live site. This is the
 * ONLY way new content gets written — readers and crawlers can't trigger it
 * (see src/lib/generationGuard.ts).
 *
 *   GENERATION_SECRET=… npm run gen:class -- <nodeId> [depth] [level] [--lang=xx] [--mode=read] [--refresh] [--quiz]
 *
 *   npm run gen:class -- economics/money-and-policy/money-and-banking medium easy
 *
 * depth: skim | definition | medium | detailed | research   (default medium)
 * level: easy | advanced | expert                           (default easy)
 * --refresh  rewrite a class that already exists
 * --quiz     also generate its quiz for that level
 * Targets NEXT_PUBLIC_SITE_URL (default https://periergia.com).
 */
import { SITE_URL } from "../src/lib/site";

const secret = process.env.GENERATION_SECRET;
if (!secret) {
  console.error("Set GENERATION_SECRET (the same value as in Vercel).");
  process.exit(1);
}

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}`));
const value = (name: string) => flag(name)?.split("=")[1];
const [nodeId, depth = "medium", level = "easy"] = args.filter((a) => !a.startsWith("--"));
if (!nodeId) {
  console.error("Usage: npm run gen:class -- <nodeId> [depth] [level] [--lang=xx] [--mode=read] [--refresh] [--quiz]");
  process.exit(1);
}

async function post(path: string, body: object) {
  const res = await fetch(`${SITE_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-generation-secret": secret! },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

async function main() {
  console.log(`Generating ${nodeId} (${depth}, ${level}) on ${SITE_URL} …`);
  const c = await post("/api/content", {
    nodeId,
    depth,
    level,
    mode: value("mode") ?? "read",
    lang: value("lang"),
    refresh: !!flag("refresh"),
  });
  if (!c.data?.generated) {
    console.error("Failed:", c.status, c.data?.error ?? c.data);
    process.exit(1);
  }
  console.log(`Class written: ${c.data.body.length} characters.`);

  if (flag("quiz")) {
    const q = await post("/api/quiz", { action: "quiz", nodeId, level });
    console.log(q.data?.generated ? `Quiz written: ${q.data.questions.length} questions.` : `Quiz failed: ${q.status}`);
  }
}

main();
