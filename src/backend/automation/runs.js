import {all, pageRows, paging, rowData} from "../database/query.js";

async function summary(db) {
  const [counts,last] = await db.batch([
    db.prepare("SELECT (SELECT count(*) FROM projects) AS projects, (SELECT count(*) FROM reports) AS reports, (SELECT count(*) FROM ideas) AS ideas, (SELECT max(at) FROM writes) AS updatedAt"),
    db.prepare("SELECT data FROM runs ORDER BY at DESC,id DESC LIMIT 1"),
  ]);
  return {...counts.results[0],lastRun:last.results[0] ? rowData(last.results[0]) : null};
}

async function operationsData(db, params) {
  const page=paging(params), issues=paging(params,"issuePage");
  const [overview,success,runs,incidents]=await Promise.all([
    summary(db),
    all(db,"SELECT data FROM runs WHERE json_extract(data,'$.status')='success' ORDER BY at DESC,id DESC LIMIT 1"),
    all(db,"SELECT data FROM runs ORDER BY at DESC,id DESC LIMIT ? OFFSET ?",page.size+1,page.offset),
    all(db,`SELECT data FROM runs WHERE json_extract(data,'$.status') IN ('error','missed','paused','resumed')
      ORDER BY at DESC,id DESC LIMIT ? OFFSET ?`,issues.size+1,issues.offset),
  ]);
  return {...overview,lastSuccess:success[0]?rowData(success[0]):null,runs:pageRows(runs,page),issues:pageRows(incidents,issues)};
}

export {operationsData, summary};
