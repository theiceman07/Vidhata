import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { asksMobilisationDate, asksPaymentTimeOfEssence, formSlotsFor, PARTY_ROLES, PARTY_ROLES_BY_CODE, NOTICE_HELP, asksMutual, asksNotice, buildDraftRequest, draftFormReady, emptyDraftForm, isValidEmail, questionsToAsk, usesPartiesList, partiesLimits, emptyPartiesForm, partiesListReady, isValidPartyName, emptyListParty } from "@/lib/draftForm";
import { MARKER_RE, plainNote, segmentDraft } from "@/lib/drafting";

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), "utf8");

function filled() {
  const f = emptyDraftForm();
  f.first = { ...f.first, name: "Anaya Textiles Pvt Ltd", type: "company", address: "12 MG Road, Mumbai" };
  f.second = { ...f.second, name: "Ravi Kumar", type: "individual", address: "" };
  f.effective_date = "2026-12-15";
  f.term_months = "24";
  f.seat = "Mumbai";
  return f;
}

describe("the draft form, per contract", () => {
  it("names the parties for the contract: Buyer and Supplier for the Vendor agreement", () => {
    expect(PARTY_ROLES.vendor).toEqual({ first: "Buyer", second: "Supplier" });
    expect(PARTY_ROLES.nda.first).toBe("Disclosing party");
    expect(PARTY_ROLES.other).toEqual({ first: "First party", second: "Second party" });
  });

  it("asks 'mutual' for an NDA only, and sends it for an NDA only", () => {
    expect(asksMutual("nda")).toBe(true);
    for (const t of ["vendor", "msa", "employment", "other"] as const) {
      expect(asksMutual(t)).toBe(false);
      expect(buildDraftRequest(filled(), t, {})).not.toHaveProperty("mutual");
    }
    expect(buildDraftRequest(filled(), "nda", {}).mutual).toBe(true);
  });

  it("sends each party as a company or an individual, with the address when given", () => {
    const r = buildDraftRequest(filled(), "vendor", {});
    expect(r.disclosing_party).toBe("Anaya Textiles Pvt Ltd");
    expect(r.receiving_party).toBe("Ravi Kumar");
    expect(r.terms).toEqual({ party_a_type: "company", party_b_type: "individual", party_a_address: "12 MG Road, Mumbai" });
  });

  it("is always a preview", () => {
    expect(buildDraftRequest(filled(), "nda", {}).preview).toBe(true);
  });

  it("sends answered questions under their slot, and leaves blank ones out so they stay open", () => {
    const r = buildDraftRequest(filled(), "vendor", { notice_days: " 60 ", purpose: "  ", party_a_type: "individual" });
    expect(r.terms?.notice_days).toBe("60");
    expect(r.terms).not.toHaveProperty("purpose");
    // The form's own party fields win over an answer of the same slot.
    expect(r.terms?.party_a_type).toBe("company");
  });

  it("needs both names, a date, a term from 1 to 120 and a city; addresses are optional", () => {
    expect(draftFormReady(filled())).toBe(true);
    const f = filled();
    f.term_months = "0";
    expect(draftFormReady(f)).toBe(false);
    expect(draftFormReady(emptyDraftForm())).toBe(false);
  });

  it("does not ask again what the form already asks", () => {
    const groups = questionsToAsk([
      { topic: "Parties and the business", questions: [{ slot: "party_a_address", prompt: "Address?" }] },
      { topic: "Money and payment", questions: [{ slot: "fee", prompt: "Fee?" }] },
    ]);
    expect(groups).toEqual([{ topic: "Money and payment", questions: [{ slot: "fee", prompt: "Fee?" }] }]);
  });
});

