import { describe, expect, it } from "vitest";
import { ALL_TYPES, matchesQueueType, queueTypeKey, queueTypeLabel, queueTypeOptions } from "@/lib/queueTypes";

const d = (type: "nda" | "vendor" | "msa" | "employment" | "other", typeCode?: string) => ({ type, typeCode });

describe("queue type filter", () => {
  it("keys a document by its backend code when it has one, else by its modelled type", () => {
    expect(queueTypeKey(d("other", "founders_agreement"))).toBe("founders_agreement");
    expect(queueTypeKey(d("nda", "nda"))).toBe("nda");
    expect(queueTypeKey(d("vendor"))).toBe("vendor");
    expect(queueTypeKey(d("other", "  "))).toBe("other");
  });

  it("labels a type the screens do not model in plain words, and never hides it", () => {
    expect(queueTypeLabel(d("other", "sale_deed_draft"))).toBe("Sale deed draft");
    expect(queueTypeLabel(d("other", "pre-sha"))).toBe("Pre sha");
  });

  it("lists only the types present, most documents first, then by label", () => {
    const docs = [d("nda", "nda"), d("nda", "nda"), d("other", "sow"), d("other", "founders_agreement"), d("vendor", "vendor_supplier")];
    const opts = queueTypeOptions(docs);
    expect(opts.map((o) => o.count)).toEqual([2, 1, 1, 1]);
    expect(opts[0]?.key).toBe("nda");
    expect(opts.slice(1).map((o) => o.label)).toEqual([...opts.slice(1).map((o) => o.label)].sort((a, b) => a.localeCompare(b)));
    expect(new Set(opts.map((o) => o.key)).size).toBe(opts.length);
  });

  it("an empty queue has no types to filter to", () => {
    expect(queueTypeOptions([])).toEqual([]);
  });

  it("matches everything when no type is chosen, and only that type otherwise", () => {
    const nda = d("nda", "nda");
    const sow = d("other", "sow");
    expect(matchesQueueType(nda, ALL_TYPES)).toBe(true);
    expect(matchesQueueType(sow, ALL_TYPES)).toBe(true);
    expect(matchesQueueType(nda, "nda")).toBe(true);
    expect(matchesQueueType(sow, "nda")).toBe(false);
  });
});
