import { afterEach, describe, expect, it, vi } from "vitest";
import { chatSurfaceEnabled } from "./source";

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
