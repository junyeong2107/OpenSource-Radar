import {$, dateText, esc, urlFor} from "../common/format.js";
import {createScrollMemory, routeKey} from "/phase64-navigation.js";
import {nav} from "./shell.js";
import {ideaViews, isOwner, ownerActions, projectParams, query, toQuery} from "./state.js";
import {allPages, api} from "./api.js";
import {displayValue, projectView} from "../projects/detail.js";
import {dashboard, databasePage, operations} from "../admin/dashboard.js";
import {ideasPage} from "../research/ideas.js";
import {reportView, reportsPage} from "../reports/reports.js";
import {projectList} from "../projects/catalog.js";
import {editEvaluation, editIdea, editProject, form, newRelation, newReport, readProject, sourceValues, toISO, valuesFrom} from "../admin/editor.js";
import {btn, dialog, header, linkRepo, panel, popup} from "../common/ui.js";
import {evaluationLabels, projectFields, restoreLimit, restoreLimitLabel, statusLabels} from "../common/fields.js";
import {executeExport, openExport, openReportsExport} from "../reports/export-dialog.js";
import {setupTheme} from "./theme.js";
import {overview} from "../home/overview.js";

let data, activeDetail, routeSeq=0, selected=new Set(), days=7, noticeTimer, growthTimer;

const pageContent=$("#content");
const quickSearch=$("#quick"), notice=$("#notice");
const scrollMemory=createScrollMemory();
let displayedRoute, navigate;
export function rememberContent() {
  if(displayedRoute)scrollMemory.save(displayedRoute,pageContent.scrollTop);
}
export function connectPageNavigation(handler) { navigate=handler; }
export function updatePageToolbar(path) {
  nav();
  quickSearch.value=path==="/search"?query().get("q")??"":"";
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
      render=()=>match[1]==="projects"?projectView(detail,next.names):reportView(detail);
    } else if(path==="/overview") {
      next=await api("/api/overview"+toQuery(params));
      render=()=>overview(next);
    } else if(path==="/dashboard") {
      next=await api("/api/dashboard?days="+days);
      render=()=>dashboard(next,days);
    } else if(path==="/ideas") {
      const ideaParams=new URLSearchParams(params);
      ideaParams.delete("layout");
      ideaParams.delete("create");
      next={ideas:await api("/api/ideas"+toQuery(ideaParams))};
      render=()=>ideasPage(next);
    } else if(path==="/reports") {
      const reportViewParams=new URLSearchParams(params);
      reportViewParams.set("view","workspace");
      next={reports:await api("/api/reports"+toQuery(reportViewParams))};
      render=()=>reportsPage(next);
    } else if(path==="/operations") {
      next=await api("/api/runs"+toQuery(params));
      render=()=>operations(next);
    } else if(path==="/database") {
      next=await api("/api/database");
      render=()=>databasePage(next);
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
      render=()=>projectList(path,next,selected);
    }
    if(seq!==routeSeq||destination!==routeKey())return;
    next.names=new Map();
    for(const projects of [next.projects,next.ideas?.projects,next.relations?.projects]){
      if(Array.isArray(projects)) for(const project of projects) next.names.set(project.id,project);
    }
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
    document.title=(pageContent.querySelector("h1")?.textContent??"")+" · OpenSource Radar";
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

function notify(text) {
  notice.textContent=text;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>notice.textContent="",4500);
}
async function save(payload,{redirect}={}) {
  await api("/api/write",{schemaVersion:1,requestId:crypto.randomUUID(),...payload});
  dialog.close();
  notify("저장했습니다.");
  if(redirect)go(await redirect());
  else await route();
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
      const p=readProject(f,activeDetail);
      if(p.projectId) await save({projects:[p]});
      else await save({projects:[p]}, {redirect:async()=>{
        const {items}=await api("/api/projects?repo="+encodeURIComponent(p.repo));
        return urlFor("projects",items[0].id);
      }});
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
    ${Object.entries(projectFields).filter(([k])=>k!=="repo"&&entries.some(p=>p[k]!=null&&p[k]!=="")).map(([k,label])=>`<tr><th scope="row">${esc(label)}</th>${entries.map(p=>`<td class="prose">${displayValue(k,p[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
}

const actions={
  create:()=>popup("새 자료 등록",`<div class="actions">${btn("GitHub 프로젝트","new-project")}${btn("보고서","new-report")}${btn("아이디어","new-idea")}${btn("프로젝트 결합","new-relation")}</div>`),
  close:()=>dialog.close(), "new-project":()=>editProject(), "edit-project":()=>editProject(activeDetail.project),
  "edit-evaluation":()=>editEvaluation(activeDetail.project),
  "new-report":newReport, "new-idea":()=>editIdea(), "edit-idea":b=>editIdea(data.ideas.items.find(i=>i.id===b.dataset.id),data.names), "new-relation":()=>newRelation(activeDetail?.project),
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
  "overview-days":b=>alter({days:b.dataset.value}),
  "project-section":b=>{
    const section=document.getElementById(b.dataset.value);
    section?.focus();
    section?.scrollIntoView({block:"start"});
  },
  "idea-status":b=>alter({status:b.dataset.value}), "report-type":b=>alter({type:b.dataset.value}),
  "idea-layout":b=>alter({layout:b.dataset.value==="list"?"list":""},{reset:false}),
  "idea-clear":()=>alter({q:"",type:"",status:""}),
  sort:b=>{const q=query(), key=b.dataset.value;alter({sort:key,dir:q.get("sort")===key&&q.get("dir")==="asc"?"desc":"asc"});},
  compare,
  restore:()=>popup("초기 저장소 복구",form("restore",`<p class="wide" id="restore-limit">데이터가 없는 초기 저장소에 ${restoreLimitLabel} 이하의 원본 백업 JSON 파일을 올려 주세요. 이 범위 안에서도 개별 행의 크기나 데이터 구성에 따라 웹 복구가 거부될 수 있습니다.</p><label class="field wide">백업 JSON 파일<input name="backup" required type="file" accept=".json,application/json" aria-describedby="restore-limit"></label>`)),
  "export-project":()=>openExport("project","개별 프로젝트 보고서"),
  "export-project-list":()=>openExport("project-list","프로젝트 목록 내보내기"),
  "export-report":()=>openExport("report","개별 보고서 내보내기"),
  "export-reports":()=>openReportsExport(displayedRoute),
  "do-export":async b=>{
    const error=dialog.querySelector("[data-error]");
    const buttons=[...dialog.querySelectorAll('[data-action="do-export"]:enabled')];
    for(const button of buttons)button.disabled=true;
    error.textContent="";
    try{await executeExport(b.dataset.value,b,activeDetail);}catch(err){error.textContent=err.message;}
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
    quickSearch.focus();
  }
});

setupTheme();

export {route as loadPage};
