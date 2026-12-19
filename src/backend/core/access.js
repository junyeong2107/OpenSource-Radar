import {fail, headers} from "./http.js";

const ownerPages = new Set(["/dashboard","/database","/operations","/watchlist"]);
const ownerReads = new Set(["/api/backup","/api/dashboard","/api/database","/api/runs","/api/state","/api/status","/integration.md"]);

function authorizeRead(path, url, req, env) {
  const account = req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  const owner = env.RADAR_OWNER_EMAIL?.trim().toLowerCase();
  const isOwner = Boolean(account && owner && account === owner && req.headers.get("oai-authenticated-user-id"));
  if (!isOwner && ownerPages.has(path)) {
    if (!account && (req.method === "GET" || req.method === "HEAD")) {
      const redirect = new Response(null,{status:302,headers:{...headers,location:"/signin-with-chatgpt?return_to="+encodeURIComponent(path)}});
      return {isOwner, redirect};
    }
    fail("사이트 소유자만 이용할 수 있습니다.",403);
  }
  if (!isOwner && (ownerReads.has(path) || /^\/api\/ideas\/[^/]+\/history$/.test(path)
    || (["/api/projects","/api/reports","/api/ideas"].includes(path) &&
      (url.searchParams.has("watch") || url.searchParams.get("view")==="watchlist")))) {
    fail("사이트 소유자만 이용할 수 있습니다.",403);
  }
  return {isOwner};
}

function requireSameOrigin(req, url) {
  const origin = req.headers.get("origin");
  if (origin && origin !== url.origin) fail("이 사이트에서 요청을 다시 보내 주세요.",403);
}

function requireOwner(isOwner) {
  if (!isOwner) fail("사이트 소유자만 이용할 수 있습니다.",403);
}

export {authorizeRead, ownerPages, requireOwner, requireSameOrigin};
