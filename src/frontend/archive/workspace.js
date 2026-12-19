import { renderFolder } from "/phase64-documents.js";

const types = {application:"응용", combination:"결합", monetization:"수익화", development:"개발"};
const states = {pending:"검토 대기", review:"검토 중", candidate:"개발 후보", building:"개발 중", hold:"보류", excluded:"제외"};
const activeStates = new Set(["review", "candidate", "building"]);
const mounted = new WeakMap();
const number = new Intl.NumberFormat("ko-KR");
const tabs = {all:["전체", "layers"], reports:["연구 보고서", "paper"], ideas:["아이디어", "idea"], active:["진행 중", "clock"]};
const shapes = {
  box:'<path d="m3 7 9-4 9 4v10l-9 4-9-4Z"/><path d="m3 7 9 5 9-5m-9 5v9"/>',
  layers:'<path d="m3 8 9-5 9 5-9 5Zm0 4 9 5 9-5M3 16l9 5 9-5"/>',
  paper:'<path d="M6 3h8l4 4v14H6Zm8 0v5h4M9 12h6m-6 4h6"/>',
  idea:'<path d="M9 18h6m-5 3h4m-4-6v-1c0-2-4-2-4-6a6 6 0 0 1 12 0c0 4-4 4-4 6v1"/>',
  clock:'<path d="M12 3a9 9 0 1 1-8 5m8-2v6l4 2"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4 2v-8Z"/>',
  period:'<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 11h16"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" class="archive-icon" aria-hidden="true">${shapes[name]}</svg>`;
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);

