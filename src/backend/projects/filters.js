import {all, conditionSet, json, localDateConditions, searchIn, searchTerms} from "../database/query.js";
import {fail} from "../core/http.js";

const projectTextFields = ["category","language","license","difficulty","verification","feature"];
const numericFilters = {
  minStars:["stars",">="],maxStars:["stars","<="],minForks:["forks",">="],maxForks:["forks","<="],
  score:["score",">="],applicationScore:["applicationScore",">="],monetizationScore:["monetizationScore",">="],
};

const projectWords = "(SELECT group_concat(value,' ') FROM json_each(p.data) WHERE type='text')";
function projectConditions(params,{includeText=true, includeReportDates=true}={}) {
  const f=conditionSet();
  const text=params.get("q")?.trim();
  if (includeText && text) f.add(searchIn(projectWords),searchTerms(text));
  for (const key of projectTextFields) {
    const value=params.get(key)?.trim();
    if (value) f.add(searchIn(json(key==="feature"?"summary":key)),searchTerms(value));
  }
  for (const [key,[column,op]] of Object.entries(numericFilters)) {
    const value=params.get(key);
    if (!value) continue;
    if (!Number.isFinite(Number(value))) fail("검색 수치가 올바르지 않습니다.");
    f.add(`${json(column)} ${op} ?`,Number(value));
  }
  localDateConditions(f,params,"public",json("firstPublicAt"));
  localDateConditions(f,params,"found",json("discoveredAt"));
  if (params.get("priority")==="1") f.add(`${json("priority")}=1`);
  const watch=params.get("watch");
  if (watch) f.add("coalesce(json_extract(p.data,'$.watched'),0)=?",watch==="yes"?1:0);
  if (includeReportDates && (params.get("reportFrom") || params.get("reportTo"))) {
    const dates=conditionSet();
    localDateConditions(dates,params,"report","r.published_at");
    const dateFilter=dates.where();
    f.add(`(p.id IN (SELECT l.project_id FROM public_reports r JOIN report_projects l ON l.report_id=r.id ${dateFilter})
      OR p.repo COLLATE NOCASE IN (SELECT n.value FROM public_reports r
        CROSS JOIN json_each(r.data,'$.projects') n ${dateFilter}))`,...dates.args,...dates.args);
    f.usesPublicReports=true;
  }
  return f;
}

async function projectNames(db, ids, research=false) {
  if (!ids.length) return [];
  const fields=["coreTechnologies","algorithms","modules","applications","developmentPlan","verification"];
  const extra=research ? "," + fields.map(key=>`substr(${json(key)},1,440) AS ${key}`).join(",") : "";
  return all(db,`SELECT id,repo${extra} FROM projects p WHERE id IN (SELECT value FROM json_each(?))`,JSON.stringify([...new Set(ids)]));
}

export {projectConditions, projectNames, projectWords};
