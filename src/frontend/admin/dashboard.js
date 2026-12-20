import {dateText, decimal, esc, short, urlFor} from "../common/format.js";
import {chart, trendCell} from "../common/chart.js";
import {btn, buttons, header, keyValue, linkRepo, linkReport, listRows, pagination, panel, pill, time} from "../common/ui.js";
import {publicationLabels, reportLabels, restoreLimitLabel, runLabels, triggers} from "../common/fields.js";

function discoveryChart(data,days) {
  const labels=data.discovery.map(({at},i)=>days===1?String(i*3).padStart(2,"0")+"시":short.format(at));
  return chart([data.discovery.map(d=>d.value)],labels,["발견 프로젝트 수"]);
}
function dashboard(data,days) {
  const cards=[["전체 감시 프로젝트",data.projects],["오늘 발견",data.foundToday],
    ["24시간 Star·Fork 증가",data.increasing],["증가량 비교 자료 부족",data.insufficient],
    ["최우선 검토",data.priority],["오늘 응용 아이디어",data.applications],["오늘 수익화 아이디어",data.monetization]];
  const updated=data.updatedAt ? "마지막 갱신 " + dateText(data.updatedAt) : "갱신 기록 없음";
  return header("통합 대시보드","소유자용 운영 지표와 자료 등록 현황을 확인합니다.",pill("소유자 전용")+`<span class="meta">${updated}</span>`) +
    `<div class="stack"><div class="metrics">${cards.map(([name,count])=>`<dl class="metric"><dt>${name}</dt><dd>${decimal(count)}</dd></dl>`).join("")}</div>
    <div class="two">${panel("프로젝트 발견 추이",discoveryChart(data,days),buttons([[1,"일간"],[7,"주간"],[30,"월간"]],days,"chart-days"))}
    ${panel("최근 등록 보고서",listRows(data.reports,r=>linkReport(r)+pill(reportLabels[r.type])),`<a href="/reports">전체 보기</a>`)}</div>
    <div class="two pair">${panel("최근 24시간 증가 관측",listRows(data.increasingProjects,v=>linkRepo(v)+`<span>Star ${trendCell(v,"stars")} · Fork ${trendCell(v,"forks")}</span>`),`<a href="/trending">순위 보기</a>`)}
    ${panel("최우선 검토",listRows(data.priorityProjects,v=>linkRepo(v)+pill(v.score==null?"검토 대상":decimal(v.score)+"점")))}</div></div>`;
}

function operations(data) {
  const last=data.lastRun, success=data.lastSuccess;
  const current=last ? runLabels[last.status] : "미연동";
  const rows=items=>listRows(items,r=>`<div class="wrap"><strong class="run-state" data-state="${esc(r.status)}">${esc(runLabels[r.status])}</strong> · ${time(r.at)}<p class="prose">${esc(r.message)}</p>
  <p>${esc(triggers[r.trigger]??triggers.unknown)} · 게시 ${esc(publicationLabels[r.publication]??"미확인")}</p>
  ${r.schedulerRunId?`<p>예약 실행 ID ${esc(r.schedulerRunId)}</p>`:""}
  ${r.scheduledFor||r.startedAt||r.completedAt?`<p>예정 ${time(r.scheduledFor)} · 시작 ${time(r.startedAt)} · 종료 ${time(r.completedAt)}</p>`:""}
  ${r.reportIds?.length?`<p>${r.reportIds.map(id=>`<a href="${urlFor("reports",id)}">${esc(id)}</a>`).join(" · ")}</p>`:""}
  ${r.gapStart||r.gapEnd?`<p>누락 기간 ${time(r.gapStart)} ~ ${time(r.gapEnd)}</p>`:""}</div><span class="muted">${esc(r.id)}</span>`);
  return header("자동화 운영 현황","연결된 감시 작업이 실행 기록을 등록하면 여기에 표시됩니다.",pill(current))+
    `<div class="stack"><div class="two pair">${panel("최근 실행 상태",keyValue([["마지막 실행",time(last?.at)],["마지막 정상 실행",time(success?.at)],["다음 예정 실행",time(last?.nextAt)],["신규 등록 프로젝트",last?decimal(last.newCount):"—"],["데이터 갱신 상태",esc(last?.dataStatus||"미연동")],["마지막 데이터 저장",time(data.updatedAt)]]))}
    ${panel("연동 및 데이터 복구",`<div class="actions"><a class="button" href="/integration.md" target="_blank" rel="noopener">연동 안내</a><a class="button" href="/api/backup" download>데이터 백업</a>${btn("초기 저장소 복구","restore")}</div>
    <p>백업 다운로드는 전체 데이터를 담습니다. 웹 복구는 데이터가 없는 초기 저장소에 한해 ${restoreLimitLabel} 이하의 원본 JSON을 받습니다.</p>
    <p>한도를 넘거나 복구가 거부되면 파일을 수정하거나 나누지 말고 원본을 보관한 뒤 관리자에게 별도 복구를 요청하세요.</p>`)}
    </div>${panel("오류·누락·중단 및 재개",rows(data.issues.items)+pagination(data.issues,"issuePage"))}${panel("전체 실행 기록",rows(data.runs.items)+pagination(data.runs))}</div>`;
}
function databasePage(data) {
  const {checkedAt,lastWriteAt,version,tables}=data;
  const rows=tables.map(({name,count})=>`<tr><th scope="row"><code>${esc(name)}</code></th><td>${decimal(count)}</td><td>${count ? "자료 있음" : "비어 있음"}</td></tr>`).join("");
  return header("DB 관리","운영 저장 상태를 확인하고 전체 백업을 내려받습니다.",
    '<a class="button" href="/api/backup" download>전체 백업 다운로드</a>')+
    `<div class="stack"><div class="metrics db-state">${[
      ["백업 대상 테이블",decimal(tables.length)],["총 저장 행",decimal(tables.reduce((total,row)=>total+row.count,0))],
      ["데이터가 있는 테이블",decimal(tables.filter(row=>row.count>0).length)],
    ].map(([label,value])=>`<dl class="metric"><dt>${label}</dt><dd>${value}</dd></dl>`).join("")}</div>
    ${panel("저장 상태",keyValue([
      ["연결","D1 · DB"],["저장 버전",decimal(version)],["마지막 저장",time(lastWriteAt)],["조회 시각",time(checkedAt)],
    ]))}
    <div class="two">${panel("백업 대상 테이블",`<div class="table-scroll"><table><thead><tr><th scope="col">테이블</th><th scope="col">행 수</th><th scope="col">저장 상태</th></tr></thead><tbody>${rows}</tbody></table></div>`)}
    ${panel("격리 복구 검증",`<p>백업에는 비공개 자료가 포함됩니다. 내려받은 원본 JSON을 로컬에서 검증하세요.</p>
    <pre class="prose">npm run build
npm run verify:backup -- "opensource-radar-backup.json"</pre>
    <p class="muted">임시 SQLite에서 SHA-256, 테이블별 복구 건수, 원본 일치 여부를 확인합니다.</p>
    <p>검증 결과를 이력에 남기려면 소유자 컴퓨터에서 아래 명령을 실행하세요.</p>
    <pre class="prose">npm run backup:history -- "opensource-radar-backup.json"</pre>`)}</div></div>`;
}

export {dashboard, databasePage, operations};
