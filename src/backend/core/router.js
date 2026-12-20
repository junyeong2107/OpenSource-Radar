import {fail, headers, measuredRead, readJson, respond} from "./http.js";
import {id} from "./validation.js";
import {dashboardData, overviewData, projectDetail, projectsPage, withoutWatch} from "../projects/projects.js";
import {reportDetail, reportsPageData} from "../reports/reports.js";
import {ideaHistory, ideasPageData, relationsPageData} from "../research/research.js";
import {operationsData, summary} from "../automation/runs.js";
import {backup, databaseOverview, restore, state} from "../database/backup.js";
import {ownerPages, requireOwner, requireSameOrigin} from "./access.js";
import {mcp} from "../automation/mcp.js";
import {write} from "../database/write.js";

function decodeId(encoded, label) {
  let value;
  try { value = decodeURIComponent(encoded); } catch { fail("주소를 확인해 주세요."); }
  return id(value,label);
}

const queries = {
  "/api/overview": overviewData,
  "/api/dashboard": dashboardData, "/api/projects": projectsPage, "/api/reports": reportsPageData,
  "/api/ideas": ideasPageData, "/api/relations": relationsPageData, "/api/runs": operationsData,
};
async function publicProjects(db, params) {
  const result = await projectsPage(db,params);
  return {...result,items:result.items.map(withoutWatch)};
}

async function readRoute(db, path, url, isOwner) {
  if (path === "/api/status") return respond(await summary(db));
  if (Object.hasOwn(queries,path)) {
    const handler=path==="/api/projects"&&!isOwner?publicProjects:queries[path];
    return measuredRead(db,handler,url.searchParams);
  }
  if (path === "/api/state") return respond(await state(db));
  const idea = path.match(/^\/api\/ideas\/([^/]+)\/history$/);
  if (idea) return respond(await ideaHistory(db, decodeId(idea[1], "아이디어"), url.searchParams));
  if (path === "/api/database") return respond(await databaseOverview(db));
  if (path === "/api/backup") {
    const b = await backup(db);
    return new Response(JSON.stringify(b),{headers:{...headers,"content-type":"application/json; charset=utf-8",
      "content-disposition":'attachment; filename="opensource-radar-backup.json"'}});
  }
  const match = path.match(/^\/api\/(projects|reports)\/([^/]+)$/);
  if (match) {
    const key = decodeId(match[2], "주소");
    return respond(match[1] === "projects" ? await projectDetail(db,key,url.searchParams,isOwner) : await reportDetail(db,key));
  }
}

async function writeRoute(db, path, req, url, isOwner) {
  requireSameOrigin(req,url);
  if (path === "/mcp") return await mcp(req,db,isOwner);
  if (path === "/api/write") {
    requireOwner(isOwner);
    return respond(await write(db,await readJson(req)));
  }
  if (path === "/api/restore") {
    requireOwner(isOwner);
    return respond(await restore(db,await readJson(req,8000000)));
  }
}

function staticResponse(assets, path, req, isOwner) {
  const detail = path.match(/^\/(projects|reports)\/([a-zA-Z0-9._:%-]+)$/);
  const asset = assets[detail || /^(?:\/(overview|new|trending|underrated|technical|applications|combinations|monetization|ideas|reports|search))$/.test(path) || ownerPages.has(path) ? "/workspace-shell.html" : path];
  if (asset) {
    const [type,content,etag] = asset;
    const assetHeaders = {...headers,"content-type":type};
    if (etag) {
      Object.assign(assetHeaders,{"cache-control":"private, no-cache",etag});
      if (req.headers.get("if-none-match")===etag) return new Response(null,{status:304,headers:assetHeaders});
    }
    let body = req.method === "HEAD" ? null : type === "image/webp" ? Uint8Array.from(atob(content), c=>c.charCodeAt(0)) : content;
    if (isOwner && body && type.startsWith("text/html")) body = body.replace('<html lang="ko"', '<html lang="ko" data-radar-owner');
    return new Response(body,{headers:assetHeaders});
  }
}

export {readRoute, staticResponse, writeRoute};
