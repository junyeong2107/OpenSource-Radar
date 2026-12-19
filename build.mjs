import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { basename, extname } from "node:path";
import { build, transform } from "esbuild";

const root = new URL("./", import.meta.url);
const read = (path, encoding) => readFile(new URL(path, root), encoding);
const workspaceRail = await read("public/workspace-rail.html", "utf8");
const shell = (await read("public/index.html", "utf8")).replace("<!-- workspace-rail -->", workspaceRail);
const htmlType = "text/html; charset=utf-8";
const assets = {
  "/": [htmlType, shell.replace("</head>", '<script src="/phase64-entry.js"></script>\n</head>')
    .replace('data-scene="page"', 'data-scene="intro"')
    .replace('<header class="front-top" hidden>', '<header class="front-top">')
    .replace('class="phase64-intro" tabindex="-1" hidden', 'class="phase64-intro" tabindex="-1"')
    .replace('<div class="layout front-app">', '<div class="layout front-app" hidden>')],
  "/workspace-shell.html": [htmlType, shell],
  "/integration.md": ["text/markdown; charset=utf-8", await readFile(new URL("INTEGRATION.md", root), "utf8")],
};

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};
const uncached = new Set(["radar.css", "export.js"]);
// Public module URLs also serve as stable browser import specifiers.
const frontendModules = [
  ["archive/workspace.js", "phase64-archive.js"],
  ["core/entry.js", "phase64-entry.js"],
  ["core/navigation.js", "phase64-navigation.js"],
  ["core/scenes.js", "phase64-scenes.js"],
  ["home/home.js", "phase64-home.js"],
  ["intro/intro.js", "phase64-intro.js"],
  ["projects/discovery.js", "phase64-lab.js"],
  ["reports/export.js"],
  ["reports/documents.js", "phase64-documents.js"],
  ["research/graph.js", "phase64-graph.js"],
  ["research/graph-data.js", "phase64-research-data.js"],
  ["research/workspace.js", "phase64-research.js"],
];
const frontendStyles = [
  ["archive/workspace.css", "phase64-archive.css"],
  ["research/graph.css", "phase64-graph.css"],
  ["intro/intro.css", "phase64-intro.css"],
  ["projects/discovery.css", "phase64-lab.css"],
  ["research/workspace.css", "phase64-research.css"],
  ["common/pages.css", "phase64-pages.css"],
  ["core/scenes.css", "phase64-scenes.css"],
  ["common/theme.css", "phase64.css"],
  ["common/radar.css"],
  ["common/workspace.css"],
];
const assetSources = [
  ...["foam.svg", "folder.svg", "icon.svg", "shore.webp"].map(name => ["public/assets/" + name]),
  ...["assembly.js", "home.js", "research.js"].map(name => ["public/legacy/" + name]),
  ...frontendModules.map(([file, alias]) => ["src/frontend/" + file, alias]),
  ["public/legacy/home.css"],
  ...frontendStyles.map(([file, alias]) => ["src/frontend/" + file, alias]),
];

for (const [source, name = basename(source)] of assetSources) {
  const pathname = "/" + name;
  const extension = extname(source);
  if (Object.hasOwn(assets, pathname)) throw new Error("Duplicate public asset: " + pathname);
  const content = await read(source, extension === ".webp" ? "base64" : "utf8");
  if (extension === ".js") await transform(content, {loader:"js", sourcefile:source});
  const asset = [contentTypes[extension], content];
  if (!uncached.has(name)) asset.push('"' + createHash("sha256").update(content).digest("hex") + '"');
  assets[pathname] = asset;
}

const bundleOptions = {
  absWorkingDir: fileURLToPath(root),
  platform: "browser",
  target: "es2022",
  format: "esm",
  charset: "utf8",
  bundle: true,
  write: false,
};
const {outputFiles: pageBundle} = await build({
  ...bundleOptions,
  entryPoints: ["src/frontend/core/radar.js"],
  external: ["/export.js", "/phase64-documents.js", "/phase64-navigation.js"],
});
assets["/radar.js"] = [contentTypes[".js"], pageBundle[0].text];

const {outputFiles} = await build({
  ...bundleOptions,
  stdin: {
    contents: 'import {createWorker} from "./src/backend/worker.js";\n'
      + 'export {backup, restore} from "./src/backend/database/backup.js";\n'
      + "export default createWorker(" + JSON.stringify(assets) + ");\n",
    resolveDir: fileURLToPath(root),
    sourcefile: "worker-entry.js",
  },
});
await mkdir(new URL("dist/server/", root), {recursive:true});
await writeFile(new URL("dist/server/index.js", root), outputFiles[0].contents);
