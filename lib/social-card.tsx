import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { hexOf } from "@/lib/palette";

export const SOCIAL_CARD_SIZE = { width: 1200, height: 630 };

/**
 * The link preview for the site: the promise, in the board's ink and paper.
 * An image route cannot read Tailwind tokens, so the three board colours are
 * written out here (from lib/palette.ts).
 *
 * The card uses the site's three faces: Brygada 1918 for the headline, Hanken Grotesk for the
 * line under it, Apfel Grotezk for the wordmark. The image renderer takes no woff2, so the
 * faces are loaded from woff copies in lib/social-fonts (Brygada and Hanken from Fontsource,
 * SIL OFL 1.1, licences beside them; the wordmark is the site's own Apfel file, converted).
 */
async function loadFont(file: string): Promise<ArrayBuffer> {
  const bytes = await readFile(path.join(process.cwd(), "lib", "social-fonts", file));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function socialCard() {
  const [serif, sans, wordmark] = await Promise.all([
    loadFont("brygada-1918-latin-500-normal.woff"),
    loadFont("hanken-grotesk-latin-400-normal.woff"),
    loadFont("apfel-grotezk-latin-400-normal.woff"),
  ]);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: hexOf("tile-inverse", "light"),
          color: hexOf("tile-inverse", "dark"),
          padding: "72px 80px",
        }}
      >
        <div style={{ fontSize: 44, fontFamily: "Apfel Grotezk", fontWeight: 400, letterSpacing: "-0.02em" }}>Vidhataa</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 112,
              lineHeight: 1.02,
              fontFamily: "Brygada 1918",
              fontWeight: 500,
              letterSpacing: "-0.02em",
              display: "flex",
            }}
          >
            Draft and review contracts.
          </div>
          <div style={{ marginTop: 32, fontSize: 34, fontFamily: "Hanken Grotesk", fontWeight: 400, color: hexOf("text-secondary", "dark"), display: "flex" }}>
            For Indian startups and MSMEs.
          </div>
        </div>
        <div style={{ height: 6, width: 160, background: hexOf("tile-inverse", "dark"), borderRadius: 3, display: "flex" }} />
      </div>
    ),
    {
      ...SOCIAL_CARD_SIZE,
      fonts: [
        { name: "Brygada 1918", data: serif, weight: 500, style: "normal" },
        { name: "Hanken Grotesk", data: sans, weight: 400, style: "normal" },
        { name: "Apfel Grotezk", data: wordmark, weight: 400, style: "normal" },
      ],
    },
  );
}
