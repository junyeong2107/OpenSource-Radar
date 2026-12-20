import {all, pageRows, paging, rowData} from "../database/query.js";

async function summary(db) {
  const [{lastRun,...counts}]=await all(db,`SELECT
    (SELECT count(*) FROM projects) AS projects,
    (SELECT count(*) FROM reports) AS reports,
    (SELECT count(*) FROM ideas) AS ideas,
    (SELECT max(at) FROM writes) AS updatedAt,
    (SELECT data FROM runs ORDER BY at DESC,id DESC LIMIT 1) AS lastRun`);
  return {...counts,lastRun:lastRun ? JSON.parse(lastRun) : null};
}

async function runsPage(db, params) {
  const page=paging(params);
  const rows=await all(db,"SELECT data FROM runs ORDER BY at DESC,id DESC LIMIT ? OFFSET ?",page.size+1,page.offset);
  return pageRows(rows,page);
}

async function operationsData(db, params) {
  const issues=paging(params,"issuePage");
  const [overview,success,runs,incidents]=await Promise.all([
    summary(db),
    all(db,"SELECT data FROM runs WHERE json_extract(data,'$.status')='success' ORDER BY at DESC,id DESC LIMIT 1"),
    runsPage(db,params),
    all(db,`SELECT data FROM runs WHERE json_extract(data,'$.status') IN ('error','missed','paused','resumed')
      ORDER BY at DESC,id DESC LIMIT ? OFFSET ?`,issues.size+1,issues.offset),
  ]);
  return {...overview,lastSuccess:success[0]?rowData(success[0]):null,runs,issues:pageRows(incidents,issues)};
}

export {operationsData, runsPage, summary};
