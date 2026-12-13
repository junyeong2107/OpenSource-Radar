import { renderFolder } from "/phase64-documents.js";

const types = {application:"응용", combination:"결합", monetization:"수익화", development:"개발"};
const states = {pending:"검토 대기", review:"검토 중", candidate:"개발 후보", building:"개발 중", hold:"보류", excluded:"제외"};
const activeStates = new Set(["review", "candidate", "building"]);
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

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function renderIdea(idea, projects) {
  return `<article class="archive-result"><div><span>${escape(types[idea.type] ?? idea.type)}</span><small>${escape(states[idea.status] ?? idea.status)}</small></div>
    <h4><a href="/search?q=${encodeURIComponent(idea.title)}">${escape(idea.title)} <span aria-hidden="true">↗</span></a></h4>
    <p>${escape(idea.body)}</p><footer>${idea.projectIds.filter(id => projects.has(id)).map(id => `<a href="/projects/${encodeURIComponent(id)}">${escape(projects.get(id))}</a>`).join("")}</footer></article>`;
}

export async function mountWorkspace(root) {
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
  <form class="archive-search" role="search" aria-label="최근 연구 자료 검색 및 필터">
    <label class="archive-query">${icon("search")}<input type="search" name="q" placeholder="보고서 및 아이디어 검색" aria-label="보고서 및 아이디어 검색"></label>
    <label class="archive-filter">${icon("filter")}<select name="status" aria-label="아이디어 상태"></select></label>
    <label class="archive-filter">${icon("period")}<select name="period" aria-label="연구 기간"><option value="">기간 · 전체</option><option value="7">최근 7일</option><option value="30">최근 30일</option><option value="90">최근 90일</option></select></label>
    <label class="archive-filter">${icon("layers")}<select name="project" aria-label="관련 프로젝트"><option value="">프로젝트 · 전체</option></select></label>
  </form>`;

  const search = root.querySelector(".archive-search");
  const reportGrid = root.querySelector("#recent-documents");
  const ideaGrid = root.querySelector("#recent-ideas");
  const reportGroup = reportGrid.closest("section");
  const ideaGroup = ideaGrid.closest("section");
  const statusLine = root.querySelector("[data-archive-status]");
  const records = {reports:[], ideas:[]};
  const failed = new Set();
  const projects = new Map();
  const saved = history.state?.archiveSearch;
  let tab = Object.hasOwn(tabs, saved?.tab) ? saved.tab : "all";
  let selectedProject = saved?.project ?? "";
  let selectedStatus = Object.hasOwn(states,saved?.status) ? saved.status : "";
  for (const key of ["q", "period"]) search.elements[key].value = saved?.[key] ?? "";

  function rememberSearch() {
    const {q, period} = search.elements;
    history.replaceState({...history.state, archiveSearch:{tab, q:q.value, status:selectedStatus,
      period:period.value, project:selectedProject}}, "");
  }

  function render() {
    const {q, status, period, project} = search.elements;
    if (status.dataset.tab !== tab) {
      const active = tab === "active";
      if (active && !activeStates.has(selectedStatus)) selectedStatus = "";
      const ideasVisible = tab !== "reports";
      const options = Object.entries(states).filter(([key]) => ideasVisible && (!active || activeStates.has(key)));
      const allStates = active ? "진행 상태 전체" : ideasVisible ? "아이디어 상태 전체" : "상태 미적용";
      status.replaceChildren(new Option(allStates, ""),
        ...options.map(([key,label]) => new Option(label,key)));
      status.value = ideasVisible ? selectedStatus : "";
      status.disabled = !ideasVisible;
      status.dataset.tab = tab;
    }
    const terms = q.value.trim().toLocaleLowerCase("ko").split(/\s+/u);
    const projectId = project.value;
    const cutoff = period.value ? Date.now() - Number(period.value) * 86_400_000 : -Infinity;
    const matches = (text, date, ids) => terms.every(term => text.toLocaleLowerCase("ko").includes(term)) &&
      (cutoff === -Infinity || Date.parse(date) >= cutoff) && (!projectId || ids.includes(projectId));
    const reports = records.reports.filter(item => {
      const links = item.linkedProjects ?? [];
      return matches([item.title, item.summary, ...links.map(link => link.repo)].join(" "), item.publishedAt, links.map(link => link.id));
    });
    const ideas = records.ideas.filter(item => (!status.value || item.status === status.value) &&
      (tab !== "active" || activeStates.has(item.status)) &&
      matches([item.title, item.body, ...item.projectIds.map(id => projects.get(id))].join(" "), item.updatedAt ?? item.createdAt, item.projectIds));
    reportGroup.hidden = !["all", "reports"].includes(tab);
    ideaGroup.hidden = tab === "reports";
    for (const button of root.querySelectorAll("[data-archive-tab]")) {
      button.setAttribute("aria-pressed", String(button.dataset.archiveTab === tab));
    }
    const limit = tab === "all" ? 3 : 12;
    function fill(kind, grid, items, format) {
      if (grid.getAttribute("aria-busy") === "true") grid.innerHTML = '<p class="archive-state">자료를 불러오는 중입니다.</p>';
      else if (failed.has(kind)) grid.innerHTML = `<p class="archive-state">자료를 불러오지 못했습니다. <button type="button" data-archive-retry="${kind}">다시 시도</button></p>`;
      else grid.innerHTML = items.slice(0, limit).map(format).join("") || '<p class="archive-state">조건에 맞는 최근 자료가 없습니다.</p>';
    }
    fill("reports", reportGrid, reports, report => renderFolder(report));
    fill("ideas", ideaGrid, ideas, idea => renderIdea(idea, projects));
    const formatCount = (kind, label, grid, items) => {
      if (grid.getAttribute("aria-busy") === "true") return `${label} 불러오는 중`;
      if (failed.has(kind)) return `${label} 조회 실패`;
      return `${label} ${items.length}건${items.length > limit ? ` 중 ${limit}건 표시` : ""}`;
    };
    const counts = [
      !reportGroup.hidden && formatCount("reports", "보고서", reportGrid, reports),
      !ideaGroup.hidden && formatCount("ideas", "아이디어", ideaGrid, ideas),
    ].filter(Boolean);
    const criteria = [
      q.value.trim() && `검색어 ‘${q.value.trim()}’`,
      !status.disabled && (status.value ? `아이디어 상태 ${states[status.value]}` : tab === "active" && "검토 중·개발 후보·개발 중"),
      period.value && period.selectedOptions[0].textContent,
      projectId && project.selectedOptions[0].textContent,
    ].filter(Boolean);
    statusLine.textContent = [`최근 자료 · ${counts.join(", ")}`, ...criteria].join(" · ");
  }

  async function refresh(kind, grid, path) {
    failed.delete(kind);
    grid.setAttribute("aria-busy", "true");
    render();
    try {
      const data = await load(path);
      records[kind] = data.items;
      const related = kind === "reports" ? data.items.flatMap(item => item.linkedProjects ?? []) : data.projects;
      for (const {id, repo} of related) projects.set(id, repo);
      search.elements.project.replaceChildren(new Option("프로젝트 · 전체", ""), ...[...projects].sort((a,b) => a[1].localeCompare(b[1])).map(([id, repo]) => new Option(repo,id)));
      search.elements.project.value = projects.has(selectedProject) ? selectedProject : "";
    } catch {
      failed.add(kind);
    } finally {
      grid.setAttribute("aria-busy", "false");
      render();
    }
  }

  const sources = {reports:[reportGrid,"/api/reports?view=workspace&limit=18"], ideas:[ideaGrid,"/api/ideas?limit=18"]};
  root.addEventListener("click", event => {
    const button = event.target.closest("[data-archive-tab], [data-archive-retry]");
    if (!button) return;
    if (button.dataset.archiveRetry) {
      const kind = button.dataset.archiveRetry;
      void refresh(kind, ...sources[kind]);
      return;
    }
    tab = button.dataset.archiveTab;
    render();
    rememberSearch();
  });
  search.addEventListener("submit", event => event.preventDefault());
  search.addEventListener("input", event => {
    if (event.target === search.elements.project) selectedProject = event.target.value;
    if (event.target === search.elements.status) selectedStatus = event.target.value;
    rememberSearch();
    render();
  });
  await Promise.all(Object.entries(sources).map(([kind, source]) => refresh(kind, ...source)));
}
