import { mountIntro } from "/phase64-intro.js";
import { renderFolder, reportType } from "/phase64-documents.js";

const names = {discovery:"기술 탐색",research:"연결 연구",workspace:"연구 보관함"};
const mounts = new Set();
const intro = document.querySelector("#intro");
mountIntro(intro);

const request = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw Error(String(response.status));
  return response.json();
};
const escape = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const ideaTypes = {application:"응용",combination:"결합",monetization:"수익화",development:"개발"};
const ideaStates = {pending:"검토 대기",review:"검토 중",candidate:"개발 후보",building:"개발 중",hold:"보류",excluded:"제외"};

async function mountWorkspace(root) {
  root.innerHTML = `<header class="archive-heading"><div><h2>연구 보관함</h2><p>기록된 분석과 연구 아이디어</p></div><a class="front-button" href="/reports">보고서 전체 보기 <span aria-hidden="true">↗</span></a></header>
    <section class="archive-section"><div class="archive-label"><h3>최근 연구 보고서</h3><a href="/reports">목록 보기 →</a></div><div class="document-grid" id="recent-documents" aria-busy="true"><p>보고서를 불러오는 중입니다.</p></div></section>
    <section class="archive-section"><div class="archive-label"><h3>연구 결과 요약</h3><a href="/ideas">아이디어 전체 →</a></div><div class="archive-ideas" id="recent-ideas" aria-busy="true"><p>아이디어를 불러오는 중입니다.</p></div></section>
    <form action="/search" class="archive-search" role="search" aria-label="연구 자료 검색"><span aria-hidden="true">⌕</span><input type="search" name="q" placeholder="보고서 및 아이디어 검색" aria-label="보고서 및 아이디어 검색"><button type="submit">검색</button></form>`;
  const reports = root.querySelector("#recent-documents");
  const ideas = root.querySelector("#recent-ideas");
  async function load(target, url, render) {
    target.setAttribute("aria-busy","true");
    try { target.innerHTML = render(await request(url)); }
    catch {
      target.innerHTML = '<p>자료를 불러오지 못했습니다. <button type="button" class="front-button">다시 시도</button></p>';
      target.querySelector("button").addEventListener("click",()=>load(target,url,render),{once:true});
    } finally { target.setAttribute("aria-busy","false"); }
  }
  await Promise.all([
    load(reports,"/api/reports?view=workspace&limit=5",({items})=>items.map(report=>renderFolder(report,reportType(report))).join("") || "<p>보관된 보고서가 없습니다.</p>"),
    load(ideas,"/api/ideas?limit=6",({items,projects})=>{
      const projectNames = new Map(projects.map(p=>[p.id,p.repo]));
      return items.map(idea=>`<article class="archive-result">
        <div><span>${escape(ideaTypes[idea.type]??idea.type)}</span> <small>${escape(ideaStates[idea.status]??idea.status)}</small></div>
        <h4><a href="/search?q=${encodeURIComponent(idea.title)}">${escape(idea.title)} <span aria-hidden="true">↗</span></a></h4>
        <p>${escape(idea.body)}</p>
        <footer>${idea.projectIds.map(id=>projectNames.has(id)?`<a href="/projects/${encodeURIComponent(id)}">${escape(projectNames.get(id))}</a>`:"").join("")}</footer>
      </article>`).join("") || "<p>아직 저장된 연구 아이디어가 없습니다.</p>";
    })
  ]);
}

async function show(name) {
  if (!Object.hasOwn(names,name)) return;
  const section = document.getElementById(name);
  document.getElementById("front-current").textContent=names[name];
  for(const item of Object.keys(names)) document.getElementById(item).hidden=item!==name;
  for(const link of document.querySelectorAll(".radar-front a[data-section]")) {
    if(link.dataset.section===name) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  if (mounts.has(name)) return;
  mounts.add(name);
  try {
    if(name==="workspace") await mountWorkspace(section);
    else {
      const {mountDiscovery,mountResearch}=await import("/phase64-lab.js");
      await (name==="discovery"?mountDiscovery:mountResearch)(section);
    }
  } catch {
    mounts.delete(name);
    section.innerHTML='<p>작업 영역을 불러오지 못했습니다. <button type="button" class="front-button">다시 시도</button></p>';
    section.querySelector("button").addEventListener("click",()=>show(name),{once:true});
  }
}

function route() {
  const name=location.hash.slice(1);
  if (!Object.hasOwn(names,name)) return;
  void show(name);
  requestAnimationFrame(()=>document.getElementById(name).scrollIntoView({block:"start"}));
}

window.addEventListener("hashchange",route);
document.addEventListener("click",(event)=>{
  const link=event.target.closest('a[href^="#"],.front-app a[href^="/#"]');
  if(!link || event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const name=link.hash.slice(1);
  if(!Object.hasOwn(names,name)) return;
  void show(name);
});
if (Object.hasOwn(names,location.hash.slice(1))) route();
else {
  const preload = new IntersectionObserver(([entry])=>{
    if(entry.isIntersecting){preload.disconnect();if(mounts.size===0)void show("discovery");}
  });
  preload.observe(document.querySelector(".front-app"));
}
