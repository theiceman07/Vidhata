import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseFrozen, type FrozenOutput } from "./frozen";

/**
 * The saved outputs in demo-outputs/. Read on the server when the site is built, so the screens
 * need no backend, no sign-in and no request. Server code only.
 */
const DIR = () => path.join(process.cwd(), "demo-outputs");
const SLOT = /^[A-Za-z0-9_-]+$/;

/** Null when there is no such file; `output` is null when the file cannot be read in full. */
export function readFrozen(slot: string): { slot: string; output: FrozenOutput | null } | null {
  if (!SLOT.test(slot)) return null;
  const file = path.join(DIR(), `${slot}.json`);
  if (!existsSync(file)) return null;
  return { slot, output: parseFrozen(readFileSync(file, "utf8")) };
}

export function listFrozen(): { slot: string; output: FrozenOutput | null }[] {
  if (!existsSync(DIR())) return [];
  return readdirSync(DIR())
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => readFrozen(name.slice(0, -5)))
    .filter((x) => x !== null);
}
