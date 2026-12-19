import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { advocateLabel } from "@/lib/advocateLabel";

/**
 * Tejaswi's rule (18 Dec): the advocate is never named on any output. A client page says "a legal
 * expert" and the sign-off date. These client-facing files must not print the sign-off's name or
 * enrolment number.
 */
const FILES = [
  "app/(client)/documents/[id]/delivery/page.tsx",
  "app/(client)/documents/[id]/checklist/page.tsx",
  "app/(client)/documents/[id]/page.tsx",
  "app/(client)/documents/[id]/chat/page.tsx",
  "app/(client)/documents/[id]/consultation/page.tsx",
  "app/(client)/documents/page.tsx",
  "components/document/client-reader.tsx",
  "components/document/provenance.tsx",
  "components/document/document-agent.tsx",
  "components/domain/document-context.tsx",
  "components/domain/escalation-prompt.tsx",
];

describe("the advocate is never named on a client page", () => {
  it("says a legal expert whatever name it is given", () => {
    expect(advocateLabel("Rhea Kapoor")).toBe("a legal expert");
    expect(advocateLabel()).toBe("a legal expert");
  });

  for (const file of FILES) {
    it(`${file} prints neither the advocate's name nor the enrolment number`, () => {
      const src = readFileSync(join(process.cwd(), file), "utf8");
      expect(src).not.toMatch(/signOff\??\.(advocate|enrolment)/);
      expect(src).not.toMatch(/\.advocateName/);
    });
  }
});