describe("markers and notes", () => {
  it("highlights a long ADVOCATE marker (over 200 characters), as in NDA 18.2 and Vendor 25.2", () => {
    const long = "x".repeat(450);
    const segs = segmentDraft(`Before [[ADVOCATE: ${long}]] after`);
    expect(segs.map((s) => s.kind)).toEqual(["text", "marker", "text"]);
    expect(MARKER_RE.source).toContain("{0,2000}");
  });

  it("keeps the screen-reader label out of copied text", () => {
    expect(read("components", "domain", "drafting-output.tsx")).toMatch(/className="sr-only" data-copy-skip/);
    expect(read("components", "domain", "draft-copy.tsx")).toContain('querySelectorAll("[data-copy-skip]")');
  });

  it("shows notes in plain words, without card codes or internal keys", () => {
    expect(plainNote("VEN-04: check 'notice period' against the order")).toBe("Check 'notice period' against the order");
    expect(plainNote("NDA-09a: source not yet confirmed")).toBe("Source not yet confirmed");
    expect(plainNote("hr_stamp|Stamp duty is set by the State")).toBe("Stamp duty is set by the State");
    expect(plainNote("Cross-reference: clause 6 is named in clause 1")).toBe("Cross-reference: clause 6 is named in clause 1");
  });

  it("puts stamp duty above the draft", () => {
    const src = read("components", "domain", "drafting-output.tsx");
    expect(src.indexOf("<StampDutyPanel result={result} />")).toBeLessThan(src.indexOf('aria-labelledby="draft-clauses"'));
  });
});

describe("party labels by backend code", () => {
  it("covers all 19 catalogue codes", async () => {
    const { PARTY_ROLES_BY_CODE } = await import("@/lib/draftForm");
    const codes = "nda sow msa sla loi offer_letter conf_ip_assignment employment_contract vendor_supplier service_agreement sales_agreement partnership_deed consultant_freelancer dpa founders_agreement sha term_sheet_investment pre_sha esop".split(" ");
    expect(Object.keys(PARTY_ROLES_BY_CODE).sort()).toEqual([...codes].sort());
  });
  it("uses the code first, then the modelled type", async () => {
    const { partyRolesFor } = await import("@/lib/draftForm");
    expect(partyRolesFor("sha", "other")).toEqual({ first: "Company", second: "Investor" });
    expect(partyRolesFor("msa", "msa")).toEqual({ first: "Buyer", second: "Supplier" });
    expect(partyRolesFor(undefined, "nda").first).toBe("Disclosing party");
    expect(partyRolesFor("unknown_code", "other")).toEqual({ first: "First party", second: "Second party" });
  });
});

describe("baseline fixes (Poornaa, 1 Dec)", () => {
  it("shows server values as words", async () => {
    const { answerLabel } = await import("@/lib/draftForm");
    expect(answerLabel("true")).toBe("Yes");
    expect(answerLabel("False")).toBe("No");
    expect(answerLabel("aadhaar_esign")).toBe("Aadhaar e-sign");
    expect(answerLabel("msa_with_po")).toBe("MSA with purchase orders");
    expect(answerLabel("some_new_code")).toBe("Some new code");
    expect(answerLabel("Mumbai")).toBe("Mumbai");
  });
  it("carries the wizard's names and term into the draft form", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
    const { saveDraftPrefill, draftFormWithPrefill } = await import("@/lib/draftForm");
    saveDraftPrefill("d1", { firstName: " Test Alpha ", secondName: "Test Beta", termMonths: 24 });
    const f = draftFormWithPrefill("d1");
    expect([f.first.name, f.second.name, f.term_months]).toEqual(["Test Alpha", "Test Beta", "24"]);
    expect(draftFormWithPrefill("other").first.name).toBe("");
    vi.unstubAllGlobals();
  });
});

describe("brief and State prefill (Poornaa, 1 Dec)", () => {
  it("reads one-way or mutual only when the brief is clear", async () => {
    const { briefHints } = await import("@/lib/draftForm");
    expect(briefHints("A one-way NDA for our pitch").mutual).toBe(false);
    expect(briefHints("Mutual NDA with a partner").mutual).toBe(true);
    expect(briefHints("one-way, or maybe mutual").mutual).toBeUndefined();
    expect(briefHints("an NDA").mutual).toBeUndefined();
  });
  it("reads a single clear start date", async () => {
    const { briefHints } = await import("@/lib/draftForm");
    expect(briefHints("start on 15 December 2026").effectiveDate).toBe("2026-12-15");
    expect(briefHints("1st January 2027 or 2 February 2027").effectiveDate).toBeUndefined();
  });
  it("suggests the city for the wizard's State and applies the brief", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
    const { saveDraftPrefill, draftFormWithPrefill } = await import("@/lib/draftForm");
    saveDraftPrefill("d2", { state: "Tamil Nadu", effectiveDate: "2026-12-15", mutual: false });
    const f = draftFormWithPrefill("d2");
    expect([f.seat, f.effective_date, f.mutual]).toEqual(["Chennai", "2026-12-15", false]);
    vi.unstubAllGlobals();
  });
});

