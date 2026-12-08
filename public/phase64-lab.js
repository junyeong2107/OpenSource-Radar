const mounted = new WeakSet();
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[char]);
const number = new Intl.NumberFormat("ko-KR");
const signed = new Intl.NumberFormat("ko-KR", {signDisplay:"exceptZero"});
const date = new Intl.DateTimeFormat("ko-KR", {dateStyle:"medium", timeZone:"Asia/Seoul"});
const repository = id => `/projects/${encodeURIComponent(id)}`;

async function load(path, signal) {
  const response = await fetch(path, {signal});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const state = message => `<p class="lab-state">${escape(message)}</p>`;
const failure = `<div class="lab-state">자료를 불러오지 못했습니다. <button type="button" data-lab-retry>다시 시도</button></div>`;
const summary = (value, limit) => String(value).length > limit ? `${String(value).slice(0, limit).trimEnd()}…` : value;

function header(title, id, links) {
  return `<header class="lab-heading"><h2 id="${id}">${title}</h2><nav aria-label="${title} 관련 페이지">${links}</nav></header>`;
}

const discoveryViews = {
  latest:{label:"최근 업데이트", params:{sort:"updatedAt"}, href:"/search"},
  new:{label:"신규", params:{view:"new"}, href:"/new"},
  priority:{label:"추천·유망", params:{priority:"1", sort:"score"}, href:"/search?priority=1&sort=score"},
  trending:{label:"급상승", params:{view:"trending"}, href:"/trending"},
  underrated:{label:"저평가", params:{view:"underrated"}, href:"/underrated"},
  watchlist:{label:"관심 프로젝트", params:{view:"watchlist"}, href:"/watchlist"},
};

function projectRow(project, view) {
  const recordedAt = view === "new" ? project.firstPublicAt : project.updatedAt;
  const delta = view === "trending" ? project.growth?.stars?.delta : null;
  const topic = [project.category, project.language].filter(Boolean).map(value => `<span>${escape(value)}</span>`).join("");
  const description = project.summary?.length === 105 ? `${project.summary.trimEnd()}…` : project.summary;
  const metric = value => value == null ? "—" : number.format(value);
  return `<tr><td class="lab-project">
    <a href="${repository(project.id)}">${escape(project.repo)}</a>
    ${description ? `<p>${escape(description)}</p>` : ""}
    ${view === "priority" && project.scoreReason ? `<p class="lab-score-reason">${escape(project.scoreReason)}</p>` : ""}
    </td><td class="lab-topics">${topic || "—"}</td>
    <td class="lab-metric">${metric(project.stars)}${delta != null ? `<small class="lab-delta">${signed.format(delta)}</small>` : ""}</td>
    <td class="lab-metric">${metric(project.forks)}</td><td class="lab-metric">${metric(project.score)}</td>
    <td class="lab-date">${recordedAt && !Number.isNaN(Date.parse(recordedAt)) ? `<time datetime="${escape(recordedAt)}">${date.format(new Date(recordedAt))}</time>` : "—"}</td></tr>`;
}

export function mountDiscovery(root) {
  if (mounted.has(root)) return;
  mounted.add(root);
  root.classList.add("lab-section", "lab-discovery");
  root.setAttribute("aria-labelledby", "lab-discovery-title");
  const owner = document.documentElement.hasAttribute("data-radar-owner");
  root.innerHTML = `${header("오픈소스 탐색", "lab-discovery-title", '<a data-lab-all href="/search">프로젝트 전체 보기 <span aria-hidden="true">↗</span></a>')}
    <div class="lab-surface">
      <div class="lab-toolbar">
        <div class="lab-segment lab-views" role="group" aria-label="프로젝트 분류">
          ${Object.entries(discoveryViews).filter(([key]) => owner || key !== "watchlist").map(([key, view]) => `<button type="button" data-lab-view="${key}" aria-pressed="${key === "latest"}">${view.label}</button>`).join("")}
        </div>
        <form class="lab-search" role="search" aria-label="프로젝트 검색" action="/search">
          <span class="lab-search-icon" aria-hidden="true"></span><input name="q" type="search" aria-label="프로젝트 검색어" placeholder="저장소 또는 기술 검색" autocomplete="off"><button type="submit">검색</button>
        </form>
      </div>
      <div class="lab-status-line"><p class="lab-status" role="status"></p></div>
      <div class="lab-results" tabindex="0" role="region" aria-label="프로젝트 목록"></div>
      <footer class="lab-footer" hidden><button type="button" data-lab-page="prev">이전</button><span data-lab-page-count></span><button type="button" data-lab-page="next">다음</button></footer>
    </div>`;

  const form = root.querySelector("form");
  const result = root.querySelector(".lab-results");
  const status = root.querySelector(".lab-status");
  const footer = root.querySelector(".lab-footer");
  const previous = footer.querySelector('[data-lab-page="prev"]');
  const next = footer.querySelector('[data-lab-page="next"]');
  const all = root.querySelector("[data-lab-all]");
  const size = 8;
  let view = "latest";
  let query = "";
  let request;

  async function show(page = 1) {
    request?.abort();
    const current = new AbortController();
    request = current;
    const selected = discoveryViews[view];
    const params = new URLSearchParams({...selected.params, limit:String(size), page:String(page)});
    const link = new URL(selected.href, location.origin);
    if (query) {
      params.set("q", query);
      link.searchParams.set("q", query);
    }
    all.href = link.pathname + link.search;
    footer.hidden = true;
    result.setAttribute("aria-busy", "true");
    status.textContent = `${selected.label} · 불러오는 중`;
    result.innerHTML = state("프로젝트를 불러오는 중입니다.");
    try {
      const data = await load(`/api/projects?${params}`, current.signal);
      if (request !== current) return;
      status.textContent = `${selected.label} · ${number.format(data.total)}개`;
      result.innerHTML = data.items.length ? `<table class="lab-table"><thead><tr>
        <th scope="col">저장소</th><th scope="col">기술 분류</th><th scope="col">Stars</th><th scope="col">Forks</th><th scope="col">평가</th><th scope="col">${view === "new" ? "첫 공개" : "업데이트"}</th>
        </tr></thead><tbody>${data.items.map(project => projectRow(project, view)).join("")}</tbody></table>` : state(query ? "검색 조건에 맞는 프로젝트가 없습니다." : "이 분류에 등록된 프로젝트가 없습니다.");
      footer.hidden = page === 1 && !data.hasNext;
      previous.disabled = page === 1;
      next.disabled = !data.hasNext;
      footer.querySelector("[data-lab-page-count]").textContent = `${page} / ${Math.max(1, Math.ceil(data.total / size))}`;
      previous.onclick = () => show(page - 1);
      next.onclick = () => show(page + 1);
    } catch {
      if (request !== current) return;
      status.textContent = selected.label;
      result.innerHTML = failure;
      result.querySelector("[data-lab-retry]").onclick = () => show(page);
    } finally {
      if (request === current) result.setAttribute("aria-busy", "false");
    }
  }

  root.querySelector(".lab-views").addEventListener("click", event => {
    const button = event.target.closest("[data-lab-view]");
    if (!button || button.dataset.labView === view) return;
    view = button.dataset.labView;
    for (const entry of root.querySelectorAll("[data-lab-view]")) entry.setAttribute("aria-pressed", String(entry === button));
    query = form.elements.q.value.trim();
    show();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    query = form.elements.q.value.trim();
    show();
  });
  form.elements.q.addEventListener("input", () => {
    if (!form.elements.q.value && query) {
      query = "";
      show();
    }
  });
  show();
}

const groups = {relation:"결합 근거", application:"응용 기록", plan:"개발 방향"};
const modes = {board:"보드", flow:"연결 흐름", list:"목록"};
const defaultResearchMode = "flow";
const stages = {
  coreTechnologies:"핵심 기술", algorithms:"알고리즘", modules:"재사용 모듈",
  applications:"기술 응용", developmentPlan:"개발 방향", verification:"검증 기록",
};

function workflowPaths(canvas) {
  const svg = canvas.querySelector("svg");
  const nodes = Object.fromEntries([...canvas.querySelectorAll("[data-lab-node]")].map(node => [node.dataset.labNode, node]));
  const paths = [["first", "study"], ["study", "second"], ["study", "evidence"]].map(([start, end], index) => ({
    start, end, lines:[...svg.querySelectorAll(`[data-lab-wire="${index}"] path`)],
  }));
  let pending = 0;
  function draw() {
    pending = 0;
    const bounds = svg.getBoundingClientRect();
    if (!bounds.width || !bounds.height) {
      canvas.removeAttribute("data-lab-drawn");
      return;
    }
    svg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
    const stacked = getComputedStyle(canvas).getPropertyValue("--lab-flow-layout").trim() === "stacked";
    const boxes = Object.fromEntries(Object.entries(nodes).map(([key, node]) => [key, node.getBoundingClientRect()]));
    for (const {start, end, lines} of paths) {
      const a = boxes[start], b = boxes[end];
      const output = start === "study" ? (end === "evidence" ? .72 : .32) : .5;
      const x1 = (stacked ? a.left + a.width * output : a.right) - bounds.left;
      const y1 = (stacked ? a.bottom : a.top + a.height * output) - bounds.top;
      const x2 = (stacked ? b.left + b.width / 2 : b.left) - bounds.left;
      const y2 = (stacked ? b.top : b.top + b.height / 2) - bounds.top;
      const dx = stacked ? 0 : (x2 - x1) * .52;
      const dy = stacked ? (y2 - y1) * .52 : 0;
      const path = `M ${x1} ${y1} C ${x1 + dx} ${y1 + dy}, ${x2 - dx} ${y2 - dy}, ${x2} ${y2}`;
      for (const line of lines) {
        line.setAttribute("d", path);
      }
    }
    canvas.setAttribute("data-lab-drawn", "");
  }
  function schedule() {
    if (!pending) pending = requestAnimationFrame(draw);
  }
  const observer = new ResizeObserver(schedule);
  const scene = canvas.closest(".front-view");
  for (const node of [canvas, ...Object.values(nodes)]) observer.observe(node);
  const sceneObserver = new MutationObserver(schedule);
  if (scene) sceneObserver.observe(scene, {attributes:true, attributeFilter:["hidden"]});
  schedule();
  return () => {
    sceneObserver.disconnect();
    observer.disconnect();
    cancelAnimationFrame(pending);
  };
}

export function mountResearch(root) {
  if (mounted.has(root)) return;
  mounted.add(root);
  root.classList.add("lab-section", "lab-research");
  root.setAttribute("aria-labelledby", "lab-research-title");
  root.innerHTML = `${header("연결 연구", "lab-research-title", '<a href="/technical">심층 분석</a><a href="/applications">기술 응용</a><a href="/combinations">기술 결합</a><a href="/ideas">개발 기회 <span aria-hidden="true">↗</span></a>')}
    <div class="lab-surface">
      <div class="lab-toolbar lab-research-tools">
        <div class="lab-search"><span class="lab-search-icon" aria-hidden="true"></span><input type="search" aria-label="연구 검색어" placeholder="저장소 또는 결합 연구 검색" autocomplete="off"></div>
        <select aria-label="연구 분류"><option value="">전체 분류</option>${Object.entries(groups).map(([key, label]) => `<option value="${key}">${label}</option>`).join("")}</select>
        <div class="lab-segment lab-mode" role="tablist" aria-label="연구 뷰">
          ${Object.entries(modes).map(([key, label]) => `<button type="button" role="tab" id="lab-tab-${key}" data-lab-mode="${key}" aria-controls="lab-research-panel" aria-selected="${key === defaultResearchMode}" tabindex="${key === defaultResearchMode ? 0 : -1}"><span aria-hidden="true" class="lab-mode-icon lab-icon-${key}"></span>${label}</button>`).join("")}
        </div>
      </div>
      <div class="lab-status-line"><p class="lab-status" role="status"></p></div>
      <div class="lab-research-content" id="lab-research-panel" role="tabpanel" aria-labelledby="lab-tab-${defaultResearchMode}" tabindex="0"></div>
      <footer class="lab-footer" hidden><button type="button" data-lab-more>연구 더 불러오기</button></footer>
    </div>`;

  const projects = new Map();
  const records = [];
  const panel = root.querySelector(".lab-research-content");
  const filter = root.querySelector(".lab-research-tools select");
  const search = root.querySelector("input");
  const status = root.querySelector(".lab-status");
  const more = root.querySelector("[data-lab-more]");
  const tabs = [...root.querySelectorAll("[data-lab-mode]")];
  let page = 0, pending = false, failed = false, hasNext = false;
  let mode = defaultResearchMode, preferred, visibleRecord, activeStage = "relation", stopWires;

  function endpoints(item) {
    return (item.directionKnown ? [item.sourceId, item.targetId] : [item.from, item.to]).map(id => projects.get(id) ?? {id});
  }

  function projectLink(project, label = project.repo ?? project.id) {
    return project.id ? `<a href="${repository(project.id)}">${escape(label)}</a>` : `<span>저장소 미확인</span>`;
  }

  function evidence(item) {
    const values = [{key:"relation", label:"결합 근거", value:item.body}];
    for (const [index, project] of endpoints(item).entries()) {
      for (const [field, label] of Object.entries(stages)) {
        if (project[field]) values.push({key:`${index}-${field}`, label, value:project[field], project, index});
      }
    }
    return values;
  }

  function categories(item) {
    const repositories = endpoints(item);
    const labels = [];
    if (repositories.some(project => project.applications)) labels.push("application");
    if (repositories.some(project => project.developmentPlan)) labels.push("plan");
    if (item.body || !labels.length) labels.unshift("relation");
    return labels;
  }

  function matching() {
    const term = search.value.trim().toLocaleLowerCase();
    return records.filter(item => (!filter.value || categories(item).includes(filter.value)) &&
      [item.title, ...endpoints(item).map(project => project.repo ?? project.id), ...evidence(item).map(step => step.value)]
        .some(value => String(value ?? "").toLocaleLowerCase().includes(term)));
  }

  function card(item, column) {
    const repositories = endpoints(item);
    const key = column === "application" ? "applications" : "developmentPlan";
    const detail = !column || column === "relation" ? item.body : repositories.find(project => project[key])?.[key];
    return `<article class="lab-card" ${item === preferred ? "data-lab-selected" : ""}>
      <div class="lab-card-meta">${repositories.map(project => projectLink(project)).join(` <span aria-hidden="true">${item.directionKnown ? "→" : "·"}</span> `)}</div>
      <h3>${escape(item.title)}</h3>
      ${detail ? `<p>${escape(summary(detail, 130))}</p>` : ""}
      <button type="button" class="lab-card-flow" aria-label="${escape(item.title)} 연결 흐름" data-lab-open="${records.indexOf(item)}">연결 흐름 <span aria-hidden="true">↗</span></button>
    </article>`;
  }

  function board(items) {
    return `<div class="lab-board" ${filter.value ? "data-lab-filtered" : ""}>${Object.entries(groups).filter(([key]) => !filter.value || key === filter.value).map(([key, label]) => {
      const entries = items.filter(item => categories(item).includes(key));
      return `<section class="lab-lane" aria-label="${label}"><h3 class="lab-lane-title"><i aria-hidden="true" data-lab-group="${key}"></i>${label}<span>${number.format(entries.length)}</span></h3>
        <div class="lab-lane-cards">${entries.length ? entries.map(item => card(item, key)).join("") : state("등록된 항목이 없습니다.")}</div></section>`;
    }).join("")}</div>`;
  }

  function renderEvidence(item) {
    const choices = evidence(item);
    const current = choices.find(step => step.key === activeStage) ?? choices[0];
    const node = panel.querySelector('[data-lab-node="evidence"]');
    const heading = `<small class="lab-node-label"><i aria-hidden="true"></i>선택한 연구 근거</small>`;
    node.innerHTML = `${heading}<div class="lab-evidence-detail"><h4>${escape(current.label)}</h4>
      <p>${escape(current.value || "상세 기록이 없습니다.")}</p>${current.project ? projectLink(current.project, "저장소 상세 보기 ↗") : ""}</div>`;
    for (const button of panel.querySelectorAll("[data-lab-stage]")) button.setAttribute("aria-pressed", String(button.dataset.labStage === current.key));
    const activeNodes = current.index == null ? ["first", "second"] : [current.index === 0 ? "first" : "second"];
    for (const element of panel.querySelectorAll("[data-lab-node], [data-lab-wire]")) {
      const wire = element.dataset.labWire;
      const active = wire == null ? ["study", "evidence", ...activeNodes].includes(element.dataset.labNode)
        : wire === "2" || activeNodes.includes(wire === "0" ? "first" : "second");
      element.toggleAttribute("data-lab-active", active);
    }
  }

  function flow(item, items) {
    const repositories = endpoints(item);
    const choices = evidence(item);
    const labels = item.directionKnown ? ["입력 저장소", "관련 저장소"] : ["저장소 A", "저장소 B"];
    const node = (project, index) => {
      const count = choices.filter(step => step.index === index).length;
      return `<article class="lab-node lab-repo-node" data-lab-node="${index === 0 ? "first" : "second"}">
        <small class="lab-node-label"><i aria-hidden="true"></i>${labels[index]}</small>
        <h4>${projectLink(project)}</h4><p class="lab-node-count">${count ? `분석 근거 ${number.format(count)}개` : "등록된 기술 분석 없음"}</p></article>`;
    };
    return `<div class="lab-flow-controls"><label>연구 대상 <select data-lab-target>${items.map(record => `<option value="${records.indexOf(record)}" ${item === record ? "selected" : ""}>${escape(record.title)}</option>`).join("")}</select></label>
      <span class="lab-direction"><i aria-hidden="true"></i>${item.directionKnown ? "방향 기록됨" : "방향 미기록"}</span></div>
      <div class="lab-canvas" ${item.directionKnown ? "data-lab-directed" : ""}>
        <svg class="lab-wires" aria-hidden="true" focusable="false" preserveAspectRatio="none"><defs><marker id="lab-wire-arrow" markerWidth="9" markerHeight="9" orient="auto" refX="9" refY="4.5"><path d="M1 1 7 4.5 1 8" fill="none" stroke="currentColor"/></marker></defs>
          ${[0,1,2].map(index => {
            const directed = item.directionKnown && index < 2;
            return `<g data-lab-wire="${index}" ${directed ? "data-lab-wire-directed" : ""}><path class="lab-wire-base" ${directed ? 'marker-end="url(#lab-wire-arrow)"' : ""}/><path class="lab-wire-pulse" pathLength="100"/>${directed ? "" : '<path class="lab-wire-pulse lab-wire-return" pathLength="100"/>'}</g>`;
          }).join("")}</svg>
        ${node(repositories[0], 0)}
        <article class="lab-node lab-study" data-lab-node="study"><span class="lab-study-port" aria-hidden="true"></span><small class="lab-node-label"><i aria-hidden="true"></i>저장된 기술 분석</small><h4>${escape(item.title)}</h4>
          <div class="lab-steps" role="group" aria-label="분석 단계">${choices.map((step, index) => `<button type="button" data-lab-stage="${step.key}" aria-pressed="false"><span class="lab-step-index" aria-hidden="true">${String(index + 1).padStart(2,"0")}</span><span class="lab-step-name">${escape(step.label)}${step.index != null ? `<small>${labels[step.index]}</small>` : ""}</span></button>`).join("")}</div></article>
        <div class="lab-output">
          ${node(repositories[1], 1)}
          <article class="lab-node lab-evidence" data-lab-node="evidence" aria-live="polite" aria-atomic="true"></article>
        </div>
      </div>`;
  }

  function render() {
    stopWires?.();
    stopWires = undefined;
    const items = matching();
    const selected = items.includes(preferred) ? preferred : items[0];
    if (selected !== visibleRecord) {
      activeStage = "relation";
      visibleRecord = selected;
    }
    panel.setAttribute("aria-labelledby", `lab-tab-${mode}`);
    panel.setAttribute("aria-busy", String(pending));
    if (!page && pending) panel.innerHTML = state("기술 연결을 불러오는 중입니다.");
    else if (!page && failed) panel.innerHTML = failure;
    else if (!items.length) panel.innerHTML = state(records.length ? "검색 조건에 맞는 기술 연결이 없습니다." : "등록된 기술 연결이 없습니다.");
    else if (mode === "board") panel.innerHTML = board(items);
    else if (mode === "list") panel.innerHTML = `<div class="lab-research-list">${items.map(item => card(item)).join("")}</div>`;
    else {
      panel.innerHTML = flow(selected, items);
      renderEvidence(selected);
      stopWires = workflowPaths(panel.querySelector(".lab-canvas"));
    }
    status.textContent = page ? `일치 ${number.format(items.length)}건 · 불러온 연결 ${number.format(records.length)}건` : "";
    more.parentElement.hidden = !hasNext && !(failed && page);
    more.disabled = pending;
    more.textContent = pending ? "불러오는 중" : failed ? "다시 시도" : "연구 더 불러오기";
  }

  function activate(nextMode, focus) {
    mode = nextMode;
    for (const tab of tabs) {
      const active = tab.dataset.labMode === mode;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute("aria-selected", String(active));
      if (active && focus) tab.focus({preventScroll:true});
    }
    render();
  }

  async function nextPage() {
    if (pending) return;
    pending = true;
    failed = false;
    if (!page) render();
    more.disabled = true;
    more.textContent = "불러오는 중";
    try {
      const result = await load(`/api/relations?view=research&limit=12&relationPage=${page + 1}`);
      for (const project of result.projects) projects.set(project.id, project);
      records.push(...result.items);
      page++;
      hasNext = result.hasNext;
    } catch {
      failed = true;
    } finally {
      pending = false;
      render();
    }
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const {labMode, labOpen, labStage} = button.dataset;
    if (labMode) activate(labMode, false);
    else if (labOpen != null) {
      preferred = records[Number(labOpen)];
      activeStage = "relation";
      activate("flow", false);
      panel.querySelector("[data-lab-target]")?.focus({preventScroll:true});
    } else if (labStage) {
      activeStage = labStage;
      renderEvidence(records[Number(panel.querySelector("[data-lab-target]").value)]);
    } else if (button === more || button.hasAttribute("data-lab-retry")) nextPage();
  });
  root.querySelector(".lab-mode").addEventListener("keydown", event => {
    const index = tabs.indexOf(event.target);
    const offset = {ArrowLeft:-1, ArrowRight:1, Home:-index, End:tabs.length - index - 1}[event.key];
    if (index < 0 || offset == null) return;
    event.preventDefault();
    activate(tabs[(index + offset + tabs.length) % tabs.length].dataset.labMode, true);
  });
  panel.addEventListener("change", event => {
    if (!event.target.hasAttribute("data-lab-target")) return;
    preferred = records[Number(event.target.value)];
    activeStage = "relation";
    render();
    panel.querySelector("[data-lab-target]")?.focus({preventScroll:true});
  });
  search.addEventListener("input", render);
  filter.addEventListener("change", render);
  nextPage();
}
