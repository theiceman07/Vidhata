import { afterEach, describe, expect, it, vi } from "vitest";
import { chatSurfaceEnabled, demoEnabled } from "./source";

afterEach(() => vi.unstubAllEnvs());

describe("chatSurfaceEnabled", () => {
  it("is off when the flag is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_CHAT", "");
    expect(chatSurfaceEnabled()).toBe(false);
  });
  it("is off for any value but 1, in either data mode", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_CHAT", "true");
    expect(chatSurfaceEnabled()).toBe(false);
  });
  it("is on only when the flag is 1", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_CHAT", "1");
    expect(chatSurfaceEnabled()).toBe(true);
  });
});

describe("demoEnabled", () => {
  it("is off when the flag is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DEMO", "");
    expect(demoEnabled()).toBe(false);
  });
  it.each(["true", "0", "yes"])("is off for %s, whatever the data source", (value) => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DEMO", value);
    expect(demoEnabled()).toBe(false);
  });
  it("is on only when the flag is 1", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DEMO", "1");
    expect(demoEnabled()).toBe(true);
  });
});
