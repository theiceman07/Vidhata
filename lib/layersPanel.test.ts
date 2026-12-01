import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LAYER_NAMES } from "@/lib/layerNames";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LayersPanel } from "@/components/domain/layers-panel";
import { ReviewLayers } from "@/components/domain/review-layers";
import { LAYER_FAILED_MESSAGE, isCompleteLayerList, layerNote, summariseLayers, type LayerRun } from "@/lib/layers";
import {
  LAYER_CASES,
  LAYERS_ALL_RAN,
  LAYERS_FAILED_THEN_NOT_RUN,
  LAYERS_ONE_SKIPPED,
  LAYERS_ZERO_CLAUSES,
  MOCK_LAYER_RUNS,
} from "@/lib/mock/layers.mock";
import { getLayerRuns } from "@/lib/api/layers";

// The tests compile JSX the classic way, which looks for React in scope (see clientScreens.test.ts).
(globalThis as { React?: typeof React }).React = React;

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", ...p), "utf8");

describe("the layer mocks", () => {
  it("each name all seven layers, 0 to 6, with the backend's names, in order", () => {
    for (const c of LAYER_CASES) {
      expect(isCompleteLayerList(c.layers), c.id).toBe(true);
      expect(c.layers.map((l) => l.name)).toEqual(LAYER_NAMES.map((l) => l.name));
    }
  });

  it("use only the four statuses, and give a reason to every skipped or failed layer", () => {
    for (const c of LAYER_CASES) {
      for (const l of c.layers) {
        expect(["ran", "skipped", "failed", "not_run"]).toContain(l.status);
        if (l.status === "skipped" || l.status === "failed") expect(l.reason, `${c.id} layer ${l.layer}`).toBeTruthy();
        if (l.status === "not_run") expect(l.findings).toBeUndefined();
      }
    }
  });
});

describe("the summary sentence", () => {
  it("says all 7 ran only when all seven are recorded as run and the draft has clauses", () => {
    const s = summariseLayers(LAYERS_ALL_RAN, 12);
    expect(s.allRan).toBe(true);
    expect(s.text).toBe("All 7 layers ran on the 12 clauses.");
  });

  it("counts a skipped layer instead of saying all ran", () => {
    const s = summariseLayers(LAYERS_ONE_SKIPPED, 12);
    expect(s.allRan).toBe(false);
    expect(s.text).toBe("6 of 7 layers ran, 1 skipped.");
  });

  it("counts a failed layer and the layers after it that did not run", () => {
    const s = summariseLayers(LAYERS_FAILED_THEN_NOT_RUN, 12);
    expect(s).toMatchObject({ allRan: false, ran: 3, failed: 1, notRun: 3 });
    expect(s.text).toBe("3 of 7 layers ran, 1 failed, 3 not run.");
  });

  it("does not say all ran for a draft with no clauses, even if every layer is marked ran", () => {
    expect(summariseLayers(LAYERS_ZERO_CLAUSES, 0).text).not.toMatch(/all/i);
    const everyRan: LayerRun[] = LAYERS_ALL_RAN.map((l) => ({ ...l }));
    const s = summariseLayers(everyRan, 0);
    expect(s.allRan).toBe(false);
    expect(s.text).toBe("This draft has no clauses, so there was nothing for the layers to check.");
  });

  it("does not say all ran for a list that is missing a layer", () => {
    const short = LAYERS_ALL_RAN.slice(0, 6);
    expect(summariseLayers(short, 12).allRan).toBe(false);
    expect(summariseLayers(short, 12).text).toBe("6 of 6 layers ran.");
  });
});

