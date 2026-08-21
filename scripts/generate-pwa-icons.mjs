import sharp from "sharp";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const svgPath = join(root, "public", "tracker-icon.svg");
const svg = readFileSync(svgPath);

async function main() {
  await sharp(svg).resize(192, 192).png().toFile(join(root, "public", "pwa-192x192.png"));
  await sharp(svg).resize(512, 512).png().toFile(join(root, "public", "pwa-512x512.png"));
  await sharp(svg).resize(180, 180).png().toFile(join(root, "public", "apple-touch-icon.png"));
  console.log("Wrote pwa-192x192.png, pwa-512x512.png, apple-touch-icon.png from tracker-icon.svg");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
