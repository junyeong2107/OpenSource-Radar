const mounted = new WeakSet();
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[char]);
const number = new Intl.NumberFormat("ko-KR");
const signed = new Intl.NumberFormat("ko-KR", {signDisplay:"exceptZero"});
const date = new Intl.DateTimeFormat("ko-KR", {dateStyle:"medium", timeZone:"Asia/Seoul"});
const repository = id => `/projects/${encodeURIComponent(id)}`;
const metric = value => value == null ? "—" : number.format(value);

async function load(path, signal) {
  const response = await fetch(path, {signal});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const state = message => `<p class="lab-state">${escape(message)}</p>`;
const failure = `<div class="lab-state">자료를 불러오지 못했습니다. <button type="button" data-lab-retry>다시 시도</button></div>`;

function header(title, id, links) {
  return `<header class="lab-heading"><h2 id="${id}">${title}</h2><nav aria-label="${title} 관련 페이지">${links}</nav></header>`;
}

const discoveryViews = {
  latest:{label:"최근 업데이트", params:{sort:"updatedAt"}, href:"/search"},
  new:{label:"신규", params:{view:"new"}, href:"/new"},
  priority:{label:"추천·유망", params:{priority:"1", sort:"score"}, href:"/search?priority=1&sort=score",
    description:"최우선 검토로 지정된 프로젝트를 평가 점수가 높은 순으로 표시합니다."},
  trending:{label:"급상승", params:{view:"trending"}, href:"/trending"},
  underrated:{label:"저평가", params:{view:"underrated"}, href:"/underrated",
    description:"저평가로 지정된 프로젝트를 최근 갱신순으로 표시합니다. Star 수나 점수로 자동 분류하지 않습니다."},
  watchlist:{label:"관심 프로젝트", params:{view:"watchlist"}, href:"/watchlist"},
};

function projectRow(project, view) {
  const recordedAt = view === "new" ? project.firstPublicAt : project.updatedAt;
  const delta = view === "trending" ? project.growth?.stars?.delta : null;
  const topic = [project.category, project.language].filter(Boolean).map(value => `<span>${escape(value)}</span>`).join("");
  const description = project.summary?.length === 105 ? `${project.summary.trimEnd()}…` : project.summary;
  return `<tr><td class="lab-project">
    <a href="${repository(project.id)}">${escape(project.repo)}</a>
    ${description ? `<p>${escape(description)}</p>` : ""}
    ${view === "priority" && project.scoreReason ? `<p class="lab-score-reason">${escape(project.scoreReason)}</p>` : ""}
    </td><td class="lab-topics">${topic || "—"}</td>
    <td class="lab-metric">${metric(project.stars)}${delta != null ? `<small class="lab-delta">${signed.format(delta)}</small>` : ""}</td>
    <td class="lab-metric">${metric(project.forks)}</td><td class="lab-metric">${metric(project.score)}
    ${discoveryViews[view].description ? `<a class="lab-evaluation-link" href="${repository(project.id)}" aria-label="${escape(project.repo)} 평가 근거">평가 근거</a>` : ""}</td>
    <td class="lab-date">${recordedAt && !Number.isNaN(Date.parse(recordedAt)) ? `<time datetime="${escape(recordedAt)}">${date.format(new Date(recordedAt))}</time>` : "—"}</td></tr>`;
}

function projectCard(project, view) {
  const delta=view==="trending" ? project.growth?.stars?.delta : null;
  return `<article class="lab-project-card"><div class="lab-card-meta">
    ${project.category ? `<button type="button" data-lab-category="${escape(project.category)}">${escape(project.category)}</button>` : ""}
    ${project.language ? `<span>${escape(project.language)}</span>` : ""}</div>
    <h3><a href="${repository(project.id)}">${escape(project.repo)}</a></h3>
    ${project.summary ? `<p>${escape(project.summary)}${project.summary.length===105?"…":""}</p>` : ""}
    ${view==="priority" && project.scoreReason ? `<p>${escape(project.scoreReason)}</p>` : ""}
    <dl><div><dt>Stars</dt><dd>${metric(project.stars)}${delta!=null ? ` <small>${signed.format(delta)}</small>` : ""}</dd></div>
    <div><dt>Forks</dt><dd>${metric(project.forks)}</dd></div>
    <div><dt>평가</dt><dd>${metric(project.score)}</dd></div></dl>
    ${discoveryViews[view].description ? `<a class="lab-evaluation-link" href="${repository(project.id)}">${escape(project.repo)} 평가 근거</a>` : ""}</article>`;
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
      <div class="lab-status-line">
        <p class="lab-status" role="status"></p>
        <p class="lab-classification-guide" hidden></p>
        <div class="lab-layout-tools">
          <button type="button" data-lab-category="" data-lab-category-clear hidden></button>
          <div class="lab-segment" role="group" aria-label="표시 방식"><button type="button" data-lab-layout="table" aria-pressed="true">비교 표</button><button type="button" data-lab-layout="cards" aria-pressed="false">요약 카드</button></div>
        </div>
      </div>
      <div class="lab-results" tabindex="0" role="region" aria-label="프로젝트 목록"></div>
      <footer class="lab-footer" hidden><button type="button" data-lab-page="prev">이전</button><span data-lab-page-count></span><button type="button" data-lab-page="next">다음</button></footer>
    </div>`;

  const form = root.querySelector("form");
  const result = root.querySelector(".lab-results");
  const status = root.querySelector(".lab-status");
  const guide = root.querySelector(".lab-classification-guide");
  const footer = root.querySelector(".lab-footer");
  const previous = footer.querySelector('[data-lab-page="prev"]');
  const next = footer.querySelector('[data-lab-page="next"]');
  const all = root.querySelector("[data-lab-all]");
  const size = 8;
  const saved = history.state?.discoverySearch;
  let view = Object.hasOwn(discoveryViews, saved?.view) && (owner || saved.view !== "watchlist") ? saved.view : "latest";
  let query = saved?.query ?? "";
  let layout=saved?.layout==="cards"?"cards":"table";
  let category=saved?.category??"", visibleData;
  form.elements.q.value = query;
  let request;

  function remember(page) {
    history.replaceState({...history.state, discoverySearch:{view,query,page,layout,category}}, "");
  }

  function render(data) {
    for(const button of root.querySelectorAll("[data-lab-layout]")) {
      button.setAttribute("aria-pressed",String(button.dataset.labLayout===layout));
    }
    if(!data?.items.length) return;
    result.innerHTML = layout==="cards" ? `<div class="lab-project-cards">${data.items.map(p=>projectCard(p,view)).join("")}</div>` :
      `<table class="lab-table"><thead><tr><th scope="col">저장소</th><th scope="col">기술 분류</th>
        <th scope="col">Stars</th><th scope="col">Forks</th><th scope="col">평가</th><th scope="col">${view==="new"?"첫 공개":"업데이트"}</th>
      </tr></thead><tbody>${data.items.map(p=>projectRow(p,view)).join("")}</tbody></table>`;
  }

  async function show(page = 1) {
    remember(page);
    for (const button of root.querySelectorAll("[data-lab-view]")) {
      button.setAttribute("aria-pressed", String(button.dataset.labView === view));
    }
    request?.abort();
    const current = new AbortController();
    request = current;
    const selected = discoveryViews[view];
    guide.textContent = selected.description ?? "";
    guide.hidden = !selected.description;
    const params = new URLSearchParams({...selected.params, limit:String(size), page:String(page)});
    const link = new URL(selected.href, location.origin);
    if(category) {
      params.set("category",category);
      link.searchParams.set("category",category);
    }
    const clear=root.querySelector("[data-lab-category-clear]");
    clear.hidden=!category;
    clear.textContent=category ? `${category} 조건 해제` : "";
    if (query) {
      params.set("q", query);
      link.searchParams.set("q", query);
    }
    all.href = link.pathname + link.search;
    footer.hidden = true;
    result.setAttribute("aria-busy", "true");
    visibleData=undefined;
    status.textContent = `${selected.label} · 불러오는 중`;
    result.innerHTML = state("프로젝트를 불러오는 중입니다.");
    try {
      const data = await load(`/api/projects?${params}`, current.signal);
      if (request !== current) return;
      status.textContent = `${selected.label} · ${number.format(data.total)}개`;
      visibleData=data;
      if(!data.items.length) result.innerHTML=state(query||category ? "검색 조건에 맞는 프로젝트가 없습니다." : "이 분류에 등록된 프로젝트가 없습니다.");
      render(data);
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

  root.addEventListener("click",event=>{
    const toggle=event.target.closest("[data-lab-layout]");
    if(toggle && layout!==toggle.dataset.labLayout) {
      layout=toggle.dataset.labLayout;
      remember(history.state?.discoverySearch?.page??1);
      render(visibleData);
    }
    const filter=event.target.closest("[data-lab-category]");
    if(filter && category!==filter.dataset.labCategory) {
      category=filter.dataset.labCategory;
      show();
    }
  });
  root.querySelector(".lab-views").addEventListener("click", event => {
    const button = event.target.closest("[data-lab-view]");
    if (!button || button.dataset.labView === view) return;
    view = button.dataset.labView;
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
  return show(saved?.page);
}
