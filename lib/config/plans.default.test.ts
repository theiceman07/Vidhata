import { describe, expect, it } from "vitest";
import { defaultPlanFor, planCovers, plansFor } from "./plans";

describe("the plan chosen for the client", () => {
  it("is the only plan for a type with one plan (MSA, Sales Agreement)", () => {
    expect(defaultPlanFor("other", "msa")).toBe("business");
    expect(defaultPlanFor("msa")).toBe("business");
    expect(defaultPlanFor("other", "sales_agreement")).toBe("business");
  });

  it("is Standard for a Service Agreement, so the plan step never stops a client", () => {
    expect(plansFor("other", "service_agreement").map((p) => p.id)).toEqual(["freemium", "standard"]);
    expect(defaultPlanFor("other", "service_agreement")).toBe("standard");
    expect(planCovers("standard", "other", "service_agreement")).toBe(true);
  });

  it("stays unset for another type with several plans, as before", () => {
    expect(plansFor("nda").length).toBeGreaterThan(1);
    expect(defaultPlanFor("nda")).toBeUndefined();
    expect(defaultPlanFor("other", "consultant_freelancer")).toBeUndefined();
  });

  it("is unset for a type no plan covers", () => {
    expect(defaultPlanFor("other", "not_a_real_code")).toBeUndefined();
  });
});
