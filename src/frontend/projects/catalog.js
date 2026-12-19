import {query} from "../core/state.js";
import {btn, buttons, empty, header, linkRepo, linkReport, listRows, pagination, panel, time} from "../common/ui.js";
import {decimal, esc} from "../common/format.js";
import {trendCell} from "../common/chart.js";
import {pages} from "../core/shell.js";
import {ideaList} from "../research/ideas.js";
import {filters, searchConditions} from "../archive/filters.js";

function table(items,ranking,selected) {
  const q=query();
  const headings=ranking ? [["repo","프로젝트"],["starDelta","Star 증가"],["forkDelta","Fork 증가"],["velocity","공개 후 Star/일"],["stars","현재 Star"],["public","공개일"]]
   : [["repo","프로젝트"],["category","기술 분야"],["language","언어"],["stars","Star"],["forks","Fork"],["score","평가"],["public","공개일"]];
  if (!items.length) return empty("조건에 맞는 프로젝트가 없습니다.");
  const rows=items.map(p=>{
    const name=linkRepo(p)+`<div class="muted">${esc(p.summary?.slice(0,105)??"")}</div>`;
    const cells=ranking ? [name,trendCell(p,"stars"),trendCell(p,"forks"),decimal(p.velocity),decimal(p.stars),time(p.firstPublicAt)]
      : [name,esc(p.category??"—"),esc(p.language??"—"),decimal(p.stars),decimal(p.forks),decimal(p.score),time(p.firstPublicAt)];
    return `<tr><td><input type="checkbox" data-compare="${esc(p.id)}" aria-label="${esc(p.repo)} 비교에 추가" ${selected.has(p.id)?"checked":""}></td>${cells.map(c=>`<td>${c}</td>`).join("")}</tr>`;
  }).join("");
  return `<div class="table-scroll"><table><thead><tr><th>비교</th>${headings.map(([k,label])=>`<th ${q.get("sort")===k?`aria-sort="${q.get("dir")==="asc"?"ascending":"descending"}"`:""}>${btn(label+(q.get("sort")===k?(q.get("dir")==="asc"?" ↑":" ↓"):""),"sort",`data-value="${k}"`)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
function projectList(path,data,selected) {
  const q=query();
  const integrated=path==="/search";
  const title=pages.flatMap(([,items])=>items).find(r=>r[0]===path)?.[1]??"통합 검색";
  const ranking=path==="/trending";
  const window=Number(q.get("days")??(ranking?1:7));
  const desc={"/new":"최초 공개일을 확인한 저장소입니다.","/trending":"현재 관측값과 기간 시작 이전의 가장 가까운 관측값을 비교합니다.","/underrated":"저평가 대상으로 지정한 프로젝트를 모았습니다.","/watchlist":"관심으로 등록한 프로젝트의 최신 갱신을 확인합니다."}[path]??"저장된 프로젝트와 검증 자료를 확인합니다.";
  const periods=path==="/new"?buttons([[1,"24시간"],[3,"3일"],[7,"7일"],[14,"14일"],[30,"30일"]],window,"days")
    : ranking?buttons([[1,"일간"],[7,"주간"],[30,"월간"]],window,"days"):"";
  const ideas=data.ideas?panel("관련 연구 아이디어",ideaList(data.ideas.items,data.names)+pagination(data.ideas,"ideaPage")):"";
  const relations=data.relations?panel("프로젝트 연결",listRows(data.relations.items,r=>`<div><strong>${esc(r.title)}</strong><p>${linkRepo(data.names.get(r.from))} · ${linkRepo(data.names.get(r.to))}</p><p class="prose">${esc(r.body)}</p></div>`)+pagination(data.relations,"relationPage")):"";
  const searchReports=data.reports?panel("일치하는 보고서",listRows(data.reports.items,r=>linkReport(r)+time(r.publishedAt))+pagination(data.reports,"reportPage")):"";
  return header(title,desc,btn("비교 "+selected.size+"개","compare",'id="compare-count"')+btn("내보내기","export-project-list"))+
    `<div class="stack">${panel("검색 및 필터",`${integrated?searchConditions(q):""}<details ${!integrated&&[...q.keys()].some(k=>!["days","sort","dir"].includes(k))?"open":""}><summary>조건 선택</summary>${filters(q,integrated)}</details>`)}
    ${panel("프로젝트 "+decimal(data.list.total)+"개",table(data.list.items,ranking,selected)+pagination(data.list),periods)}${relations}${ideas}${searchReports}</div>`;
}

export {projectList};
