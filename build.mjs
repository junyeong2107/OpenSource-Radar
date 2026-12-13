import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const assets = {};
const workspaceRail = await readFile(new URL("./public/workspace-rail.html", import.meta.url), "utf8");
for (const [path, file, type] of [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/workspace-shell.html", "index.html", "text/html; charset=utf-8"],
  ["/home.css", "home.css", "text/css; charset=utf-8"],
  ["/workspace.css", "workspace.css", "text/css; charset=utf-8"],
  ["/research.js", "research.js", "text/javascript; charset=utf-8"],
  ["/foam.svg", "foam.svg", "image/svg+xml"],
  ["/folder.svg", "folder.svg", "image/svg+xml"],
  ["/home.js", "home.js", "text/javascript; charset=utf-8"],
  ["/assembly.js", "assembly.js", "text/javascript; charset=utf-8"],
  ["/radar.css", "radar.css", "text/css; charset=utf-8"],
  ["/radar.js", "radar.js", "text/javascript; charset=utf-8"],
  ["/export.js", "export.js", "text/javascript; charset=utf-8"],
  ["/phase64.css", "phase64.css", "text/css; charset=utf-8"],
  ["/phase64-archive.css", "phase64-archive.css", "text/css; charset=utf-8"],
  ["/phase64-archive.js", "phase64-archive.js", "text/javascript; charset=utf-8"],
  ["/phase64-pages.css", "phase64-pages.css", "text/css; charset=utf-8"],
  ["/phase64-home.js", "phase64-home.js", "text/javascript; charset=utf-8"],
  ["/phase64-entry.js", "phase64-entry.js", "text/javascript; charset=utf-8"],
  ["/phase64-scenes.js", "phase64-scenes.js", "text/javascript; charset=utf-8"],
  ["/phase64-navigation.js", "phase64-navigation.js", "text/javascript; charset=utf-8"],
  ["/phase64-scenes.css", "phase64-scenes.css", "text/css; charset=utf-8"],
  ["/phase64-documents.js", "phase64-documents.js", "text/javascript; charset=utf-8"],
  ["/phase64-intro.css", "phase64-intro.css", "text/css; charset=utf-8"],
  ["/phase64-intro.js", "phase64-intro.js", "text/javascript; charset=utf-8"],
  ["/phase64-lab.css", "phase64-lab.css", "text/css; charset=utf-8"],
  ["/phase64-lab.js", "phase64-lab.js", "text/javascript; charset=utf-8"],
  ["/phase64-research.js", "phase64-research.js", "text/javascript; charset=utf-8"],
  ["/phase64-research.css", "phase64-research.css", "text/css; charset=utf-8"],
  ["/phase64-research-data.js", "phase64-research-data.js", "text/javascript; charset=utf-8"],
  ["/phase64-graph.js", "phase64-graph.js", "text/javascript; charset=utf-8"],
  ["/phase64-graph.css", "phase64-graph.css", "text/css; charset=utf-8"],
  ["/icon.svg", "icon.svg", "image/svg+xml"],
  ["/integration.md", "../INTEGRATION.md", "text/markdown; charset=utf-8"],
]) {
  const content = await readFile(new URL("./public/" + file, import.meta.url), "utf8");
  let markup = type.startsWith("text/html") ? content.replace("<!-- workspace-rail -->", workspaceRail) : content;
  if (path === "/") {
    markup = markup.replace("</head>", '<script src="/phase64-entry.js"></script>\n</head>')
      .replace('data-scene="page"', 'data-scene="intro"')
      .replace('<header class="front-top" hidden>', '<header class="front-top">')
      .replace('class="phase64-intro" tabindex="-1" hidden', 'class="phase64-intro" tabindex="-1"')
      .replace('<div class="layout front-app">', '<div class="layout front-app" hidden>');
  }
  assets[path] = [type, markup];
}
assets["/shore.webp"] = ["image/webp", (await readFile(new URL("./public/shore.webp", import.meta.url))).toString("base64")];
for (const path of Object.keys(assets).filter(path=>path.startsWith("/phase64")||
  ["/home.css","/home.js","/assembly.js","/shore.webp","/workspace.css","/research.js","/foam.svg","/folder.svg","/icon.svg"].includes(path))) {
  const asset = assets[path];
  asset.push('"' + createHash("sha256").update(asset[1]).digest("hex") + '"');
}
const source = await readFile(new URL("./src/worker.js", import.meta.url), "utf8");
const publication = await readFile(new URL("./src/report-publication.js", import.meta.url), "utf8");
const queries = await readFile(new URL("./src/queries.js", import.meta.url), "utf8");
await mkdir("dist/server", { recursive: true });
await writeFile("dist/server/index.js", "const assets = " + JSON.stringify(assets) + ";\n" + publication + "\n" + queries + "\n" + source);
