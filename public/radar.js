import {exportRecords} from "/export.js";
import {createScrollMemory, routeKey} from "/phase64-navigation.js";

const isOwner=document.documentElement.hasAttribute("data-radar-owner");
import { renderFolder, reportType } from "/phase64-documents.js";

const ownerViews=new Set(["/dashboard","/database","/operations","/watchlist"]);
const ownerActions=new Set(["create","new-project","edit-project","edit-evaluation","new-report","new-idea","edit-idea","new-relation","toggle-watch","idea-history","restore"]);

const pages = [
  ["현황",[["/dashboard","통합 대시보드","grid"],["/new","신규 오픈소스","add"],["/trending","인기 급상승 오픈소스","trend"],["/underrated","저평가 오픈소스","diamond"]]],
  ["분석 연구",[["/technical","기술 심층 분석","code"],["/applications","오픈소스 응용 연구","branch"],["/combinations","오픈소스 결합 연구","link"],["/monetization","수익화 연구","coin"]]],
  ["보관 및 운영",[["/ideas","개발 아이디어 보관함","box"],["/watchlist","관심 프로젝트","star"],["/reports","보고서 보관함","paper"],["/operations","자동화 운영 현황","clock"],["/database","DB 관리","box"]]],
];
const icons={grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",add:"M12 4v16 M4 12h16",trend:"m3 17 6-6 4 4 8-9 M15 6h6v6",diamond:"m12 2 9 10-9 10L3 12Z",code:"m8 6-6 6 6 6m8-12 6 6-6 6",branch:"M6 4v16m12-14v4a4 4 0 0 1-4 4H6",link:"m9 15 6-6m-5-2 2-2a4 4 0 0 1 6 6l-2 2m-2 4-2 2a4 4 0 0 1-6-6l2-2",coin:"M12 2v20m5-16H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H7",box:"M3 8h18v13H3z M3 8l3-5h12l3 5m-11 4h4",star:"m12 3 2.7 5.9 6.3.8-4.6 4.5 1 6.3-5.4-3-5.4 3 1-6.3L3 9.7l6.3-.8Z",paper:"M5 3h10l4 4v14H5z M8 12h8m-8 4h8",clock:"M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4v5l4 2"};
const reportLabels={daily:"일간",weekly:"주간",monthly:"월간",urgent:"긴급",deep:"심층 기술 분석"};
const ideaLabels={application:"응용",combination:"결합",monetization:"수익화",development:"개발"};
const statusLabels={pending:"검토 대기",review:"검토 중",candidate:"개발 후보",building:"개발 진행",hold:"보류",excluded:"제외"};
const evaluationLabels={technical:"기술적 가치",growth:"신규성·성장",application:"응용",monetization:"수익화",soloFit:"1인 개발 적합성",differentiation:"차별화",licenseMaintenance:"라이선스·유지보수"};
const evaluationWeights={technical:15,growth:15,application:15,monetization:20,soloFit:15,differentiation:10,licenseMaintenance:10};
const evaluationStates={verified:"확인",estimated:"추정",unverified:"미확인"};
const restoreLimit=8_000_000;
const restoreLimitLabel="8 MB(8,000,000바이트)";
const triggers={scheduled:"정기 실행",manual:"수동 실행",unknown:"실행 유형 미확인"};
const publicationLabels={posted:"게시 완료",no_update:"신규 게시 없음",failed:"게시 실패",unknown:"미확인"};
const runLabels={success:"정상",error:"오류",missed:"누락",paused:"중단",resumed:"재개",waiting:"실행 대기"};
const basic={repo:"GitHub 저장소",githubId:"GitHub 저장소 ID",category:"기술 분야",language:"프로그래밍 언어",license:"라이선스",summary:"핵심 기능",firstPublicAt:"최초 공개일",discoveredAt:"발견일",stars:"Star",forks:"Fork",metricsAt:"측정 시각",score:"평가 점수",applicationScore:"응용 가능성 (0~100)",monetizationScore:"수익화 가능성 (0~100)",difficulty:"개발 난이도",verification:"검증 수준"};
const technical={technicalValue:"기술적 가치",coreTechnologies:"핵심 기술",codeStructure:"소스 코드 구조",algorithms:"주요 알고리즘",modules:"재사용 가능한 코드와 모듈",libraries:"외부 라이브러리",performance:"성능과 자원 사용량",security:"보안 및 라이선스 검증",scoreReason:"평가 근거"};
const research={applications:"응용 가능성",combinations:"결합 가능성",monetization:"수익화 방안",competition:"경쟁 프로젝트 및 서비스",developmentPlan:"개발 계획",marketDemand:"시장 수요",differentiation:"차별화 전략",developmentCost:"예상 개발 비용",operatingCost:"예상 운영 비용",revenueModel:"수익 모델",soloFit:"개인 개발 적합성",businessRisk:"사업적 위험",crossDomain:"다른 분야에서의 활용",algorithmReuse:"핵심 알고리즘 응용",featureExpansion:"기능 확장",optimization:"경량화 및 최적화",serviceImprovement:"기존 서비스 개선",productRedesign:"신제품 재설계",koreanMarket:"국내 시장 특화"};
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = new Intl.NumberFormat("ko-KR");
const dt = new Intl.DateTimeFormat("ko-KR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Seoul"});
const short = new Intl.DateTimeFormat("ko-KR",{month:"numeric",day:"numeric",timeZone:"Asia/Seoul"});
const dateText = v => v && Number.isFinite(Date.parse(v)) ? dt.format(new Date(v)) : "—";
const decimal = v => v == null ? "—" : fmt.format(Math.round(v*100)/100);
const time = v => v ? `<time datetime="${esc(v)}">${dateText(v)}</time>` : "—";
const pill = v => `<span class="badge">${esc(v)}</span>`;
const empty = (v="등록된 자료가 없습니다.") => `<p class="empty">${esc(v)}</p>`;
const btn = (name,action,extra="") => !isOwner && ownerActions.has(action) ? "" : `<button type="button" data-action="${action}" ${extra}>${esc(name)}</button>`;
const urlFor = (kind,id) => "/" + kind + "/" + encodeURIComponent(id);
const linkRepo = p => p ? `<a href="${urlFor("projects",p.id)}">${esc(p.repo)}</a>` : "—";
const linkReport = r => `<a href="${urlFor("reports",r.id)}">${esc(r.title)}</a>`;
const gitUrl = p => "https://github.com/" + p.repo.split("/").map(encodeURIComponent).join("/");
const external = (url,text) => {
  try { if (!["https:","http:"].includes(new URL(url).protocol)) return ""; } catch { return ""; }
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
};
const sourceList = list => list?.length ? `<ul class="rows">${list.map(s=>`<li>${external(s.url,s.label)}</li>`).join("")}</ul>` : empty("등록된 검증 출처가 없습니다.");
const textFields = (o, fields) => Object.entries(fields).filter(([k])=>o[k] !== undefined && o[k] !== null && o[k] !== "")
  .map(([k,label])=>`<div><h3>${esc(label)}</h3><p>${esc(o[k])}</p></div>`).join("");
