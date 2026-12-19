import {isOwner} from "../core/state.js";
import {btn, field, select} from "../common/ui.js";
import {esc} from "../common/format.js";

const watchChoices={"":"전체",yes:"관심",no:"일반"};
const searchFields=[
  ["q","프로젝트·보고서 검색어"],["category","기술 분야"],["feature","핵심 기능"],["language","언어"],["license","라이선스"],
  ["minStars","최소 Star","number"],["maxStars","최대 Star","number"],["minForks","최소 Fork","number"],["maxForks","최대 Fork","number"],
  ["score","최소 평가 점수","number"],["applicationScore","최소 응용 가능성","number"],["monetizationScore","최소 수익화 가능성","number"],
  ["difficulty","개발 난이도"],["verification","검증 수준"],
  ...(isOwner?[["watch","관심 프로젝트","select"]]:[]),
  ...[["공개","public"],["발견","found"],["보고서 작성","report"]].flatMap(([label,key])=>
    [[key+"From",label+" 시작일","date"],[key+"To",label+" 종료일","date"]]),
];
function filters(q,integrated) {
  const inputs=searchFields.map(([key,label,type])=>type==="select"
    ? select(key,label,watchChoices,q.get(key)??"")
    : field(key,label,q.get(key)??"",type,type==="number"?'min="0" step="any"':"")).join("");
  return `<form data-form="filters"><div class="filters">${inputs}</div><div class="actions"><button class="primary">필터 적용</button>${integrated?"":btn("초기화","clear-filters")}</div></form>`;
}
function searchConditions(q) {
  const conditions=searchFields.flatMap(([key,label])=>{
    const value=q.get(key)?.trim();
    return value ? [[key,`${key==="q"?"검색어":label} · ${key==="watch"?watchChoices[value]??value:value}`]] : [];
  });
  if(q.get("priority")==="1")conditions.push(["priority","최우선 검토"]);
  if(!conditions.length)return "";
  const chips=conditions.map(([key,label])=>`<button type="button" data-action="remove-search-condition" data-key="${key}" aria-label="${esc(label)} 해제">${esc(label)} <span aria-hidden="true">×</span></button>`).join("");
  return `<div class="search-conditions" role="group" aria-label="적용된 검색 조건">${chips}${btn("전체 초기화","reset-search-conditions")}</div>`;
}

export {filters, searchConditions};
