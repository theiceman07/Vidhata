import { CORPUS } from "@/lib/mock/corpus.mock";

/**
 * What a document is checked against, and what it is not.
 *
 * The lists are the same for every document, so they are fixed text. What
 * actually ran on a particular document is what was recorded of it
 * (lib/layers.ts, lib/api/layers.ts), never assumed from these lists.
 */

// A statute is named the way the corpus names it, so this cannot drift from
// what a citation can verify against.
function corpusLabel(ref: string): string {
  const entry = CORPUS.find((e) => e.ref === ref);
  if (!entry) throw new Error(`Corpus entry ${ref} is missing.`);
  return entry.label;
}

export const COVERAGE = {
  /** Checks run at Layer 2. */
  statutory: [
    corpusLabel("ica-1872-s27"),
    corpusLabel("ica-1872-s74"),
    "MSMED payment terms",
  ],
  /** Not a check. The pipeline has no stamp-duty table or registration rule. */
  statutoryNote: "Stamp duty and registration are to be confirmed by a legal expert.",
  /** Checks that read one clause against another, at Layers 3 and 4. */
  crossClause: [
    "Uncapped indemnity against the liability cap",
    "Governing-law and seat mismatch",
    "Liability asymmetry",
  ],
  outOfScope: [
    "Litigation",
    "Criminal matters",
    "Wills and trusts",
    "Regulated-sector filings",
    "Cross-border or foreign-law contracts",
    "Tax opinions",
  ],
} as const;
