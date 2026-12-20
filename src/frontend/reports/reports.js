import {btn, buttons, empty, field, header, keyValue, linkRepo, listRows, pagination, panel, pill, sourceList, time} from "../common/ui.js";
import {esc} from "../common/format.js";
import {renderFolder, reportType} from "/phase64-documents.js";
import {query} from "../core/state.js";
import {reportLabels} from "../common/fields.js";

function reportView(r) {
  return header(r.title,"",`<a href="/reports">보고서 보관함</a>`+btn("내보내기","export-report"))+
  `<div class="report-spread">
    <section class="panel report-sheet" aria-labelledby="report-body">
      <div class="panel-head"><h2 id="report-body">상세 보고서</h2><span class="report-type">${esc(reportType(r))}</span></div>
      ${r.summary?`<p class="prose report-summary">${esc(r.summary)}</p>`:""}
      <article class="prose workspace-article">${esc(r.body||"등록된 상세 본문이 없습니다.")}</article>
    </section>
    <aside class="stack" aria-label="보고서 맥락">${panel("보고서 정보",keyValue([["작성 시각",time(r.publishedAt)],["분류",pill(reportLabels[r.type])],["문서 ID",esc(r.id)]]))}
      ${panel("관련 프로젝트",listRows(r.linkedProjects,p=>linkRepo(p)))}${panel("검증 출처",sourceList(r.sources))}
    </aside>
  </div>`;
}


export {reportView};


function reportsPage(data) {
  const q=query(), type=q.get("type")??"";
  const reports=data.reports.items;
  return header("보고서 보관함","작성 시각과 고유 식별자로 모든 보고서를 찾을 수 있습니다.",btn("기간별 내보내기","export-reports")+btn("보고서 등록","new-report"))+
    `<div class="stack">${panel("보관 보고서",`<form data-form="report-filter"><div class="filters">${field("q","보고서 검색어",q.get("q")??"")}${field("reportFrom","작성 시작일",q.get("reportFrom")??"","date")}${field("reportTo","작성 종료일",q.get("reportTo")??"","date")}<div class="actions"><button class="primary">검색</button>${btn("초기화","clear-filters")}</div></div></form>
    ${reports.length?`<div class="workspace-folder-grid">${reports.map(r=>renderFolder(r)).join("")}</div>`:empty()}${pagination(data.reports)}</div>`,
    buttons([["","전체"],...Object.entries(reportLabels)],type,"report-type"))}</div>`;
}

export {reportsPage};
