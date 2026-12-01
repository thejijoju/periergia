import "server-only";

// Generation is LOCKED. Readers and crawlers only ever get what is already in
// the cache; no page view, quiz, or API call can make the site write (and pay
// for) a new class. New classes, quizzes and regenerations happen only when the
// owner deliberately asks for one, by sending the GENERATION_SECRET in the
// `x-generation-secret` header (see scripts/generate-class.ts).
//
// Without GENERATION_SECRET set, nothing can generate at all.
export function generationAuthorized(req: Request): boolean {
  const secret = process.env.GENERATION_SECRET;
  return !!secret && req.headers.get("x-generation-secret") === secret;
}
