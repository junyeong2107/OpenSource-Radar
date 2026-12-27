import {hash, object} from "../core/serialization.js";
import {fail} from "../core/http.js";
import {list} from "../core/validation.js";
import {rowData} from "./query.js";
import {validReportRow} from "../reports/publication.js";

const tables = {
  projects: ["id", "github_id", "repo", "updated_at", "data"],
  project_aliases: ["repo", "project_id"],
  project_revisions: ["id", "project_id", "at", "data"],
  growth: ["project_id", "at", "stars", "forks"],
  evaluations: ["id", "project_id", "at", "data"],
  reports: ["id", "published_at", "data"],
  report_projects: ["report_id", "project_id"],
  ideas: ["id", "updated_at", "data"],
  idea_revisions: ["id", "idea_id", "at", "data"],
  relations: ["project_id", "related_id", "data"],
  relation_revisions: ["id", "project_id", "related_id", "at", "data"],
  runs: ["id", "at", "data"],
  writes: ["id", "hash", "at"],
};

async function backup(db) {
  const sets = await db.batch(Object.entries(tables).map(([table,cols]) => db.prepare(
    "SELECT " + cols.join(",") + " FROM " + table + " ORDER BY " + cols.join(","))));
  const data = Object.fromEntries(Object.keys(tables).map((t,i) => [t,sets[i].results]));
  return {format:"opensource-radar-backup",schemaVersion:1,createdAt:new Date().toISOString(),tables:data,checksum:await hash(data)};
}
async function databaseOverview(db) {
  const names=Object.keys(tables);
  const results=await db.batch([
    ...names.map(name=>db.prepare("SELECT count(*) AS count FROM "+name)),
    db.prepare("SELECT version FROM radar_state WHERE id=1"),
    db.prepare("SELECT max(at) AS at FROM writes"),
  ]);
  const state=results[names.length].results[0];
  return {checkedAt:new Date().toISOString(),version:state?.version??null,
    lastWriteAt:results[names.length+1].results[0].at,
    tables:names.map((name,i)=>({name,count:results[i].results[0].count}))};
}
async function restore(db, bundle, {local=false}={}) {
  if (bundle?.format !== "opensource-radar-backup" || bundle.schemaVersion !== 1 || !object(bundle.tables)
    || Object.keys(bundle.tables).length !== Object.keys(tables).length) fail("지원하는 백업 파일을 선택해 주세요.");
  if (bundle.checksum !== await hash(bundle.tables)) fail("백업의 무결성 확인에 실패했습니다.");
  const statements = [db.prepare("UPDATE radar_state SET version=CASE WHEN version=0 THEN 1 ELSE -1 END WHERE id=1")];
  const size = new TextEncoder();
  for (const [table,cols] of Object.entries(tables)) {
    let chunk = [], bytes = 2;
    const flush = () => {
      if (!chunk.length) return;
      const values = cols.map((_,i) => "json_extract(value,'$[" + i + "]')");
      statements.push(db.prepare("INSERT INTO " + table + "(" + cols.join(",") + ") SELECT " + values.join(",") + " FROM json_each(?)").bind(JSON.stringify(chunk)));
      chunk = []; bytes = 2;
    };
    for (const row of list(bundle.tables[table],"백업의 " + table,local?Number.MAX_SAFE_INTEGER:50000)) {
      if (!object(row) || Object.keys(row).length !== cols.length || !cols.every(col => Object.hasOwn(row,col))) fail("백업 행의 형식이 올바르지 않습니다.");
      const values = cols.map(col => row[col]);
      if (!values.every(v => v === null || typeof v === "string" || Number.isSafeInteger(v))) fail("백업 값의 형식이 올바르지 않습니다.");
      const length = size.encode(JSON.stringify(values)).length + 1;
      if (length > 750000) fail("백업 행이 너무 큽니다.",413);
      if (bytes + length >= 750000) flush();
      chunk.push(values); bytes += length;
    }
    flush();
  }
  if (!local && statements.length > 94) fail("이 백업 파일은 사이트의 한 번 복구 용량을 초과했습니다.",413);
  try { await db.batch(statements); }
  catch {
    const status = await db.prepare("SELECT version FROM radar_state WHERE id=1").first();
    if (status.version > 0) fail("복구는 데이터가 없는 초기 저장소에서만 가능합니다.",409);
    fail("백업을 복구할 수 없습니다. 저장된 자료를 확인해 주세요.",422);
  }
  return {restored:true, counts:Object.fromEntries(Object.entries(bundle.tables).map(([k,v]) => [k,v.length]))};
}

function growthBaseline(metric) {
  const observedAt = `coalesce(json_extract(p.data, '$.${metric}At'), json_extract(p.data, '$.metricsAt'))`;
  return `(SELECT ${metric} FROM growth
    WHERE project_id=p.id AND ${metric} IS NOT NULL
      AND ${observedAt} BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 hours')
                          AND strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND at BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ',${observedAt},period.age,period.lag)
                 AND strftime('%Y-%m-%dT%H:%M:%fZ',${observedAt},period.age)
    ORDER BY at DESC LIMIT 1) AS ${metric}`;
}
async function state(db) {
  const periods = [[1, 2], [7, 12], [30, 24]];
  const statements = [
    "SELECT data,updated_at FROM projects ORDER BY updated_at DESC,id",
    `SELECT json_remove(r.data, '$.body') AS data,(SELECT json_group_array(l.project_id) FROM report_projects l WHERE l.report_id=r.id) AS project_ids FROM reports r WHERE ${validReportRow} ORDER BY r.published_at DESC,r.id`,
    "SELECT data FROM ideas ORDER BY updated_at DESC,id",
    "SELECT project_id,related_id,data FROM relations ORDER BY project_id,related_id",
    "SELECT data FROM runs ORDER BY at DESC,id",
    "SELECT max(at) AS updatedAt FROM writes",
  ];
  const baselineSql = `WITH period AS (SELECT ? AS age, ? AS lag)
    SELECT p.id AS project_id, ${growthBaseline("stars")}, ${growthBaseline("forks")} FROM projects p CROSS JOIN period`;
  const baselines = periods.map(([days, lag]) => db.prepare(baselineSql).bind(`-${days} days`, `-${lag} hours`));
  const [p,r,i,l,u,t,...metrics] = await db.batch([...statements.map(sql => db.prepare(sql)), ...baselines]);
  return {
    projects:p.results.map(r => ({...rowData(r),updatedAt:r.updated_at})),
    reports:r.results.map(r => { const {body,...report}=rowData(r); return {...report,projectIds:JSON.parse(r.project_ids)}; }),
    ideas:i.results.map(rowData),
    relations:l.results.map(r => ({...rowData(r),from:r.project_id,to:r.related_id})),
    runs:u.results.map(rowData),
    updatedAt:t.results[0].updatedAt,
    baselines:Object.fromEntries(metrics.map((s,i) => [periods[i][0],Object.fromEntries(s.results.map(x => [x.project_id,x]))])),
  };
}

export {backup, databaseOverview, restore, state};
