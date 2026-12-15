import { copyFile, mkdir, readFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const source = resolve("dist");
const target = resolve(process.argv[2]);
const copied = new Set();
const entries = [
  "index.html",
  "orbiter.html",
  "intel.html",
  "licenses/warframe-hub.txt",
  ...["baro-market", "endgame-market", "farm-market", "cleaned_entities", "cleaned_weapons"].map(
    (name) => "assets/json/" + name + ".json",
  ),
];
const references = {
  ".html": /\b(?:href|src)=["']([^"']+)["']/g,
  ".js": /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.{1,2}\/[^"']+)["']/g,
  ".css": /url\(\s*["']?([^"')\s]+)["']?\s*\)/g,
};
async function publish(path) {
  const name = relative(source, path);
  if (copied.has(name)) return;
  if (!name || name.startsWith("..") || isAbsolute(name)) throw Error("Invalid asset: " + name);
  copied.add(name);
  const output = resolve(target, name);
  await mkdir(dirname(output), { recursive: true });
  await copyFile(path, output);
  const pattern = references[extname(path)];
  if (!pattern) return;
  for (const [, url] of (await readFile(path, "utf8")).matchAll(pattern)) {
    if (url.startsWith("#") || /^(?:[a-z]+:|\/\/)/i.test(url)) continue;
    const asset = url.split(/[?#]/)[0];
    if (!/\.(?:m?js|css|webp|png|jpe?g|ico|woff2?)$/i.test(asset)) continue;
    const linked = asset.startsWith("/")
      ? resolve(source, asset.slice(1))
      : fileURLToPath(new URL(asset, pathToFileURL(path)));
    await publish(linked);
  }
}
for (const entry of entries) await publish(resolve(source, entry));
console.log("Published " + copied.size + " files for the new interface");
