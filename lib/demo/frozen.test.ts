import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NOT_RECORDED } from "./copy";
import { parseFrozen } from "./frozen";
import { listFrozen, readFrozen } from "./frozenFiles";

const sample = readFileSync(path.resolve(__dirname, "../../demo-outputs/sample_synthetic.json"), "utf8");

describe("saved demo outputs", () => {
  it("reads the committed sample, marked synthetic, with a not-assessed list", () => {
    const out = parseFrozen(sample)!;
    expect(out.synthetic).toBe(true);
    expect(out.findings!.length).toBeGreaterThan(0);
    expect(out.notAssessed!.length).toBeGreaterThan(0);
  });
  it("keeps a missing list apart from an empty one", () => {
    expect(parseFrozen("{}")).toMatchObject({ findings: null, notAssessed: null, blocked: null, mode: NOT_RECORDED });
    expect(parseFrozen('{"findings":[],"not_assessed":[]}')).toMatchObject({ findings: [], notAssessed: [] });
  });
  it.each(["", "not json", "[]", '{"findings":"none"}'])("refuses %j rather than showing part of it", (text) => {
    expect(parseFrozen(text)).toBeNull();
  });
  it("lists the saved files and refuses a name that leaves the folder", () => {
    expect(listFrozen().map((f) => f.slot)).toContain("sample_synthetic");
    expect(readFrozen("../package")).toBeNull();
  });
});