const panel = (title,body,tools="") => `<section class="panel"><div class="panel-head"><h2>${esc(title)}</h2>${tools}</div>${body}</section>`;
const keyValue = rows => `<dl class="key-value">${rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const toQuery = q => q.toString() ? "?" + q.toString() : "";
const buttons = (options,selected,action) => `<div class="segment">${options.map(([v,label])=>btn(label,action,`data-value="${esc(v)}" aria-pressed="${String(v)===String(selected)}"`)).join("")}</div>`;
let data, activeDetail, routeSeq=0, selected=new Set(), days=7, noticeTimer, growthTimer;
const query = () => new URLSearchParams(location.search);
function project(id) { return data?.names.get(id); }
function listRows(rows,f) {
  return rows.length ? `<ul class="rows">${rows.map(x=>`<li>${f(x)}</li>`).join("")}</ul>` : empty();
}
function header(title,desc="",actions="") {
  return `<div class="page-head"><div><h1>${esc(title)}</h1>${desc ? `<p>${esc(desc)}</p>` : ""}</div>${actions ? `<div class="actions">${actions}</div>` : ""}</div>`;
}
function nav() {
  const path=location.pathname;
  const section=path.startsWith("/reports/")?"/reports":path;
  $("#navigation").innerHTML=pages.map(([group,items])=>`<div class="nav-group"><span class="nav-label">${group}</span>${items.filter(([url])=>isOwner||!ownerViews.has(url)).map(([url,label,icon])=>`<a class="nav-link" href="${url}" ${section===url ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[icon]}"></path></svg>${label}</a>`).join("")}</div>`).join("");
}
function trend(p,metric) {
  const point=p.growth?.[metric], now=Date.now();
  return point && Date.parse(point.observedAt)<=now && Date.parse(point.expiresAt)>=now ? point : null;
}
function trendCell(p,metric) {
  const point=trend(p,metric);
  return point ? `<span title="기준 ${dateText(point.baselineAt)} · 최신 ${dateText(point.observedAt)}">${signed(point.delta)}</span>
    <div class="muted">약 ${decimal(point.intervalMs/3600000)}시간 비교</div>` : '<span class="muted">관측 부족</span>';
}
const signed = n => n == null ? "—" : (n>0 ? "+" : "") + decimal(n);
function chart(series,labels,legend) {
  if (!labels.length || !series.some(s=>s.some(n=>n != null))) return empty("그래프를 그릴 관측값이 아직 없습니다.");
  const W=640,H=194,left=65,right=16,top=14,bottom=32;
  const max=series.reduce((max,s)=>s.reduce((m,n)=>n==null?m:Math.max(m,n),max),1);
  const spread=H-top-bottom;
  const x=i => left + (W-left-right)*(labels.length===1 ? .5 : i/(labels.length-1));
  const y=v => top + spread*(1-v/max);
  const ticks = Array.from({length:5},(_,i)=> {
    const v=max*i/4, pos=y(v);
    return `<line x1="${left}" y1="${pos}" x2="${W-right}" y2="${pos}"/><text x="${left-7}" y="${pos+4}" text-anchor="end">${decimal(v)}</text>`;
  }).join("");
  const stride=Math.max(1,Math.ceil(labels.length/7));
  const text=labels.map((v,i)=>i%stride===0 ? `<text x="${x(i)}" y="${H-8}" text-anchor="middle">${esc(v)}</text>` : "").join("");
  const lines=series.map((s,k)=>{
    const c=k ? "b":"a"; const segments=[]; let segment=[];
    s.forEach((v,i)=>{if(v==null){if(segment.length)segments.push(segment);segment=[];}else segment.push([i,v]);});
    if(segment.length)segments.push(segment);
    return segments.map(points=>`<polyline class="series-${c}" points="${points.map(([i,v])=>x(i)+","+y(v)).join(" ")}"/>\n${points.length<40 ? points.map(([i,v])=>`<circle class="point-${c}" cx="${x(i)}" cy="${y(v)}" r="3"><title>${esc(labels[i])} · ${esc(legend[k])} ${decimal(v)}</title></circle>`).join(""):""}`).join("");
  }).join("");
  return `<div class="chart-scroll"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(legend.join(", "))}">${ticks}${text}${lines}</svg></div><p class="muted">${legend.map((label,i)=>`<span class="${i?"positive":""}">${i?" · ":""}${esc(label)}</span>`).join("")}</p>`;
}
function discoveryChart() {
  const labels=data.discovery.map(({at},i)=>days===1?String(i*3).padStart(2,"0")+"시":short.format(at));
  return chart([data.discovery.map(d=>d.value)],labels,["발견 프로젝트 수"]);
}
function dashboard() {
  const cards=[["전체 감시 프로젝트",data.projects],["오늘 발견",data.foundToday],
    ["24시간 Star·Fork 증가",data.increasing],["증가량 비교 자료 부족",data.insufficient],
    ["최우선 검토",data.priority],["오늘 응용 아이디어",data.applications],["오늘 수익화 아이디어",data.monetization]];
  const updated=data.updatedAt ? "마지막 갱신 " + dateText(data.updatedAt) : "갱신 기록 없음";
  return header("통합 대시보드","프로젝트 발견, 기술 분석, 보고서 등록 현황을 확인합니다.",`<span class="meta">${updated}</span>`) +
    `<div class="stack"><div class="metrics">${cards.map(([name,count])=>`<dl class="metric"><dt>${name}</dt><dd>${decimal(count)}</dd></dl>`).join("")}</div>
    <div class="two">${panel("프로젝트 발견 추이",discoveryChart(),buttons([[1,"일간"],[7,"주간"],[30,"월간"]],days,"chart-days"))}
    ${panel("최근 등록 보고서",listRows(data.reports,r=>linkReport(r)+pill(reportLabels[r.type])),`<a href="/reports">전체 보기</a>`)}</div>
    <div class="two pair">${panel("최근 24시간 증가 관측",listRows(data.increasingProjects,v=>linkRepo(v)+`<span>Star ${trendCell(v,"stars")} · Fork ${trendCell(v,"forks")}</span>`),`<a href="/trending">순위 보기</a>`)}
    ${panel("최우선 검토",listRows(data.priorityProjects,v=>linkRepo(v)+pill(v.score==null?"검토 대상":decimal(v.score)+"점")))}</div></div>`;
}
const field=(name,label,value="",type="text",extra="")=>`<label class="field">${esc(label)}<input type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`;
const textarea=(name,label,value="",wide=true,extra="")=>`<label class="field ${wide?"wide":""}">${esc(label)}<textarea name="${name}" ${extra}>${esc(value)}</textarea></label>`;
const select=(name,label,options,value="",extra="")=>`<label class="field">${esc(label)}<select name="${name}" ${extra}>${Object.entries(options).map(([k,v])=>`<option value="${esc(k)}" ${k===String(value)?"selected":""}>${esc(v)}</option>`).join("")}</select></label>`;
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
function pagination(result,key="page") {
  if (!result || (result.page===1&&!result.hasNext)) return "";
  return `<div class="actions" aria-label="목록 페이지">
    ${result.page>1?btn("이전","page",`data-key="${key}" data-value="${result.page-1}"`):""}
    <span>${result.page}쪽</span>
    ${result.hasNext?btn("다음","page",`data-key="${key}" data-value="${result.page+1}"`):""}
  </div>`;
}
function table(items,ranking=false) {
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
function projectList(path) {
  const q=query();
  const integrated=path==="/search";
  const title=pages.flatMap(([,items])=>items).find(r=>r[0]===path)?.[1]??"통합 검색";
  const ranking=path==="/trending";
  const window=Number(q.get("days")??(ranking?1:7));
  const desc={"/new":"최초 공개일을 확인한 저장소입니다.","/trending":"현재 관측값과 기간 시작 이전의 가장 가까운 관측값을 비교합니다.","/underrated":"저평가 대상으로 지정한 프로젝트를 모았습니다.","/watchlist":"관심으로 등록한 프로젝트의 최신 갱신을 확인합니다."}[path]??"저장된 프로젝트와 검증 자료를 확인합니다.";
  const periods=path==="/new"?buttons([[1,"24시간"],[3,"3일"],[7,"7일"],[14,"14일"],[30,"30일"]],window,"days")
    : ranking?buttons([[1,"일간"],[7,"주간"],[30,"월간"]],window,"days"):"";
  const ideas=data.ideas?panel("관련 연구 아이디어",ideaList(data.ideas.items)+pagination(data.ideas,"ideaPage")):"";
  const relations=data.relations?panel("프로젝트 연결",listRows(data.relations.items,r=>`<div><strong>${esc(r.title)}</strong><p>${linkRepo(project(r.from))} · ${linkRepo(project(r.to))}</p><p class="prose">${esc(r.body)}</p></div>`)+pagination(data.relations,"relationPage")):"";
  const searchReports=data.reports?panel("일치하는 보고서",listRows(data.reports.items,r=>linkReport(r)+time(r.publishedAt))+pagination(data.reports,"reportPage")):"";
  return header(title,desc,btn("비교 "+selected.size+"개","compare",'id="compare-count"')+btn("내보내기","export-project-list"))+
    `<div class="stack">${panel("검색 및 필터",`${integrated?searchConditions(q):""}<details ${!integrated&&[...q.keys()].some(k=>!["days","sort","dir"].includes(k))?"open":""}><summary>조건 선택</summary>${filters(q,integrated)}</details>`)}
    ${panel("프로젝트 "+decimal(data.list.total)+"개",table(data.list.items,ranking)+pagination(data.list),periods)}${relations}${ideas}${searchReports}</div>`;
}
function ideaList(items) {
  return items.length ? `<div class="idea-list">${items.map(idea=>ideaCard(idea,true)).join("")}</div>` : empty();
}

function ideaCard(idea,showStatus=false) {
  const key=`data-id="${esc(idea.id)}"`;
  const projects=idea.projectIds.map(id=>project(id)).filter(Boolean);
  return `<article class="idea-card">
    <div class="idea-card-tags">${pill(ideaLabels[idea.type]??idea.type)}${showStatus?pill(statusLabels[idea.status]??idea.status):""}</div>
    <h3>${esc(idea.title)}</h3>
    <p class="prose">${esc(idea.body)}</p>
    ${projects.length?`<footer>${projects.map(linkRepo).join(" <span aria-hidden=\"true\">·</span> ")}</footer>`:""}
    ${isOwner?`<div class="actions">${btn("수정","edit-idea",key)}${btn("이력","idea-history",key)}</div>`:""}
  </article>`;
}

function ideaBoard(items,state) {
  const entries=Object.entries(statusLabels).filter(([key])=>!state||key===state);
  return `<div class="idea-board" role="region" aria-label="검토 상태별 칸반 보드" tabindex="0" ${state?"data-filtered":""}>
    ${entries.map(([key,label])=>{
      const list=items.filter(idea=>idea.status===key);
      return `<section class="idea-lane" aria-label="${esc(label)}">
        <h3><i data-state="${key}" aria-hidden="true"></i>${esc(label)}<span>${fmt.format(list.length)}</span></h3>
        <div>${list.length ? list.map(idea=>ideaCard(idea)).join("") : empty("이 페이지에 해당하는 아이디어가 없습니다.")}</div>
      </section>`;
    }).join("")}
  </div>`;
}

function ideasPage() {
  const q=query(), state=q.get("status")??"";
  const view=q.get("layout")==="list"?"list":"board";
  const search=`<form class="idea-search" data-form="idea-filter">
    ${field("q","아이디어 검색",q.get("q")??"","search")}
    ${select("type","연구 유형",{"":"전체 유형",...ideaLabels},q.get("type")??"")}
    <div class="actions"><button class="primary">검색</button>${btn("초기화","idea-clear")}</div>
  </form>`;
  const status=buttons([["","전체 상태"],...Object.entries(statusLabels)],state,"idea-status");
  const applied=`유형 · ${ideaLabels[q.get("type")]??"전체 유형"} / 상태 · ${statusLabels[state]??"전체 상태"}`;
  const toggle=buttons([["board","칸반 보드"],["list","목록"]],view,"idea-layout");
  const body=view==="board"?ideaBoard(data.ideas.items,state):ideaList(data.ideas.items);
  return header("개발 아이디어 보관함","아이디어별 검토 상태와 관련 프로젝트를 관리합니다.",btn("아이디어 등록","new-idea"))+
    panel("아이디어",search+`<div class="idea-status" role="group" aria-label="검토 상태 필터">${status}</div><p class="idea-applied muted">${esc(applied)}</p>`+body+pagination(data.ideas,"ideaPage"),toggle);
}
function reportsPage() {
  const q=query(), type=q.get("type")??"";
  const reports=data.reports.items;
  return header("보고서 보관함","작성 시각과 고유 식별자로 모든 보고서를 찾을 수 있습니다.",btn("기간별 내보내기","export-reports")+btn("보고서 등록","new-report"))+
    `<div class="stack">${panel("보관 보고서",`<form data-form="report-filter"><div class="filters">${field("q","보고서 검색어",q.get("q")??"")}${field("reportFrom","작성 시작일",q.get("reportFrom")??"","date")}${field("reportTo","작성 종료일",q.get("reportTo")??"","date")}<div class="actions"><button class="primary">검색</button>${btn("초기화","clear-filters")}</div></div></form>
    ${reports.length?`<div class="workspace-folder-grid">${reports.map(r=>renderFolder(r)).join("")}</div>`:empty()}${pagination(data.reports)}</div>`,
    buttons([["","전체"],...Object.entries(reportLabels)],type,"report-type"))}</div>`;
}
function operations() {
  const last=data.lastRun, success=data.lastSuccess;
  const current=last ? runLabels[last.status] : "미연동";
  const rows=items=>listRows(items,r=>`<div class="wrap"><strong>${esc(runLabels[r.status])}</strong> · ${time(r.at)}<p class="prose">${esc(r.message)}</p>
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
function databasePage() {
  const {checkedAt,lastWriteAt,version,tables}=data;
  const rows=tables.map(({name,count})=>`<tr><th scope="row"><code>${esc(name)}</code></th><td>${decimal(count)}</td><td>${count ? "자료 있음" : "비어 있음"}</td></tr>`).join("");
  return header("DB 관리","운영 저장 상태를 확인하고 전체 백업을 내려받습니다.",
    '<a class="button" href="/api/backup" download>전체 백업 다운로드</a>')+
    `<div class="stack">${panel("저장 상태",keyValue([
      ["연결","D1 · DB"],["저장 버전",decimal(version)],["마지막 저장",time(lastWriteAt)],["조회 시각",time(checkedAt)],
    ]))}
    ${panel("백업 대상 테이블",`<div class="table-scroll"><table><thead><tr><th scope="col">테이블</th><th scope="col">행 수</th><th scope="col">저장 상태</th></tr></thead><tbody>${rows}</tbody></table></div>`)}
    ${panel("격리 복구 검증",`<p>백업에는 비공개 자료가 포함됩니다. 내려받은 원본 JSON을 로컬에서 검증하세요.</p>
    <pre class="prose">npm run build
npm run verify:backup -- "opensource-radar-backup.json"</pre>
    <p class="muted">임시 SQLite에서 SHA-256, 테이블별 복구 건수, 원본 일치 여부를 확인합니다.</p>
    <p>검증 결과를 이력에 남기려면 소유자 컴퓨터에서 아래 명령을 실행하세요.</p>
    <pre class="prose">npm run backup:history -- "opensource-radar-backup.json"</pre>`)}</div>`;
}
function displayValue(k,v) {
  if(v===undefined||v===null||v==="")return "—";
  if(k.endsWith("At"))return time(v);
  if(typeof v==="number")return decimal(v);
  if(typeof v==="boolean")return v?"예":"아니요";
  if(Array.isArray(v))return esc(v.map(x=>x.url??String(x)).join("\n"));
  return esc(v);
}
function evaluationView(value) {
  if(!value?.items)return "";
  return keyValue([["등급",esc(value.grade??"판정 보류")],...Object.entries(value.items).map(([key,item])=>[
    evaluationLabels[key],`<span>${esc(evaluationStates[item.status])} · ${decimal(item.score)}</span><div class="prose">${esc(item.reason)}</div>`,
  ])]);
}
function projectView(detail) {
  const p=detail.project;
  const related=detail.relations;
  const details=Object.entries(basic).filter(([k])=>k!=="repo"&&k!=="summary").map(([k,label])=>[label,displayValue(k,p[k])]);
  const scoreIndex=details.findIndex(([label])=>label===basic.score);
  const classification=[p.priority&&"최우선 검토",p.underrated&&"저평가 지정"].filter(Boolean).join(" · ");
  details.splice(scoreIndex+1,0,["탐색 분류",esc(classification||"별도 지정 없음")],
    ["평가 근거",p.scoreReason? `<span class="prose">${esc(p.scoreReason)}</span>` : p.evaluation?"아래 항목별 평가에서 확인할 수 있습니다.":"등록된 평가 근거가 없습니다."]);
  const observations=detail.growth;
  const history=detail.history.map((r,i)=>{
    const previous=detail.history[i+1]?.data??detail.previousRevision??{};
    const keys=Object.keys({...basic,...technical,...research,watched:"",priority:"",underrated:"",sources:""}).filter(k=>JSON.stringify(r.data[k])!==JSON.stringify(previous[k]));
    const labels={...basic,...technical,...research,watched:"관심 프로젝트",priority:"최우선 검토",underrated:"저평가 표시",sources:"검증 출처"};
    return `<details><summary>${dateText(r.at)} · ${keys.length?keys.map(k=>labels[k]).join(", "):"프로젝트 정보"}</summary>${keyValue(keys.map(k=>[labels[k],`<div class="prose">${displayValue(k,previous[k])} ⇒ ${displayValue(k,r.data[k])}</div>`]))}</details>`;
  }).join("");
  return header(p.repo,p.summary??"",external(gitUrl(p),"GitHub 원본 저장소")+btn(p.watched?"관심 해제":"관심 등록","toggle-watch")+btn("정보 수정","edit-project")+btn("내보내기","export-project"))+
    `<div class="stack"><div class="two pair">${panel("프로젝트 정보",keyValue(details))}
    ${panel("Star · Fork 변화",chart([observations.map(v=>v.stars),observations.map(v=>v.forks)],observations.map(v=>short.format(new Date(v.at))),["Star","Fork"])+
    (observations.length?`<details><summary>측정 기록 ${observations.length}개</summary><div class="table-scroll"><table><thead><tr><th>측정 시각</th><th>Star</th><th>Fork</th></tr></thead><tbody>${observations.slice().reverse().map(o=>`<tr><td>${time(o.at)}</td><td>${decimal(o.stars)}</td><td>${decimal(o.forks)}</td></tr>`).join("")}</tbody></table></div></details>`:"")+pagination(detail.pages.growth,"growthPage"))}</div>
    <div class="two pair">${panel("기술 심층 분석",`<div class="prose">${textFields({...p,scoreReason:undefined},technical)||empty()}</div>`)}
    ${panel("응용·결합·수익화 연구",`<div class="prose">${textFields(p,research)||empty()}</div>`)}</div>
    <div class="two pair">${panel("관련 프로젝트",listRows(related,r=>`<div>${linkRepo(project(r.from===p.id?r.to:r.from))}<p>${esc(r.title)}</p><p class="prose">${esc(r.body)}</p></div>`)+pagination(detail.pages.options,"optionsPage")+
    detail.relationHistory.map(r=>`<details><summary>${dateText(r.at)} · ${esc(r.data.title)}</summary><p class="prose">${esc(r.data.body)}</p></details>`).join("")+pagination(detail.pages.relationHistory,"relationHistoryPage"),btn("결합 등록","new-relation"))}
    ${panel("관련 보고서",listRows(detail.reports,r=>linkReport(r)+time(r.publishedAt))+pagination(detail.pages.reports,"reportsPage"))}</div>
    <div class="two pair">${isOwner ? panel("분석 변경 이력",(history||empty())+pagination(detail.pages.history,"historyPage")) : ""}${panel("평가 이력",(detail.evaluations.map(r=>`<details><summary>${dateText(r.at)} · 평가 ${decimal(r.data.score)}</summary>${keyValue(Object.entries(r.data).filter(([k])=>k!=="evaluation").map(([k,v])=>[basic[k]??technical[k]??k,displayValue(k,v)]))}${evaluationView(r.data.evaluation)}</details>`).join("")||empty())+pagination(detail.pages.evaluations,"evaluationsPage"))}</div>
    ${p.evaluation||isOwner?panel("항목별 평가",evaluationView(p.evaluation)||empty("등록된 항목별 평가가 없습니다."),btn("항목별 평가 편집","edit-evaluation")):""}${panel("검증 출처",sourceList(p.sources))}</div>`;
}
function reportView(r) {
  return header(r.title,r.id,`<a href="/reports">보고서 보관함</a>`+btn("내보내기","export-report"))+
  `<div class="report-spread">
    <section class="panel report-sheet" aria-labelledby="report-body">
      <div class="panel-head"><h2 id="report-body">상세 보고서</h2><span class="report-type">${esc(reportType(r))}</span></div>
      ${r.summary?`<p class="prose report-summary">${esc(r.summary)}</p>`:""}
      <article class="prose workspace-article">${esc(r.body||"등록된 상세 본문이 없습니다.")}</article>
    </section>
    <div class="stack">${panel("보고서 정보",keyValue([["작성 시각",time(r.publishedAt)],["분류",pill(reportLabels[r.type])]]))}
      ${panel("관련 프로젝트",listRows(r.linkedProjects,p=>linkRepo(p)))}${panel("검증 출처",sourceList(r.sources))}
    </div>
  </div>`;
}
async function api(path,input,method="POST") {
  const response=await fetch(path,input===undefined?{}:{method,headers:{"content-type":"application/json"},
    body:input instanceof Blob?input:JSON.stringify(input)});
  const ct=response.headers.get("content-type")??"";
  if(!ct.includes("application/json"))throw new Error("데이터 저장소 응답을 읽을 수 없습니다. ChatGPT 로그인 상태를 확인해 주세요.");
  const payload=await response.json();
  if(!response.ok) throw new Error(payload.error??"데이터를 요청하지 못했습니다.");
  return payload;
}
const ideaViews={"/applications":"application","/combinations":"combination","/monetization":"monetization"};
function projectParams(path) {
  const params=query();
  params.set("view",path.slice(1));
  return params;
}
const pageContent=$("#content");
const scrollMemory=createScrollMemory();
let displayedRoute, navigate;
export function rememberContent() {
  if(displayedRoute)scrollMemory.save(displayedRoute,pageContent.scrollTop);
}
export function connectPageNavigation(handler) { navigate=handler; }
export function updatePageToolbar(path) {
  nav();
  $("#quick").value=path==="/search"?query().get("q")??"":"";
}

async function route({refresh=false, scrollTop=scrollMemory.read(routeKey()), presentPage=update=>update()}={}) {
  const seq=++routeSeq;
  const destination=routeKey();
  clearTimeout(growthTimer);
  const path=location.pathname, match=path.match(/^\/(projects|reports)\/([^/]+)$/);
  const params=query();
  pageContent.setAttribute("aria-busy","true");
  try {
    let next, detail, render;
    if(match) {
      detail=await api("/api/"+match[1]+"/"+match[2]+toQuery(params));
      next={projects:detail.projects??[]};
      render=()=>match[1]==="projects"?projectView(detail):reportView(detail);
    } else if(path==="/dashboard") {
      next=await api("/api/dashboard?days="+days);
      render=dashboard;
    } else if(path==="/ideas") {
      const ideaParams=new URLSearchParams(params);
      ideaParams.delete("layout");
      ideaParams.delete("create");
      next={ideas:await api("/api/ideas"+toQuery(ideaParams))};
      render=ideasPage;
    } else if(path==="/reports") {
      const reportViewParams=new URLSearchParams(params);
      reportViewParams.set("view","workspace");
      next={reports:await api("/api/reports"+toQuery(reportViewParams))};
      render=reportsPage;
    } else if(path==="/operations") {
      next=await api("/api/runs"+toQuery(params));
      render=operations;
    } else if(path==="/database") {
      next=await api("/api/database");
      render=databasePage;
    } else {
      const reportParams=new URLSearchParams(params);
      reportParams.set("view","search");
      reportParams.delete("page");
      if(params.has("reportPage")) reportParams.set("page",params.get("reportPage"));
      const ideaParams=new URLSearchParams(params);
      if(ideaViews[path]) ideaParams.set("type",ideaViews[path]);
      const [list,ideas,relations,reports]=await Promise.all([
        api("/api/projects"+toQuery(projectParams(path))),
        (ideaViews[path]||(path==="/search"&&params.get("q")?.trim()))?api("/api/ideas"+toQuery(ideaParams)):null,
        path==="/combinations"?api("/api/relations"+toQuery(params)):null,
        path==="/search"?api("/api/reports"+toQuery(reportParams)):null,
      ]);
      next={list,ideas,relations,reports};
      render=()=>projectList(path);
    }
    if(seq!==routeSeq||destination!==routeKey())return;
    next.names=new Map([...(Array.isArray(next.projects)?next.projects:[]),...(next.ideas?.projects??[]),...(next.relations?.projects??[])].map(p=>[p.id,p]));
    const position = refresh ? pageContent.scrollTop : scrollTop;
    await presentPage(() => {
      if(seq!==routeSeq||destination!==routeKey())return;
      data=next;
      activeDetail=detail;
      pageContent.innerHTML=render();
      pageContent.scrollTop=position;
      displayedRoute=destination;
    });
    if(seq!==routeSeq||destination!==routeKey())return;
    document.title=($("#content h1")?.textContent??"")+" · OpenSource Radar";
    if(path==="/ideas" && params.get("create")==="idea") {
      params.delete("create");
      history.replaceState(history.state,"",path+toQuery(params));
      displayedRoute=routeKey();
      if(isOwner)editIdea();
    }
    if(path==="/dashboard"||path==="/trending") {
      const items=next.increasingProjects??next.list?.items??[];
      const expirations=items.flatMap(p=>["stars","forks"].map(key=>Date.parse(p.growth?.[key]?.expiresAt))).filter(t=>t>=Date.now());
      const delay=Math.max(50,Math.min(60000,...expirations.map(t=>t-Date.now()+1)));
      growthTimer=setTimeout(()=>{if(!pageContent.hidden)route({refresh:true});},delay);
    }
  } catch(err) {
    if(seq!==routeSeq||destination!==routeKey())return;
    await presentPage(() => {
      if(seq!==routeSeq||destination!==routeKey())return;
      pageContent.innerHTML=header("자료를 불러올 수 없습니다.")+panel("요청 결과",`<p>${esc(err.message)}</p>`,btn("다시 시도","reload"));
    });
  } finally {
    if(seq===routeSeq) pageContent.removeAttribute("aria-busy");
  }
}
function go(url,{scroll=true, focus=false}={}) {
  navigate(url,{focus,scrollTop:scroll ? undefined : pageContent.scrollTop});
}
function alter(updates,{reset=true}={}) {
  const q=query();
  if(reset) for(const key of [...q.keys()]) if(key==="page"||key.endsWith("Page")) q.delete(key);
  for(const [k,v] of Object.entries(updates)) if(v)q.set(k,v);else q.delete(k);
  go(location.pathname+toQuery(q),{scroll:false});
}
const dialog=$("#dialog");
function popup(title,body) {
  $("#dialog-body").innerHTML=`<div class="panel-head"><h2 id="dialog-title">${esc(title)}</h2>${btn("닫기","close")}</div>${body}`;
  dialog.setAttribute("aria-labelledby","dialog-title");
  if(!dialog.open)dialog.showModal();
}
function form(kind,inner) {
  return `<form data-form="${kind}"><div class="form-grid">${inner}</div><p class="warning" role="alert" data-error></p><div class="actions"><button class="primary">저장</button></div></form>`;
}
const hidden=(k,v)=>`<input type="hidden" name="${k}" value="${esc(v)}">`;
const toLocal=v=>v?new Date(Date.parse(v)+9*3600000).toISOString().slice(0,16):"";
const toISO=v=>v?new Date(v+"+09:00").toISOString():null;
const valuesFrom=(f,k)=>String(f.get(k)??"").split(/[\n,]/).map(v=>v.trim()).filter(Boolean);
const sourceInput=v=>(v??[]).map(s=>s.label+" | "+s.url).join("\n");
const sourceValues=v=>String(v??"").split("\n").filter(s=>s.trim()).map(s=>{
  const sep=s.indexOf("|"); return sep===-1?{url:s.trim()}:{label:s.slice(0,sep).trim(),url:s.slice(sep+1).trim()};
});
function editProject(p={}) {
  const numeric=new Set(["stars","forks","score","applicationScore","monetizationScore"]);
  const dateKeys=new Set(["firstPublicAt","discoveredAt"]);
  const detailFields=Object.entries(basic).filter(([k])=>!["summary","metricsAt"].includes(k)).map(([k,label])=>{
    if(dateKeys.has(k))return field(k,label+" (한국 시각)",toLocal(p[k]),"datetime-local");
    if(numeric.has(k))return field(k,label,p[k]??"","number",`${k==="score"&&p.evaluation?"readonly":""} min="0" ${["stars","forks"].includes(k)?'step="1"':'step="any" max="100"'}`);
    const extra=k==="repo"?'required maxlength="140" placeholder="owner/repository"':k==="githubId"?'inputmode="numeric"':"";
    return field(k,label,p[k]??"","text",extra);
  }).join("");
  const flags={watched:"관심 프로젝트",priority:"최우선 검토",underrated:"저평가"};
  popup(p.id?"프로젝트 수정":"GitHub 프로젝트 등록",form("project",hidden("projectId",p.id??"")+detailFields+textarea("summary","핵심 기능",p.summary)+
    `<div class="actions wide">${Object.entries(flags).map(([k,l])=>`<label class="check"><input type="checkbox" name="${k}" ${p[k]?"checked":""}> ${l}</label>`).join("")}</div>
    <details class="wide"><summary>기술 분석 및 연구 입력</summary><div class="form-grid">${Object.entries({...technical,...research}).map(([k,l])=>textarea(k,l,p[k],false)).join("")}</div></details>`+
    textarea("sources","검증 출처 (한 줄에 이름 | URL)",sourceInput(p.sources))));
}
function editIdea(i={}) {
  popup(i.id?"아이디어 수정":"아이디어 등록",form("idea",hidden("id",i.id??"")+
    field("title","제목",i.title,"text","required")+select("type","분류",ideaLabels,i.type??"development")+
    select("status","검토 상태",statusLabels,i.status??"pending")+
    field("projects","관련 저장소 (쉼표로 구분)",i.projectIds?.map(id=>project(id)?.repo).filter(Boolean).join(", ")??"")+
    textarea("body","내용",i.body)));
}
function editEvaluation(project) {
  const entries=Object.entries(evaluationLabels).map(([key,label])=>{
    const item=project.evaluation?.items?.[key];
    const status=item?.status??"unverified";
    const rated=status!=="unverified";
    return `<fieldset class="panel wide evaluation-item" data-evaluation-item="${key}"><legend>${esc(label)}</legend>
      <div class="form-grid">
      ${select(key+"-status","검증 상태",evaluationStates,status)}
      ${field(key+"-score",`점수 (0–${evaluationWeights[key]})`,item?.score??"","number",
        `min="0" max="${evaluationWeights[key]}" step="1" ${rated?"required":"disabled"}`)}
      ${textarea(key+"-reason","평가 근거",item?.reason,true,`maxlength="6000" ${rated?"required":""}`)}
      </div></fieldset>`;
  }).join("");
  popup("항목별 평가 편집",form("evaluation",hidden("projectId",project.id)+hidden("repo",project.repo)+
    `<p class="wide">확인·추정에는 배점 범위의 정수 점수와 근거가 필요합니다. 모든 항목이 확인 상태일 때 총점과 등급을 계산합니다.</p>
    ${project.evaluation?"":'<p class="wide">항목별 평가 저장 후에는 기존 단일 총점 대신 항목별 확인 결과로 총점을 계산합니다.</p>'}${entries}`));
}
function newReport() {
  popup("보고서 등록",form("report",field("id","고유 식별자 (비워 두면 자동 생성)")+
    select("type","종류",reportLabels,"daily")+field("publishedAt","작성 시각 (한국 시각)",toLocal(new Date().toISOString()),"datetime-local","required")+
    field("title","제목","","text","required")+field("projects","등록된 관련 저장소 (쉼표로 구분)")+
    textarea("summary","요약")+textarea("body","상세 본문")+textarea("sources","출처 (한 줄에 이름 | URL)")));
}
function newRelation() {
  const p=activeDetail?.project;
  popup("프로젝트 결합 등록",form("relation",field("from","첫 저장소",p?.repo??"","text","required")+
    field("to","두 번째 저장소","","text","required")+field("title","제목","","text","required")+textarea("body","결합 내용")));
}
function notify(text) {
  $("#notice").textContent=text;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$("#notice").textContent="",4500);
}
async function save(payload,{redirect}={}) {
  await api("/api/write",{schemaVersion:1,requestId:crypto.randomUUID(),...payload});
  dialog.close();
  notify("저장했습니다.");
  if(redirect)go(await redirect());
  else await route();
}
function readProject(f) {
  const p=activeDetail?.project?.id===f.get("projectId")?activeDetail.project:{};
  const fields={...basic,...technical,...research};
  const result={repo:String(f.get("repo")).trim()};
  if(p.id)result.projectId=p.id;
  for (const k of Object.keys(fields)) {
    if(!f.has(k)||k==="repo")continue;
    const input=String(f.get(k)).trim();
    let value=input;
    if(["firstPublicAt","discoveredAt"].includes(k)) {
      if(input===toLocal(p[k]))continue;
      value=toISO(input);
    } else if(["stars","forks","score","applicationScore","monetizationScore"].includes(k)) {
      value=input?Number(input):null;
    }
    if(k==="githubId"&&(!value||value===p[k]))continue;
    if(value!==p[k]&&(value!==""&&value!==null||p[k]!=null))result[k]=value;
  }
  for(const k of ["watched","priority","underrated"]) {
    const value=f.has(k);
    if(value!==Boolean(p[k]))result[k]=value;
  }
  const entries=sourceValues(f.get("sources"));
  if(JSON.stringify(entries)!==JSON.stringify((p.sources??[]).map(({url,label})=>({label,url}))))result.sources=entries;
  return result;
}
document.addEventListener("submit",async e=>{
  const target=e.target;
  if(!(target instanceof HTMLFormElement))return;
  e.preventDefault();
  const f=new FormData(target), kind=target.dataset.form;
  const get=k=>String(f.get(k)??"").trim();
  if(target.id==="quick-search") {
    const q=new URLSearchParams(); if(get("q"))q.set("q",get("q"));
    go("/search"+toQuery(q)); return;
  }
  if(kind==="idea-filter") {
    alter({q:get("q"),type:get("type")}); return;
  }
  if(kind==="filters"||kind==="report-filter") {
    const q=new URLSearchParams();
    const current=query();
    for(const key of ["days","sort","dir","type","priority"])if(current.has(key))q.set(key,current.get(key));
    for(const [k,v] of f)if(v.trim())q.set(k,v.trim());
    go(location.pathname+toQuery(q),{scroll:false}); return;
  }
  const button=target.querySelector('button:not([type])'), error=target.querySelector("[data-error]");
  if(button)button.disabled=true;
  if(error)error.textContent="";
  try {
    if(kind==="project") {
      const p=readProject(f);
      const existing=get("projectId");
      await save({projects:[p]}, {redirect:async()=>urlFor("projects",existing||(await api("/api/projects?repo="+encodeURIComponent(p.repo))).items[0].id)});
    }
    if(kind==="evaluation") {
      if(!isOwner)return;
      const evaluationItems=Object.fromEntries(Object.keys(evaluationLabels).map(key=>{
        const status=get(key+"-status");
        const score=status==="unverified"?null:Number(get(key+"-score"));
        return [key,{status,score,reason:get(key+"-reason")}];
      }));
      await save({projects:[{repo:get("repo"),projectId:get("projectId"),evaluationItems}]});
    }
    if(kind==="idea")await save({ideas:[{id:get("id")||crypto.randomUUID(),title:get("title"),body:get("body"),type:get("type"),status:get("status"),projects:valuesFrom(f,"projects")}]});
    if(kind==="report"){
      const id=get("id")||"report-"+crypto.randomUUID();
      await save({reports:[{id,type:get("type"),publishedAt:toISO(get("publishedAt")),title:get("title"),summary:get("summary"),body:get("body"),projects:valuesFrom(f,"projects"),sources:sourceValues(f.get("sources"))}]},{redirect:()=>urlFor("reports",id)});
    }
    if(kind==="relation")await save({relations:[{from:get("from"),to:get("to"),title:get("title"),body:get("body")}]});
    if(kind==="restore"){
      const file=f.get("backup");
      if(!file?.size)throw new Error("비어 있지 않은 백업 JSON 파일을 선택해 주세요.");
      if(file.size>restoreLimit)throw new Error(`선택한 파일은 웹 복구 한도 ${restoreLimitLabel}를 넘습니다. 원본을 보관하고 관리자에게 별도 복구를 요청하세요.`);
      await api("/api/restore",file);
      dialog.close(); notify("백업 자료를 복구했습니다."); await route();
    }
  } catch(err){ if(error)error.textContent=err.message; else notify(err.message); }
  finally{if(button)button.disabled=false;}
});
async function compare() {
  const params=new URLSearchParams({full:"1"});
  for(const id of selected) params.append("id",id);
  const entries=selected.size>=2?(await api("/api/projects"+toQuery(params))).items:[];
  if(entries.length<2) return notify("비교할 프로젝트를 두 개 이상 선택해 주세요.");
  popup("프로젝트 비교",`<div class="table-scroll"><table><thead><tr><th>항목</th>${entries.map(p=>`<th>${linkRepo(p)}</th>`).join("")}</tr></thead><tbody>
    ${Object.entries({...basic,...technical,...research}).filter(([k])=>k!=="repo"&&entries.some(p=>p[k]!=null&&p[k]!=="")).map(([k,label])=>`<tr><th scope="row">${esc(label)}</th>${entries.map(p=>`<td class="prose">${displayValue(k,p[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
}
const exportButtons=(disabled=false)=>`<div class="actions">${[["pdf","PDF"],["csv","CSV"],["xlsx","Excel"]].map(([value,label])=>
  btn(label,"do-export",`data-value="${value}"${disabled?" disabled":""}`)).join("")}</div><p class="muted">PDF는 인쇄 화면에서 PDF로 저장할 수 있습니다.</p><p data-error role="alert" class="warning"></p>`;
let exportMode, reportExportIds;
function openExport(mode,title) {
  exportMode=mode;
  reportExportIds=undefined;
  popup(title,exportButtons());
}
async function openReportsExport() {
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
function printDocument(title,sections) {
  document.querySelector(".print-only")?.remove();
  const print=document.createElement("main");
  print.className="print-only";
  print.innerHTML=`<h1>${esc(title)}</h1>${sections.map(({title,fields})=>`<article><h2>${esc(title)}</h2>${fields.filter(([,value])=>value!=null&&value!=="").map(([name,value])=>`<div><strong>${esc(name)}</strong><pre>${esc(value)}</pre></div>`).join("")}</article>`).join("")}`;
  document.body.append(print);
  window.addEventListener("afterprint",()=>print.remove(),{once:true});
  window.print();
}
async function allPages(path,params,key="page",extra={}) {
  const q=new URLSearchParams(params), items=[];
  for(const [name,value] of Object.entries(extra)) q.set(name,value);
  for(let page=1;;page++) {
    q.set(key,page);
    const result=await api(path+toQuery(q));
    items.push(...result.items);
    if(!result.hasNext) return items;
  }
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
async function executeExport(type,trigger) {
  let sections=[], title, sheet;
  const namedColumns={...basic,...technical,...research};
  const plain=(k,v)=>k.endsWith("At")&&v?dateText(v):v;
  if(exportMode==="project"||exportMode==="project-list"){
    const p=exportMode==="project"?[activeDetail.project]:await allPages("/api/projects",projectParams(location.pathname),"page",{full:"1"});
    title=exportMode==="project"?p[0].repo+" 프로젝트 보고서":"프로젝트 목록";
    const keys=Object.keys(namedColumns);
    const detail=exportMode==="project"?await exportProjectDetail(activeDetail.project):null;
    const other = project => [gitUrl(project),(project.sources??[]).map(s=>s.label+" "+s.url).join("\n"),
      (detail?.growth??[]).map(g=>dateText(g.at)+" · Star "+decimal(g.stars)+" · Fork "+decimal(g.forks)).join("\n"),
      (detail?.reports??[]).map(r=>r.title+" "+location.origin+urlFor("reports",r.id)).join("\n")];
    const extra=["원본 저장소","검증 출처","Star·Fork 기록","관련 보고서"];
    sheet=[[...keys.map(k=>namedColumns[k]),...extra], ...p.map(v=>[...keys.map(k=>plain(k,v[k])),...other(v)])];
    sections=p.map(v=>({title:v.repo,fields:[...keys.map(k=>[namedColumns[k],plain(k,v[k])]),...extra.map((k,i)=>[k,other(v)[i]])]}));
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
    const columns=["고유 ID","작성 시각","종류","제목","요약","본문","관련 프로젝트","출처","상세 주소"];
    const records=items.map(r=>[r.id,dateText(r.publishedAt),reportLabels[r.type],r.title,r.summary,r.body,r.linkedProjects.map(p=>p.repo).join(", "),
      r.sources.map(s=>s.label+" "+s.url).join("\n"),location.origin+urlFor("reports",r.id)]);
    sheet=[columns,...records];
    sections=items.map((r,i)=>({title:r.title,fields:columns.map((k,j)=>[k,records[i][j]])}));
  }
  if(!dialog.open||!trigger.isConnected)return;
  if(sheet.length===1)throw new Error("내보낼 자료가 없습니다.");
  if(type==="pdf"){dialog.close();printDocument(title,sections);}
  else exportRecords(title,sheet,type);
}
const actions={
  create:()=>popup("새 자료 등록",`<div class="actions">${btn("GitHub 프로젝트","new-project")}${btn("보고서","new-report")}${btn("아이디어","new-idea")}${btn("프로젝트 결합","new-relation")}</div>`),
  close:()=>dialog.close(), "new-project":()=>editProject(), "edit-project":()=>editProject(activeDetail.project),
  "edit-evaluation":()=>editEvaluation(activeDetail.project),
  "new-report":newReport, "new-idea":()=>editIdea(), "edit-idea":b=>editIdea(data.ideas.items.find(i=>i.id===b.dataset.id)), "new-relation":newRelation,
  "idea-history":async b=>{
    const records=await allPages("/api/ideas/"+encodeURIComponent(b.dataset.id)+"/history",new URLSearchParams());
    popup("아이디어 변경 이력",records.map(r=>`<details><summary>${dateText(r.at)} · ${esc(statusLabels[r.data.status])} · ${esc(r.data.title)}</summary><p class="prose">${esc(r.data.body)}</p></details>`).join(""));
  },
  "toggle-watch":async()=>{const p=activeDetail.project;await save({projects:[{repo:p.repo,watched:!p.watched}]});},
  page:b=>alter({[b.dataset.key]:b.dataset.value},{reset:false}),
  "clear-filters":()=>{
    const retained=new URLSearchParams();
    if(query().get("priority")==="1")retained.set("priority","1");
    go(location.pathname+toQuery(retained),{scroll:false});
  },
  "remove-search-condition":b=>alter({[b.dataset.key]:""}),
  "reset-search-conditions":()=>go("/search",{scroll:false}),
  days:b=>alter({days:b.dataset.value}),
  "chart-days":b=>{days=Number(b.dataset.value);route();},
  "idea-status":b=>alter({status:b.dataset.value}), "report-type":b=>alter({type:b.dataset.value}),
  "idea-layout":b=>alter({layout:b.dataset.value==="list"?"list":""},{reset:false}),
  "idea-clear":()=>alter({q:"",type:"",status:""}),
  sort:b=>{const q=query(), key=b.dataset.value;alter({sort:key,dir:q.get("sort")===key&&q.get("dir")==="asc"?"desc":"asc"});},
  compare,
  restore:()=>popup("초기 저장소 복구",form("restore",`<p class="wide" id="restore-limit">데이터가 없는 초기 저장소에 ${restoreLimitLabel} 이하의 원본 백업 JSON 파일을 올려 주세요. 이 범위 안에서도 개별 행의 크기나 데이터 구성에 따라 웹 복구가 거부될 수 있습니다.</p><label class="field wide">백업 JSON 파일<input name="backup" required type="file" accept=".json,application/json" aria-describedby="restore-limit"></label>`)),
  "export-project":()=>openExport("project","개별 프로젝트 보고서"),
  "export-project-list":()=>openExport("project-list","프로젝트 목록 내보내기"),
  "export-report":()=>openExport("report","개별 보고서 내보내기"),
  "export-reports":openReportsExport,
  "do-export":async b=>{
    const error=dialog.querySelector("[data-error]");
    const buttons=[...dialog.querySelectorAll('[data-action="do-export"]:enabled')];
    for(const button of buttons)button.disabled=true;
    error.textContent="";
    try{await executeExport(b.dataset.value,b);}catch(err){error.textContent=err.message;}
    finally{for(const button of buttons)button.disabled=false;}
  },
  reload:()=>{data=undefined;route();},
};
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-action]");
  if(b&&actions[b.dataset.action]){
    if(!isOwner&&ownerActions.has(b.dataset.action))return;
    try{await actions[b.dataset.action](b);}catch(err){notify(err.message);}
    return;
  }
});
document.addEventListener("change",e=>{
  const input=e.target;
  const item=input.closest("[data-evaluation-item]");
  if(item && input instanceof HTMLSelectElement) {
    const key=item.dataset.evaluationItem;
    const rated=input.value!=="unverified";
    const score=item.querySelector(`[name="${key}-score"]`);
    score.disabled=!rated;
    score.required=rated;
    item.querySelector(`[name="${key}-reason"]`).required=rated;
    return;
  }
  if(!input.dataset.compare)return;
  if(input.checked&&selected.size>=4){input.checked=false;return notify("한 번에 최대 네 프로젝트를 비교할 수 있습니다.");}
  if(input.checked)selected.add(input.dataset.compare);else selected.delete(input.dataset.compare);
  $("#compare-count").textContent="비교 "+selected.size+"개";
});
document.addEventListener("keydown",e=>{
  if(e.defaultPrevented||dialog.open)return;
  const menu=$(".section-menu");
  if(e.key==="Escape"&&menu.open) {
    menu.open=false;
    menu.querySelector("summary").focus();
  }
  if(e.key.toLowerCase()==="k"&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey) {
    e.preventDefault();
    menu.open=false;
    $("#quick").focus();
  }
});
const themePreference=matchMedia("(prefers-color-scheme: dark)");
function useTheme(theme) {
  const labels={auto:"시스템",light:"라이트",dark:"다크"};
  document.documentElement.dataset.theme=theme;
  document.documentElement.dataset.workspacePalette=theme==="auto" ? (themePreference.matches?"dark":"light") : theme;
  $("#theme").textContent=labels[theme];
  $("#theme").setAttribute("aria-label","현재 "+labels[theme]+" 테마. 눌러서 테마 변경");
}
const themes=["auto","light","dark"];
const savedTheme=localStorage.getItem("radar-theme");
useTheme(themes.includes(savedTheme)?savedTheme:"dark");
themePreference.addEventListener("change",()=>{if(document.documentElement.dataset.theme==="auto")useTheme("auto");});
$("#theme").addEventListener("click",()=>{
  const current=document.documentElement.dataset.theme;
  const next=themes[(themes.indexOf(current)+1)%themes.length];
  useTheme(next);localStorage.setItem("radar-theme",next);
});
export {route as loadPage};