async function load(path, signal) {
  const response = await fetch(path, {signal});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function renderIdea(idea, projects) {
  return `<article class="archive-result"><div><span>${escape(types[idea.type] ?? idea.type)}</span><small>${escape(states[idea.status] ?? idea.status)}</small></div>
    <h4><a href="/search?q=${encodeURIComponent(idea.title)}">${escape(idea.title)} <span aria-hidden="true">↗</span></a></h4>
    <p>${escape(idea.body)}</p><footer>${idea.projectIds.filter(id => projects.has(id)).map(id => `<a href="/projects/${encodeURIComponent(id)}">${escape(projects.get(id))}</a>`).join("")}</footer></article>`;
}

export function mountWorkspace(root) {
  if (mounted.has(root)) return mounted.get(root)();
  root.innerHTML = `<header class="archive-heading">
    <div><h2>${icon("box")}연구 보관함</h2><p>기록된 분석과 연구 아이디어를 한곳에서 관리하고, 다음 연구로 연결합니다.</p>
    <a class="archive-create" href="/ideas?create=idea" data-owner-only>새 연구 시작 <span aria-hidden="true">＋</span></a></div>
    <svg class="archive-radar" viewBox="0 0 360 180" aria-hidden="true" fill="none">
      <defs><linearGradient id="archive-arcs"><stop stop-color="#55516f" stop-opacity=".05"/><stop offset=".48" stop-color="#9e86bf" stop-opacity=".64"/><stop offset="1" stop-color="#55516f" stop-opacity=".03"/></linearGradient></defs>
      <path d="M18 165a170 170 0 0 1 333 0M52 165a137 137 0 0 1 269 0M90 165a98 98 0 0 1 190 0" stroke="url(#archive-arcs)"/>
      <path d="M34 166a155 155 0 0 1 133-132l15 47A100 100 0 0 0 78 166Z" fill="#a587de" opacity=".09"/>
      <circle cx="150" cy="52" r="4" fill="#dac3f1"/><circle cx="155" cy="91" r="2.5" fill="#8a75ac"/>
    </svg>
  </header>
  <div class="archive-tabs" role="group" aria-label="연구 자료 분류">${Object.entries(tabs).map(([key,[label,symbol]])=>`<button type="button" data-archive-tab="${key}" aria-pressed="${key === "all"}">${icon(symbol)}${label}</button>`).join("")}</div>
  <p class="archive-status" role="status" data-archive-status></p>
  <section class="archive-section" data-archive-group="reports"><div class="archive-label"><h3>${icon("paper")}최근 연구 보고서</h3><a href="/reports">보고서 전체 보기 <span aria-hidden="true">→</span></a></div><div class="document-grid" id="recent-documents" aria-busy="true"></div></section>
  <section class="archive-section" data-archive-group="ideas"><div class="archive-label"><h3>${icon("layers")}연구 결과 요약</h3><a href="/ideas">아이디어 전체 보기 <span aria-hidden="true">→</span></a></div><div class="archive-ideas" id="recent-ideas" aria-busy="true"></div></section>
  <nav class="archive-pagination" aria-label="연구 자료 페이지" hidden>
    <button type="button" class="front-button" data-archive-page="-1">이전</button>
    <span data-archive-page-label></span>
    <button type="button" class="front-button" data-archive-page="1">다음</button>
    <button type="button" class="front-button" data-archive-refresh>검색 갱신</button>
  </nav>
  <form class="archive-search" role="search" aria-label="연구 자료 검색 및 필터">
    <label class="archive-query">${icon("search")}<input type="search" name="q" placeholder="보고서 및 아이디어 검색" aria-label="보고서 및 아이디어 검색"></label>
    <label class="archive-filter">${icon("filter")}<select name="status" aria-label="아이디어 상태"></select></label>
    <label class="archive-filter">${icon("period")}<select name="period" aria-label="연구 기간"><option value="">기간 · 전체</option><option value="7">최근 7일</option><option value="30">최근 30일</option><option value="90">최근 90일</option></select></label>
    <details class="archive-filter archive-project-picker">
      <summary>${icon("layers")}<span data-project-label>프로젝트 · 전체</span></summary>
      <label>저장소 이름 <input type="search" data-project-query placeholder="예: 조직/저장소" autocomplete="off"></label>
      <button type="button" class="front-button" data-archive-project="">전체 프로젝트</button>
      <div data-project-options></div>
      <div class="archive-pagination" data-project-pagination hidden>
        <button type="button" class="front-button" data-project-page="-1">이전 프로젝트</button>
        <button type="button" class="front-button" data-project-page="1">다음 프로젝트</button>
      </div>
    </details>
  </form>`;

  const search = root.querySelector(".archive-search");
  const reportGrid = root.querySelector("#recent-documents");
  const ideaGrid = root.querySelector("#recent-ideas");
  const grids = {reports:reportGrid, ideas:ideaGrid};
  const groups = {reports:reportGrid.closest("section"), ideas:ideaGrid.closest("section")};
  const labels = {reports:"보고서", ideas:"아이디어"};
  const statusLine = root.querySelector("[data-archive-status]");
  const pager = root.querySelector("nav.archive-pagination");
  const picker = search.querySelector(".archive-project-picker");
  const projectQuery = picker.querySelector("[data-project-query]");
  const projectOptions = picker.querySelector("[data-project-options]");
  const projectPager = picker.querySelector("[data-project-pagination]");
  const reportHeading = groups.reports.querySelector("h3");
  const ideaHeading = groups.ideas.querySelector("h3");
  const visibleKinds = () => tab === "all" ? ["reports","ideas"] : [tab === "reports" ? "reports" : "ideas"];
  const activeEntry = () => location.pathname === "/" && location.hash === "#workspace";
  let tab, page, project, projectRepo, selectedStatus;
  let session;
  let resultRequest, projectRequest, ready, viewKey, pickerPage=1;
  let records = {};

  function readSearch() {
    const saved=history.state?.archiveSearch;
    return {
      tab:Object.hasOwn(tabs,saved?.tab) ? saved.tab : "all",
      q:saved?.q ?? "",
      period:saved?.period ?? "",
      project:saved?.project ?? "",
      projectRepo:saved?.projectRepo ?? "",
      status:Object.hasOwn(states,saved?.status) ? saved.status : "",
      page:Number.isSafeInteger(saved?.page) && saved.page>1 && saved.session?.cursors?.[saved.page-1] ? saved.page : 1,
      session:saved?.session ?? null,
    };
  }

  function searchState() {
    const {q, period}=search.elements;
    return {tab,q:q.value,period:period.value,project,projectRepo,status:selectedStatus,page,session};
  }

  function rememberSearch() {
    if (activeEntry()) history.replaceState({...history.state, archiveSearch:searchState()}, "");
  }

  function updateControls() {
    const {status}=search.elements;
    if (status.dataset.tab !== tab) {
      const active=tab === "active";
      const options=Object.entries(states).filter(([key])=>tab!=="reports"&&(!active||activeStates.has(key)));
      const label=active?"진행 상태 전체":tab==="reports"?"상태 미적용":"아이디어 상태 전체";
      status.replaceChildren(new Option(label,""),...options.map(([key,value])=>new Option(value,key)));
      status.disabled = tab === "reports";
      status.dataset.tab = tab;
    }
    if (tab==="active" && !activeStates.has(selectedStatus)) selectedStatus="";
    status.value=status.disabled ? "" : selectedStatus;
    for (const button of root.querySelectorAll("[data-archive-tab]")) {
      button.setAttribute("aria-pressed", String(button.dataset.archiveTab === tab));
    }
    const repo=projectRepo || "선택한 프로젝트";
    picker.querySelector("[data-project-label]").textContent=project ? repo : "프로젝트 · 전체";
    for (const button of picker.querySelectorAll("[data-archive-project]")) {
      button.setAttribute("aria-pressed",String(button.dataset.archiveProject===project));
    }
  }

  function renderCounts() {
    const {q,status,period}=search.elements;
    const counts=visibleKinds().map(kind=>{
      const result=records[kind];
      if (!result) return `${labels[kind]} 불러오는 중`;
      if (result.failed) return `${labels[kind]} 조회 실패`;
      if (result.stale) return `${labels[kind]} 검색 갱신 필요`;
      return `${labels[kind]} ${number.format(result.total)}건 중 ${number.format(result.items.length)}건 표시`;
    });
    const criteria = [
      q.value.trim() && `검색어 ‘${q.value.trim()}’`,
      !status.disabled && (status.value ? `아이디어 상태 ${states[status.value]}` : tab === "active" && "검토 중·개발 후보·개발 중"),
      period.value && period.selectedOptions[0].textContent,
      project && (projectRepo || "선택한 프로젝트"),
    ].filter(Boolean);
    const showRecent=tab==="all" && !criteria.length;
    reportHeading.lastChild.textContent=showRecent?"최근 연구 보고서":"연구 보고서";
    ideaHeading.lastChild.textContent=showRecent?"연구 결과 요약":"연구 아이디어";
    statusLine.textContent = [showRecent ? "최근 자료 요약" : "검색 결과",counts.join(", "),...criteria].join(" · ");
  }

  function renderResults(kind) {
    const result=records[kind];
    const grid=grids[kind];
    grid.setAttribute("aria-busy",String(!result));
    if (!result) grid.innerHTML='<p class="archive-state">자료를 불러오는 중입니다.</p>';
    else if (result.failed) grid.innerHTML=`<p class="archive-state">자료를 불러오지 못했습니다. <button type="button" data-archive-retry="${kind}">다시 시도</button></p>`;
    else if (result.stale) grid.innerHTML='<p class="archive-state">검색 중인 자료가 변경되었습니다. 검색을 갱신하면 첫 페이지부터 최신 결과를 볼 수 있습니다.</p>';
    else {
      const names=new Map(result.projects?.map(item=>[item.id,item.repo]));
      grid.innerHTML=result.items.map(item=>kind==="reports" ? renderFolder(item) : renderIdea(item,names)).join("") ||
        '<p class="archive-state">조건에 맞는 자료가 없습니다.</p>';
    }
    if (tab!=="all") {
      const pages=result && !result.failed && !result.stale ? Math.ceil(result.total/result.size) : 0;
      pager.hidden=!result || Boolean(result.failed);
      const label=pager.querySelector("[data-archive-page-label]");
      label.hidden=pages<2;
      label.textContent=`${page} / ${pages}쪽`;
      const previous=pager.querySelector('[data-archive-page="-1"]');
      const next=pager.querySelector('[data-archive-page="1"]');
      previous.hidden=next.hidden=pages<2;
      previous.disabled=page<=1;
      next.disabled=!result?.nextCursor;
    }
    renderCounts();
  }

  function paramsFor(kind) {
    const {q,status,period}=search.elements;
    const params=new URLSearchParams({view:"archive",limit:tab==="all"?"3":"12"});
    const fields={q:q.value.trim(),period:period.value,project};
    if (kind==="ideas") {
      fields.status=status.value;
      if (tab==="active") fields.active="1";
    }
    for (const [key,value] of Object.entries(fields)) if (value) params.set(key,value);
    params.set(kind==="reports"?"page":"ideaPage",String(page));
    if (session) {
      params.set("snapshot",session.snapshot);
      if (session.cursors[page-1]) params.set("cursor",session.cursors[page-1]);
    }
    return params;
  }

  function afterDelay(delay, signal) {
    if (!delay) return Promise.resolve();
    return new Promise(resolve=>{
      const timer=setTimeout(resolve,delay);
      signal.addEventListener("abort",()=>{clearTimeout(timer);resolve();},{once:true});
    });
  }

  function refresh({delay=0, retry}={}) {
    resultRequest?.abort();
    const request=new AbortController();
    resultRequest=request;
    const shown=visibleKinds();
    if (!retry) records={};
    for (const [kind,section] of Object.entries(groups)) section.hidden=!shown.includes(kind);
    for (const kind of shown) if (!records[kind] || records[kind].failed) {
      delete records[kind];
      renderResults(kind);
    }
    if (tab==="all") pager.hidden=true;
    viewKey=JSON.stringify(searchState());
    ready=afterDelay(delay,request.signal).then(async ()=>{
      if (request.signal.aborted) return;
      await Promise.all(shown.filter(kind=>!records[kind]).map(async kind=>{
        let result;
        try { result=await load(`/api/${kind}?${paramsFor(kind)}`,request.signal); }
        catch { result={failed:true}; }
        if (request.signal.aborted) return;
        if (tab!=="all" && !result.failed && !result.stale) {
          if (session && (result.total!==session.total || (page>1 && !result.items.length))) result={stale:true};
          else {
            const cursors=(session?.cursors ?? [null]).slice(0,page);
            if (result.nextCursor) cursors.push(result.nextCursor);
            session={snapshot:result.snapshot,total:result.total,cursors};
            viewKey=JSON.stringify(searchState());
            rememberSearch();
          }
        }
        records[kind]=result;
        renderResults(kind);
      }));
    });
    return ready;
  }

  async function findProjects(delay=0) {
    projectRequest?.abort();
    const request=new AbortController();
    projectRequest=request;
    projectPager.hidden=true;
    projectOptions.textContent="프로젝트를 불러오는 중입니다.";
    projectOptions.setAttribute("aria-busy","true");
    await afterDelay(delay,request.signal);
    if (request.signal.aborted) return;
    const params=new URLSearchParams({view:"archive",sort:"repo",dir:"asc",limit:"12",page:String(pickerPage),q:projectQuery.value.trim()});
    try {
      const data=await load(`/api/projects?${params}`,request.signal);
      if (request.signal.aborted) return;
      projectOptions.innerHTML=data.items.map(({id,repo})=>`<button type="button" class="front-button" data-archive-project="${escape(id)}">${escape(repo)}</button>`).join("") ||
        "해당 이름의 프로젝트가 없습니다.";
      if (!projectRepo && project) {
        const match=data.items.find(item=>item.id===project);
        if (match) { projectRepo=match.repo; rememberSearch(); renderCounts(); }
      }
      updateControls();
      projectPager.hidden=!(data.hasNext||pickerPage>1);
      projectPager.querySelector('[data-project-page="-1"]').disabled=pickerPage<=1;
      projectPager.querySelector('[data-project-page="1"]').disabled=!data.hasNext;
    } catch {
      if (!request.signal.aborted) projectOptions.innerHTML='프로젝트 조회 실패 <button type="button" data-project-retry>다시 시도</button>';
    } finally {
      if (!request.signal.aborted) projectOptions.setAttribute("aria-busy","false");
    }
  }

  function applyFilters(delay=0) {
    page=1;
    session=null;
    updateControls();
    rememberSearch();
    return refresh({delay});
  }

  function restore() {
    const saved=readSearch();
    if (viewKey===JSON.stringify(saved)) return ready;
    ({tab,page,project,projectRepo,status:selectedStatus,session}=saved);
    search.elements.q.value=saved.q;
    search.elements.period.value=saved.period;
    updateControls();
    return refresh();
  }

  root.addEventListener("click", event => {
    const button=event.target.closest("button");
    if (!button) return;
    if (button.dataset.archiveTab && button.dataset.archiveTab!==tab) {
      tab=button.dataset.archiveTab;
      void applyFilters();
    } else if (button.dataset.archiveRetry) void refresh({retry:true});
    else if (button.hasAttribute("data-archive-refresh")) void applyFilters();
    else if (button.dataset.archivePage) {
      page+=Number(button.dataset.archivePage);
      rememberSearch();
      const next=refresh();
      void next.then(()=>{
        if (next!==ready || !activeEntry()) return;
        const heading=tab==="reports" ? reportHeading : ideaHeading;
        heading.tabIndex=-1;
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:"start"});
      });
    } else if (button.hasAttribute("data-archive-project")) {
      project=button.dataset.archiveProject;
      projectRepo=project ? button.textContent : "";
      picker.open=false;
      picker.querySelector("summary").focus();
      void applyFilters();
    } else if (button.dataset.projectPage) {
      pickerPage+=Number(button.dataset.projectPage);
      void findProjects();
    } else if (button.hasAttribute("data-project-retry")) {
      void findProjects();
    }
  });
  picker.addEventListener("toggle",()=>{
    if (picker.open) void findProjects();
    else projectRequest?.abort();
  });
  search.addEventListener("submit", event => {
    event.preventDefault();
    if (document.activeElement===projectQuery) void findProjects();
    else void applyFilters();
  });
  search.addEventListener("input", event => {
    if (event.target===projectQuery) {
      pickerPage=1;
      void findProjects(180);
      return;
    }
    if (event.target===search.elements.status) selectedStatus=event.target.value;
    void applyFilters(event.target===search.elements.q ? 180 : 0);
  });
  mounted.set(root,restore);
  return restore();
}
