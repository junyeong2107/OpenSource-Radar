import {btn, dialog, keyValue, popup} from "../common/ui.js";
import {dateText, decimal, esc, fmt, gitUrl, urlFor} from "../common/format.js";
import {projectFields, reportLabels} from "../common/fields.js";
import {allPages, api} from "../core/api.js";
import {projectParams} from "../core/state.js";
import {exportRecords} from "/export.js";

const exportButtons=(disabled=false)=>`<div class="actions">${[["pdf","PDF"],["csv","CSV"],["xlsx","Excel"]].map(([value,label])=>
  btn(label,"do-export",`data-value="${value}"${disabled?" disabled":""}`)).join("")}</div><p class="muted">PDF는 인쇄 화면에서 PDF로 저장할 수 있습니다.</p><p data-error role="alert" class="warning"></p>`;
let exportMode, reportExportIds;
function openExport(mode,title) {
  exportMode=mode;
  reportExportIds=undefined;
  popup(title,exportButtons());
}
async function openReportsExport(displayedRoute) {
  const shown=new URL(displayedRoute,location.origin);
  const params=new URLSearchParams([...shown.searchParams].filter(([key])=>["reportFrom","reportTo","q","type"].includes(key)));
  const from=params.get("reportFrom"), to=params.get("reportTo");
  const range=from&&to?`${from} ~ ${to}`:from?`${from}부터`:to?`${to}까지`:"전체 기간";
  exportMode="reports";
  reportExportIds=undefined;
  popup("기간별 보고서 내보내기",keyValue([
    ["작성 기간 (한국 시각)",esc(range)],
    ["보고서 유형",esc(reportLabels[params.get("type")]??"전체 유형")],
    ["검색어",esc(params.get("q")?.trim()||"없음")],
    ["내보낼 자료",'<output data-report-export-count>건수 확인 중</output>'],
  ])+exportButtons(true));
  const count=dialog.querySelector("[data-report-export-count]");
  try {
    const previews=await allPages("/api/reports",params);
    if(!dialog.open||!count.isConnected)return;
    reportExportIds=[...new Set(previews.map(r=>r.id))];
    count.textContent=reportExportIds.length?`${fmt.format(reportExportIds.length)}건`:"0건 · 내보낼 자료 없음";
    for(const button of dialog.querySelectorAll('[data-action="do-export"]'))button.disabled=!reportExportIds.length;
  } catch(err) {
    if(dialog.open&&count.isConnected) {
      count.textContent="건수를 확인하지 못했습니다.";
      dialog.querySelector("[data-error]").textContent=err.message;
    }
  }
}
function printDocument(title,columns,rows,titleColumn) {
  document.querySelector(".print-only")?.remove();
  const print=document.createElement("main");
  print.className="print-only";
  print.innerHTML=`<h1>${esc(title)}</h1>${rows.map(row=>`<article><h2>${esc(row[titleColumn])}</h2>${row.map((value,i)=>value==null||value===""?"":`<div><strong>${esc(columns[i])}</strong><pre>${esc(value)}</pre></div>`).join("")}</article>`).join("")}`;
  document.body.append(print);
  window.addEventListener("afterprint",()=>print.remove(),{once:true});
  window.print();
}

async function exportProjectDetail(p) {
  const path="/api/projects/"+encodeURIComponent(p.id);
  const growth=[], reports=[];
  let moreGrowth=true, moreReports=true;
  for(let page=1;moreGrowth||moreReports;page++) {
    const detail=await api(path+"?growthPage="+page+"&reportsPage="+page);
    if(moreGrowth) growth.unshift(...detail.growth);
    if(moreReports) reports.push(...detail.reports);
    moreGrowth=detail.pages.growth.hasNext;
    moreReports=detail.pages.reports.hasNext;
  }
  return {growth,reports};
}
async function executeExport(type,trigger,activeDetail) {
  let title, columns, rows, titleColumn;
  if(exportMode==="project"||exportMode==="project-list"){
    const single=exportMode==="project";
    const params=single?null:projectParams(location.pathname);
    params?.set("full","1");
    const projects=single?[activeDetail.project]:await allPages("/api/projects",params);
    const detail=single?await exportProjectDetail(activeDetail.project):null;
    const growth=(detail?.growth??[]).map(g=>dateText(g.at)+" · Star "+decimal(g.stars)+" · Fork "+decimal(g.forks)).join("\n");
    const reports=(detail?.reports??[]).map(r=>r.title+" "+location.origin+urlFor("reports",r.id)).join("\n");
    title=single?projects[0].repo+" 프로젝트 보고서":"프로젝트 목록";
    columns=[...Object.values(projectFields),"원본 저장소","검증 출처","Star·Fork 기록","관련 보고서"];
    const keys=Object.keys(projectFields);
    titleColumn=keys.indexOf("repo");
    rows=projects.map(p=>[
      ...keys.map(k=>k.endsWith("At")&&p[k]?dateText(p[k]):p[k]),
      gitUrl(p),(p.sources??[]).map(s=>s.label+" "+s.url).join("\n"),growth,reports,
    ]);
  } else {
    const single=exportMode==="report";
    const items=[];
    if(single) {
      items.push(await api(urlFor("api/reports",activeDetail.id)));
    } else {
      const ids=reportExportIds??[];
      for(let i=0;i<ids.length;i+=6) {
        items.push(...await Promise.all(ids.slice(i,i+6).map(id=>api(urlFor("api/reports",id)))));
      }
    }
    title=single?items[0].title:"기간별 종합 보고서";
    columns=["고유 ID","작성 시각","종류","제목","요약","본문","관련 프로젝트","출처","상세 주소"];
    titleColumn=columns.indexOf("제목");
    rows=items.map(r=>[r.id,dateText(r.publishedAt),reportLabels[r.type],r.title,r.summary,r.body,r.linkedProjects.map(p=>p.repo).join(", "),
      r.sources.map(s=>s.label+" "+s.url).join("\n"),location.origin+urlFor("reports",r.id)]);
  }
  if(!dialog.open||!trigger.isConnected)return;
  if(!rows.length)throw new Error("내보낼 자료가 없습니다.");
  if(type==="pdf"){
    dialog.close();
    printDocument(title,columns,rows,titleColumn);
  } else exportRecords(title,[columns,...rows],type);
}

export {executeExport, openExport, openReportsExport};
