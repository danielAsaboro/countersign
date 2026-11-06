import { verifyAnchor } from "./capture.js";

// Checks every submission's capture stamp against this peer's own copy of the
// election log, before collation. Adds to each submission:
//
//   evidence: { anchor: "ok" | "bad" | "unknown" | "missing",
//               afterClose: true | false | null }
//
// "bad" means the stamp names a state of the election log that never existed:
// the sending app was tampered with, so collate gives that sheet no weight.
// afterClose is null until the convener has closed the polls, and for any
// sheet whose stamp is missing or cannot be checked yet.
export async function annotate(store, electionKey, submissions, polls) {
  // Each distinct stamp is checked once per call; sheets for many units are
  // often taken at the same log length
  const lengths = [];
  const verdicts = [];
  for (const s of submissions) {
    const a = s.capture?.anchor;
    if (!a) continue;
    const key = `${a.length}:${a.hash}`;
    if (lengths.includes(key)) continue;
    lengths.push(key);
    verdicts.push(verifyAnchor(store, electionKey, a));
  }
  const results = await Promise.all(verdicts);

  for (const s of submissions) {
    const a = s.capture?.anchor;
    const anchor = a
      ? results[lengths.indexOf(`${a.length}:${a.hash}`)]
      : "missing";
    // Only a verified stamp says when; a missing or unknown one says nothing
    const afterClose =
      polls?.closed && anchor === "ok" ? a.length >= polls.length : null;
    s.evidence = { anchor, afterClose };
  }
  return submissions;
}