describe("SOW supplier category and the partnership note (Tejaswi's go, 13 Dec)", () => {
  it("asks the supplier category for a SOW only", async () => {
    const { asksSupplierCategory, SUPPLIER_CATEGORIES } = await import("@/lib/draftForm");
    expect(asksSupplierCategory("sow")).toBe(true);
    for (const code of ["msa", "sla", "dpa", "vendor_supplier", "partnership_deed", undefined]) {
      expect(asksSupplierCategory(code as string | undefined), String(code)).toBe(false);
    }
    expect([...SUPPLIER_CATEGORIES]).toEqual(["micro", "small", "medium", "not_msme"]);
  });

  it("sends the supplier category the client picked, and leaves it out when blank", () => {
    const f = filled();
    expect(buildDraftRequest(f, "other", { supplier_category: "micro" }).terms?.supplier_category).toBe("micro");
    expect(buildDraftRequest(f, "other", { supplier_category: "" }).terms ?? {}).not.toHaveProperty("supplier_category");
  });

  it("says two partners only for the partnership deed and nothing for any other contract", async () => {
    const { partiesNote } = await import("@/lib/draftForm");
    expect(partiesNote("partnership_deed")).toMatch(/two partners only/i);
    for (const code of ["sow", "dpa", "founders_agreement", "sha", undefined]) {
      expect(partiesNote(code as string | undefined), String(code)).toBeNull();
    }
  });
});

describe("notice details (Tejaswi, 17 Dec 2026; backend party-notice-details)", () => {
  const withNotice = () => {
    const f = filled();
    f.first = { ...f.first, noticeAddress: "12 MG Road, Mumbai", noticeEmail: "legal@anaya.example", noticeContact: "" };
    f.second = { ...f.second, noticeAddress: "4 Park Street, Pune", noticeEmail: "ravi@example.com", noticeContact: "Ravi" };
    return f;
  };

  it("asks for every type except the Offer Letter: 18 of the 19 codes", () => {
    const codes = Object.keys(PARTY_ROLES_BY_CODE);
    expect(codes.filter((c) => asksNotice(c))).toHaveLength(18);
    expect(asksNotice("offer_letter")).toBe(false);
    expect(asksNotice(undefined)).toBe(false);
  });

  it("sends disclosing_party_notice and receiving_party_notice with address, email and contact_person", () => {
    const req = buildDraftRequest(withNotice(), "other", {}, "service_agreement");
    expect(req.disclosing_party_notice).toEqual({ address: "12 MG Road, Mumbai", email: "legal@anaya.example" });
    expect(req.receiving_party_notice).toEqual({ address: "4 Park Street, Pune", email: "ravi@example.com", contact_person: "Ravi" });
  });

  it("leaves the contact person out when empty and sends nothing for the Offer Letter", () => {
    expect(buildDraftRequest(withNotice(), "other", {}, "nda").disclosing_party_notice).not.toHaveProperty("contact_person");
    const offer = buildDraftRequest(withNotice(), "other", {}, "offer_letter");
    expect(offer).not.toHaveProperty("disclosing_party_notice");
    expect(offer).not.toHaveProperty("receiving_party_notice");
  });

  it("blocks the preview until both addresses are given and both emails are valid", () => {
    const f = withNotice();
    expect(draftFormReady(f, "msa")).toBe(true);
    f.second.noticeEmail = "not-an-email";
    expect(draftFormReady(f, "msa")).toBe(false);
    f.second.noticeEmail = "ravi@example.com";
    f.first.noticeAddress = "  ";
    expect(draftFormReady(f, "msa")).toBe(false);
    expect(draftFormReady(f, "offer_letter")).toBe(true);
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("a@b")).toBe(false);
  });

  it("shows the help line under the fields, per party, only where asked", () => {
    expect(NOTICE_HELP).toBe("Notices under this agreement will be sent to this address and email.");
    const src = read("components/domain/client-draft-live.tsx");
    expect(src).toContain("NOTICE_HELP");
    expect(src).toContain("Address for notices");
    expect(src).toContain("Email for notices");
    expect(src).toContain("Contact person for notices (optional)");
  });
});

