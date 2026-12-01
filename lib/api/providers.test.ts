import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signInProviders } from "./source";

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", "..", ...p), "utf8");

describe("sign-in providers: Google only", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("never lists azure, even if the env asks for it", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_OAUTH_PROVIDERS", "google,azure");
    expect(signInProviders()).toEqual(["google"]);
  });

  it("has no Microsoft or azure option in the buttons, the auth helper or the provider list", () => {
    for (const f of [
      ["components", "shared", "provider-buttons.tsx"],
      ["lib", "api", "auth.ts"],
      ["lib", "api", "source.ts"],
    ]) {
      expect(read(...f), f.join("/")).not.toMatch(/"azure"|Continue with Microsoft|microsoft\.svg/);
    }
  });
});
