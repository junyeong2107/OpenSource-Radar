import {fail} from "../core/http.js";
import {date} from "../core/validation.js";

const rowData = (r) => JSON.parse(r.data);
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;

function paging(params, key="page", defaultSize=25, maxSize=50) {
  const read = (key, fallback, max) => {
    const raw = params.get(key);
    if (raw === null) return fallback;
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > max) fail("페이지 지정이 올바르지 않습니다.");
    return Number(raw);
  };
  const size = read("limit",defaultSize,maxSize), page = read(key,1,100000);
  return {page,size,offset:(page-1)*size};
}
function pageRows(rows, page, map=rowData) {
  return {items:rows.slice(0,page.size).map(map),page:page.page,size:page.size,hasNext:rows.length>page.size};
}

const dayMs = 86400000;

const json = (key, alias="p") => `json_extract(${alias}.data,'$.${key}')`;

function conditionSet() {
  const clauses=[], args=[];
  return {
    args, add(sql,...values) { clauses.push(sql); args.push(...values); },
    where() { return clauses.length ? "WHERE "+clauses.join(" AND ") : ""; },
  };
}
function localDateConditions(filter, params, key, column) {
  for (const [suffix,operator] of [["From",">="],["To","<"]]) {
    const raw=params.get(key+suffix);
    if (!raw) continue;
    if (!/^\d{4}-\d\d-\d\d$/.test(raw)) fail("검색 날짜가 올바르지 않습니다.");
    const start=date(raw+"T00:00:00+09:00","검색");
    const cutoff=suffix==="To" ? new Date(Date.parse(start)+dayMs).toISOString() : start;
    filter.add(`${column} ${operator} ?`,cutoff);
  }
}
function searchIn(expression) {
  return `NOT EXISTS (SELECT 1 FROM json_each(?) term
    WHERE instr(lower(coalesce(${expression},'')), lower(term.value)) = 0)`;
}
const searchTerms = value => JSON.stringify(value.trim().split(/\s+/u));

function linkedSearch(filter, text, fields, linked, projectFilter, linkedFields) {
  const criteria=projectFilter.where().replace(/^WHERE /," AND ");
  if (criteria) filter.add(`EXISTS (SELECT 1 ${linked}${criteria})`,...projectFilter.args);
  if (text) {
    const terms=searchTerms(text);
    filter.add(`(${searchIn(fields)} OR EXISTS (SELECT 1 ${linked}${criteria} AND ${searchIn(linkedFields)}))`,
      terms,...projectFilter.args,terms);
  }
}

export {all, conditionSet, dayMs, json, linkedSearch, localDateConditions, pageRows, paging, rowData, searchIn, searchTerms};