describe("the late delivery help text", () => {
  it("is shown on SOW, Service, Vendor, SLA, Sales and MSA, word for word, and nowhere else", async () => {
    const { timeOfEssenceHelp, TIME_OF_ESSENCE_HELP } = await import("@/lib/draftForm");
    expect(TIME_OF_ESSENCE_HELP).toBe(
      "If work or goods arrive late and you still wish to proceed, accept them in writing and state at that moment that you reserve your right to claim compensation for the delay. If you do not give notice at acceptance, you lose your right to claim for that delay. Reserving your rights preserves your compensation claim, but it does not preserve a right to reject those goods or avoid the contract for that late delivery. If you want to reject or terminate instead, do not accept — and for goods, reject promptly before a reasonable time passes.",
    );
    for (const code of ["sow", "service_agreement", "vendor_supplier", "sla", "sales_agreement", "msa"]) {
      expect(timeOfEssenceHelp(code), code).toBe(TIME_OF_ESSENCE_HELP);
    }
    for (const code of [undefined, "nda", "consultant_freelancer", "dpa", "sha", "employment_contract"]) {
      expect(timeOfEssenceHelp(code as string | undefined), String(code)).toBeNull();
    }
  });
});

describe("016 slots: mobilisation date and Vendor payment time of the essence (Poornaa, 17 Dec 2026)", () => {
  it("Service needs a mobilisation date before the preview and sends it", () => {
    const f = filled();
    // #88: Service and Vendor also need both parties' notice address and email before the preview.
    f.first = { ...f.first, noticeAddress: "12 MG Road, Mumbai", noticeEmail: "legal@anaya.example" };
    f.second = { ...f.second, noticeAddress: "4 Park Street, Pune", noticeEmail: "ravi@example.com" };
    expect(asksMobilisationDate("service_agreement")).toBe(true);
    expect(asksMobilisationDate("vendor_supplier")).toBe(false);
    expect(draftFormReady(f, "service_agreement", {})).toBe(false);
    expect(draftFormReady(f, "service_agreement", { mobilisation_date: "" })).toBe(false);
    expect(draftFormReady(f, "service_agreement", { mobilisation_date: "2027-01-15" })).toBe(true);
    expect(draftFormReady(f, "vendor_supplier", {})).toBe(true);
    expect(buildDraftRequest(f, "other", { mobilisation_date: "2027-01-15" }, "service_agreement").terms?.mobilisation_date).toBe("2027-01-15");
  });

  it("Vendor sends payment_time_of_essence as true or false, default false", () => {
    const f = filled();
    expect(asksPaymentTimeOfEssence("vendor_supplier")).toBe(true);
    expect(asksPaymentTimeOfEssence("sales_agreement")).toBe(false);
    expect(buildDraftRequest(f, "other", {}, "vendor_supplier").terms?.payment_time_of_essence).toBe("false");
    expect(buildDraftRequest(f, "other", { payment_time_of_essence: "true" }, "vendor_supplier").terms?.payment_time_of_essence).toBe("true");
    expect(buildDraftRequest(f, "other", {}, "sales_agreement").terms).not.toHaveProperty("payment_time_of_essence");
  });

  it("words the Vendor question as agreed, Yes/No, default No", () => {
    const src = read("components/domain/client-draft-live.tsx");
    expect(src).toContain("Should payment dates also be of the essence?");
    expect(src).not.toContain("Is time of the essence for payment?");
    expect(src).toContain('(answers.payment_time_of_essence ?? "false") === v');
  });

  it("hides the server's question only where the form asks it itself (Sales keeps its own)", () => {
    const group = (slot: string) => [{ topic: "t", questions: [{ slot, prompt: "p", kind: "yes_no", status: "open" }] }] as never;
    expect(questionsToAsk(group("payment_time_of_essence"), "vendor_supplier")).toHaveLength(0);
    expect(questionsToAsk(group("payment_time_of_essence"), "sales_agreement")).toHaveLength(1);
    expect(questionsToAsk(group("mobilisation_date"), "service_agreement")).toHaveLength(0);
    expect(formSlotsFor("nda").has("mobilisation_date")).toBe(false);
  });
});

