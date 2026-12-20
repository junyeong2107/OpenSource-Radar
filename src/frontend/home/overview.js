import {chart} from "../common/chart.js";
import {reportLabels, statusLabels} from "../common/fields.js";
import {decimal, esc, short} from "../common/format.js";
import {buttons, empty, linkRepo, linkReport, listRows, panel, pill, time} from "../common/ui.js";

const more = (url, text) => `<a class="overview-more" href="${url}">${text}<span aria-hidden="true"> ↗</span></a>`;
const trendMetric = (label, delta) => delta == null ? "" : `<span>${label} ${delta > 0 ? "+" : ""}${decimal(delta)}</span>`;

function categories(items, total) {
  if (!items.length) return empty("분류할 프로젝트가 없습니다.");
  return `<ul class="overview-bars">${items.map(({category,count})=>{
    const label=category || "미분류";
    return `<li><div>${category ? more("/search?category="+encodeURIComponent(category),esc(label)) : esc(label)}
      <span>${decimal(count)}개</span></div><meter class="overview-bar" min="0" max="${total}" value="${count}" aria-hidden="true"></meter></li>`;
  }).join("")}</ul>`;
}

function relations(items) {
  return listRows(items,r=>`<div class="overview-relation"><strong>${esc(r.title)}</strong>
    <div>${linkRepo({id:r.a,repo:r.aRepo})}<span aria-label="연결"> · </span>${linkRepo({id:r.b,repo:r.bRepo})}</div></div>`);
}

export function overview(data) {
  const {counts,days,discovery}=data;
  const labels=discovery.map(({at},i)=>days===1 ? `${String(i*3).padStart(2,"0")}시` : short.format(at));
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const metrics=[
    ["전체 프로젝트",counts.projects,"/#discovery","projects"],
    ["오늘 발견",counts.foundToday,"/search?foundFrom="+today+"&foundTo="+today,"found"],
    ["공개 보고서",counts.reports,"/reports","reports"],
    ["개발 아이디어",counts.ideas,"/ideas","ideas"],
  ];
  return `<div class="radar-overview">
    <header class="overview-head page-head">
      <div><h1>통합 대시보드</h1><p>오픈소스 발견부터 기술 분석, 보고서와 후속 아이디어까지.</p></div>
      <a class="button primary" href="/#discovery">프로젝트 탐색 <span aria-hidden="true">↗</span></a>
    </header>
    <div class="overview-metrics">${metrics.map(([label,value,url,kind])=>`<a href="${url}" data-metric="${kind}">
      <span>${label}</span><strong>${decimal(value)}</strong><span aria-hidden="true">↗</span></a>`).join("")}</div>
    <div class="overview-grid">
      <div class="overview-discovery">${panel("프로젝트 발견 추이",counts.projects ?
        chart([discovery.map(d=>d.value)],labels,["발견 프로젝트 수"]) : empty("등록된 프로젝트가 없습니다."),
        buttons([[1,"오늘"],[7,"7일"],[30,"30일"]],days,"overview-days"))}</div>
      <div class="overview-publications">${panel("최근 연구 보고서",listRows(data.reports,r=>`
        <div class="overview-report"><div>${pill(reportLabels[r.type]??"보고서")} ${time(r.publishedAt)}</div>
        ${linkReport(r)}${r.summary ? `<p>${esc(r.summary)}</p>` : ""}</div>`),more("/reports","전체 보고서"))}</div>
      ${panel("기술 분야 분포",categories(data.categories,counts.projects),more("/search","필터 열기"))}
      ${panel("우선 검토",listRows(data.priority,p=>linkRepo(p)+pill(p.score==null?"평가 대기":decimal(p.score)+"점")),more("/search?priority=1&sort=score","검토 목록"))}
      ${panel("최근 24시간 급상승",data.trending.length ? listRows(data.trending,p=>linkRepo(p)+
        `<div class="overview-trend">${trendMetric("Star",p.starDelta)}${trendMetric("Fork",p.forkDelta)}</div>`) :
        empty("증가가 확인된 최신 관측값이 없습니다."),more("/trending","순위 보기"))}
      ${panel("주요 기술 연결",relations(data.relations),more("/#research","연결 연구"))}
      ${panel("최근 연구 결과",listRows(data.ideas,i=>`<a href="/ideas?q=${encodeURIComponent(i.title)}">${esc(i.title)}</a>
        ${pill(statusLabels[i.status]??"미분류")}`),more("/ideas","아이디어 보관함"))}
    </div>
  </div>`;
}
