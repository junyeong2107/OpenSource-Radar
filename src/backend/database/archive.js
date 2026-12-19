import {fail} from "../core/http.js";
import {all, dayMs, pageRows, rowData} from "./query.js";
import {date, id} from "../core/validation.js";
import {hash} from "../core/serialization.js";

function archiveToken(value) {
  return btoa(JSON.stringify(value)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
}
function readArchiveToken(raw) {
  try {
    if (!/^[\w-]{1,1400}$/.test(raw)) throw Error();
    return JSON.parse(atob(raw.replaceAll("-","+").replaceAll("_","/")));
  } catch { fail("보관함 페이지 정보가 올바르지 않습니다."); }
}
async function archiveWindow(db, params, report) {
  const kind=report?"reports":"ideas";
  const raw=params.get("snapshot");
  // Pin by insertion order so reports published with an earlier date stay outside this search.
  // The token holds a public ID, never the internal SQLite row number.
  const state=raw ? readArchiveToken(raw) : {
    at:new Date().toISOString(),
    anchor:(await all(db,report
      ? `${report.cte} SELECT r.id FROM public_reports r JOIN reports live ON live.id=r.id ORDER BY live.rowid DESC LIMIT 1`
      : "SELECT id FROM ideas ORDER BY rowid DESC LIMIT 1",...(report?.args??[])))[0]?.id??"",
  };
  if (raw && state?.kind!==kind) fail("보관함 페이지 정보가 올바르지 않습니다.");
  const {anchor,at,revision}=state;
  if (anchor!=="") id(anchor,"보관함");
  if (raw && !report && !/^[a-f0-9]{64}$/.test(revision??"")) fail("보관함 페이지 정보가 올바르지 않습니다.");
  const since=date(at,"보관함 검색 시각");
  const cursor=params.get("cursor");
  const after=cursor ? readArchiveToken(cursor) : null;
  if (cursor) {
    if (!raw || !after || after.kind!==kind) fail("보관함 페이지 정보가 올바르지 않습니다.");
    after.at=date(after.at,"페이지 정렬 시각");
    id(after.id,"페이지 자료");
  }
  return {anchor,at:since,revision,raw,after,kind};
}
async function archiveRows(db,{page,window,cte="",columns,base,args,alias,orderAt,map=rowData,reportArgs=[]}) {
  const {after,anchor,kind}=window;
  const where=`${base ? " AND" : " WHERE"} ${kind==="reports"
    ? "EXISTS (SELECT 1 FROM reports live WHERE live.id=r.id AND live.rowid <= (SELECT pinned.rowid FROM reports pinned JOIN public_reports visible ON visible.id=pinned.id WHERE pinned.id=?))"
    : "i.rowid <= (SELECT rowid FROM ideas WHERE id=?)"}`;
  const from=`FROM ${kind==="reports"?"public_reports r":"ideas i"} ${base}${where}`;
  const whereAfter=after ? ` AND (${orderAt} < ? OR (${orderAt} = ? AND ${alias}.id > ?))` : "";
  const filter=[...reportArgs,...args,anchor];
  const statements=[
    db.prepare(`${cte} SELECT ${columns},${orderAt} AS cursor_at,${alias}.id AS cursor_id ${from}${whereAfter}
      ORDER BY ${orderAt} DESC,${alias}.id ASC LIMIT ?`).bind(...filter,...(after?[after.at,after.at,after.id]:[]),page.size+1),
    db.prepare(`${cte} SELECT count(*) AS total ${from}`).bind(...filter),
  ];
  // New ideas are excluded by the anchor. Edits to existing ideas can change the ordering or filters.
  if (kind==="ideas") statements.push(db.prepare(`SELECT h.id,h.at FROM idea_revisions h
    JOIN ideas i ON i.id=h.idea_id WHERE i.rowid <= (SELECT rowid FROM ideas WHERE id=?)
    ORDER BY h.rowid DESC LIMIT 1`).bind(anchor));
  const [rows,count,history]=await db.batch(statements);
  const revision=history ? await hash([anchor,history.results[0]??null]) : undefined;
  if (window.raw && revision!==window.revision) return {stale:true};
  // A previously public anchor can be withdrawn by the integrity check.
  if (after && !count.results[0].total) return {stale:true};
  const result=pageRows(rows.results,page,map);
  const last=rows.results[page.size-1];
  return {...result,total:count.results[0].total,snapshot:window.raw??archiveToken({kind,anchor,at:window.at,revision}),
    nextCursor:result.hasNext?archiveToken({kind,at:last.cursor_at,id:last.cursor_id}):null};
}

function workspacePeriod(f, params, column, asOf) {
  const raw=params.get("period");
  if (!raw) return;
  const days=Number(raw);
  if (!["7","30","90"].includes(raw)) fail("보관함 기간이 올바르지 않습니다.");
  f.add(`${column} >= ?`,new Date(Date.parse(asOf)-days*dayMs).toISOString());
}

export {archiveRows, archiveWindow, workspacePeriod};
