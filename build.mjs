import { readFile, mkdir, writeFile } from "node:fs/promises";
const assets = {};
for (const [path, file, type] of [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/radar.css", "radar.css", "text/css; charset=utf-8"],
  ["/radar.js", "radar.js", "text/javascript; charset=utf-8"],
  ["/export.js", "export.js", "text/javascript; charset=utf-8"],
  ["/icon.svg", "icon.svg", "image/svg+xml"],
  ["/integration.md", "../INTEGRATION.md", "text/markdown; charset=utf-8"],
]) {
  assets[path] = [type, await readFile(new URL("./public/" + file, import.meta.url), "utf8")];
}
const source = await readFile(new URL("./src/worker.js", import.meta.url), "utf8");
const queries = await readFile(new URL("./src/queries.js", import.meta.url), "utf8");
await mkdir("dist/server", { recursive: true });
await writeFile("dist/server/index.js", "const assets = " + JSON.stringify(assets) + ";\n" + queries + "\n" + source);