describe("parties list: Founders', SHA and Pre-SHA (Tejaswi, 17 Dec 2026; backend #74)", () => {
  const person = (name: string, extra: Record<string, string> = {}) => ({
    ...emptyListParty(),
    name,
    noticeAddress: `${name}, 1 Main Road, Pune`,
    noticeEmail: `${name.toLowerCase().replace(/\s/g, ".")}@example.com`,
    ...extra,
  });
  const shaForm = () => {
    const f = filled();
    f.list = { company: person("Acme Pvt Ltd", { description: "A fintech startup" }), founders: [person("Asha Rao")], investors: [person("Bluebird Capital", { description: "Seed fund" })] };
    return f;
  };

  it("applies to exactly the three list contracts, with their limits", () => {
    expect(["founders_agreement", "sha", "pre_sha"].every(usesPartiesList)).toBe(true);
    expect(usesPartiesList("nda")).toBe(false);
    expect(partiesLimits("sha")).toEqual({ company: "required", founders: { min: 1, max: 4 }, investors: { min: 1, max: 3 } });
    expect(partiesLimits("pre_sha")?.investors).toEqual({ min: 1, max: 3 });
    expect(partiesLimits("founders_agreement")).toEqual({ company: "optional", founders: { min: 2, max: 4 }, investors: null });
  });

  it("sends `parties` with a notice on each, and leaves out disclosing_party and receiving_party", () => {
    const req = buildDraftRequest(shaForm(), "other", {}, "sha");
    expect(req).not.toHaveProperty("disclosing_party");
    expect(req).not.toHaveProperty("receiving_party");
    expect(req).not.toHaveProperty("disclosing_party_notice");
    expect(req.terms).not.toHaveProperty("party_a_type");
    expect(req.parties?.company).toEqual({ name: "Acme Pvt Ltd", description: "A fintech startup", notice: { address: "Acme Pvt Ltd, 1 Main Road, Pune", email: "acme.pvt.ltd@example.com" } });
    expect(req.parties?.founders).toEqual([{ name: "Asha Rao", notice: { address: "Asha Rao, 1 Main Road, Pune", email: "asha.rao@example.com" } }]);
    expect(req.parties?.investors?.[0]).toMatchObject({ name: "Bluebird Capital", description: "Seed fund" });
  });

  it("Founders' Agreement: company optional, no investors sent", () => {
    const f = shaForm();
    f.list.company = emptyListParty();
    f.list.investors = [];
    f.list.founders = [person("Asha Rao")];
    expect(draftFormReady(f, "founders_agreement")).toBe(false);
    f.list.founders = [person("Asha Rao"), person("Dev Menon")];
    expect(draftFormReady(f, "founders_agreement")).toBe(true);
    const req = buildDraftRequest(f, "other", {}, "founders_agreement");
    expect(req.parties).not.toHaveProperty("company");
    expect(req.parties).not.toHaveProperty("investors");
    f.list.company = { ...emptyListParty(), name: "Acme" };
    expect(draftFormReady(f, "founders_agreement")).toBe(false);
  });

  it("enforces the counts, the company on a SHA, notice details and name rules", () => {
    const f = shaForm();
    expect(draftFormReady(f, "sha")).toBe(true);
    f.list.investors = [];
    expect(draftFormReady(f, "pre_sha")).toBe(false);
    f.list.investors = [person("Inv One"), person("Inv Two"), person("Inv Three"), person("Inv Four")];
    expect(partiesListReady(f.list, "sha")).toBe(false);
    f.list.investors = [person("Inv One")];
    f.list.founders = [1, 2, 3, 4, 5].map((n) => person(`Founder ${n}`));
    expect(partiesListReady(f.list, "sha")).toBe(false);
    f.list.founders = [person("Asha Rao", { noticeEmail: "bad" })];
    expect(partiesListReady(f.list, "sha")).toBe(false);
    f.list.founders = [person("Asha Rao")];
    f.list.company = emptyListParty();
    expect(partiesListReady(f.list, "sha")).toBe(false);
    expect(isValidPartyName("Bad [name]")).toBe(false);
    expect(isValidPartyName("x".repeat(201))).toBe(false);
    expect(isValidPartyName("Acme Pvt Ltd")).toBe(true);
  });

  it("starts with the minimum rows for each contract", () => {
    expect(emptyPartiesForm("sha")).toMatchObject({ founders: [expect.anything()], investors: [expect.anything()] });
    expect(emptyPartiesForm("founders_agreement").investors).toHaveLength(0);
    expect(emptyPartiesForm("founders_agreement").founders).toHaveLength(2);
    expect(emptyPartiesForm("sha").founders).toHaveLength(1);
  });
});