describe("what a document is told", () => {
  it("is a recorded list for a document the mock has one for, and null for any other", async () => {
    expect(await getLayerRuns("doc-nda-first-pass")).toEqual(MOCK_LAYER_RUNS["doc-nda-first-pass"]);
    expect(await getLayerRuns("a-document-nothing-recorded-for")).toBeNull();
  });

  it("is never worked out from the document's status", () => {
    const coverage = read("lib", "coverage.ts");
    expect(coverage).not.toMatch(/layersRun|ALL_LAYERS/);
    const panel = read("components", "domain", "coverage-panel.tsx");
    expect(panel).not.toMatch(/All \$\{ran\.length\} layers/);
    expect(panel).toContain("summariseLayers");
  });

  it("hands a client's screen no per-layer counts", async () => {
    for (const [id, runs] of Object.entries(MOCK_LAYER_RUNS)) {
      if (id === "doc-nda-first-pass") continue; // the advocate's review document: counts kept for the advocate screens
      for (const l of runs) expect(l.findings, `${id} layer ${l.layer}`).toBeUndefined();
    }
    const panel = read("components", "domain", "coverage-panel.tsx");
    expect(panel).not.toContain("showFindings");
  });
});

describe("a failed layer", () => {
  const RAW = "ConsistencyError: KeyError at layers/consistency.py:88 Traceback (most recent call last)";
  const hostile: LayerRun[] = LAYERS_FAILED_THEN_NOT_RUN.map((l) => (l.status === "failed" ? { ...l, reason: RAW } : l));
  const panel = (layers: LayerRun[], showFindings = false) =>
    renderToStaticMarkup(createElement(LayersPanel, { layers, clauseCount: 12, showFindings }));
  const text = (html: string) => html.replace(/<[^>]*>/g, " ");

  it("says one plain line, for the client's screen and the advocate's", () => {
    for (const html of [panel(LAYERS_FAILED_THEN_NOT_RUN), panel(LAYERS_FAILED_THEN_NOT_RUN, true)]) {
      expect(html).toContain(LAYER_FAILED_MESSAGE);
      expect(html).toContain("This layer did not finish. Re-run the review.");
    }
    expect(LAYER_FAILED_MESSAGE).toBe("This layer did not finish. Re-run the review.");
  });

  it("never draws what it was recorded with: no exception name, no stack, no file", () => {
    for (const html of [panel(hostile), panel(hostile, true), renderToStaticMarkup(createElement(ReviewLayers, { layers: hostile, clauseCount: 12, draft: 1 }))]) {
      for (const raw of ["ConsistencyError", "KeyError", "Traceback", "consistency.py", "layers/", ":88"]) expect(html, raw).not.toContain(raw);
      expect(html).toContain(LAYER_FAILED_MESSAGE);
    }
  });

  it("is the only note a failed layer gets, and a skipped layer keeps its recorded reason", () => {
    expect(layerNote({ status: "failed", reason: RAW })).toBe(LAYER_FAILED_MESSAGE);
    expect(layerNote({ status: "failed" })).toBe(LAYER_FAILED_MESSAGE);
    expect(layerNote({ status: "skipped", reason: "The draft has no clauses." })).toBe("The draft has no clauses.");
    expect(layerNote({ status: "ran", reason: "ignored" })).toBeNull();
    expect(layerNote({ status: "not_run" })).toBeNull();
  });

  it("is drawn the same way by the client's coverage panel, which reads the note and never the reason", () => {
    const panelSrc = read("components", "domain", "coverage-panel.tsx");
    expect(panelSrc).toContain("layerNote(l)");
    expect(panelSrc).not.toMatch(/\bl\.reason\b/);
    expect(read("components", "domain", "layers-panel.tsx")).not.toMatch(/\bl\.reason\b/);
  });

  it("leaves no text of any layer case, on any screen, with 'Error', 'Exception' or an exception-like name", () => {
    const EXCEPTION_LIKE = /Error|Exception|Traceback|\b[A-Z][A-Za-z]+(Error|Exception|Failure)\b|\.py\b/;
    for (const c of LAYER_CASES) {
      for (const html of [panel([...c.layers]), panel([...c.layers], true), renderToStaticMarkup(createElement(ReviewLayers, { layers: c.layers, clauseCount: c.clauseCount, draft: 1 }))]) {
        expect(text(html), c.id).not.toMatch(EXCEPTION_LIKE);
      }
    }
  });

  it("is recorded in the mock as plain words, not an exception name", () => {
    for (const l of LAYERS_FAILED_THEN_NOT_RUN) expect(l.reason ?? "", `layer ${l.layer}`).not.toMatch(/Error|Exception|Traceback/);
  });
});
