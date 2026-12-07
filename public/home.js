const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const route = (kind, id) => "/" + kind + "/" + encodeURIComponent(id);
const date = new Intl.DateTimeFormat("ko-KR", {dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Seoul"});
const number = new Intl.NumberFormat("ko-KR");
const reportTypes = {daily:"일간 동향",weekly:"주간 연구",monthly:"월간 연구",deep:"심층 분석",urgent:"긴급 보고"};
const load = async path => {
  const response = await fetch(path);
  if (!response.ok) throw new Error("자료 요청에 실패했습니다.");
  return response.json();
};
const message = text => `<p class="home-state">${escape(text)}</p>`;
const error = '<p class="home-state">자료를 불러오지 못했습니다.<br><button type="button" data-retry>다시 시도</button></p>';

// Keep an explicit section link in place while the sections above it finish loading.
const sectionHashes = new Set(["#discovery","#research","#workspace"]);
let anchorTarget = sectionHashes.has(location.hash) ? location.hash : "";
let anchorFrame;
function alignSection() {
  if (!anchorTarget) return;
  cancelAnimationFrame(anchorFrame);
  anchorFrame = requestAnimationFrame(() => {
    if (anchorTarget) $(anchorTarget)?.scrollIntoView({block:"start"});
  });
}
window.addEventListener("hashchange", () => {
  anchorTarget = sectionHashes.has(location.hash) ? location.hash : "";
  alignSection();
});
const releaseAnchor = () => { anchorTarget = ""; };
for (const event of ["wheel","touchmove","pointerdown"]) document.addEventListener(event,releaseAnchor,{passive:true});
document.addEventListener("keydown", event => {
  if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)) releaseAnchor();
});
document.addEventListener("click", event => {
  const href = event.target.closest("a")?.getAttribute("href");
  if (sectionHashes.has(href)) {
    anchorTarget = href;
    alignSection();
  }
});

function onApproach(section, callback) {
  if (!("IntersectionObserver" in window)) return callback();
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      callback();
    }
  }, {rootMargin:"140px"});
  observer.observe(section);
}

const views = {
  latest:{params:"sort=updatedAt",href:"/search"},
  new:{params:"view=new",href:"/new"},
  priority:{params:"priority=1&sort=score",href:"/search?priority=1&sort=score"},
  trending:{params:"view=trending",href:"/trending"},
  underrated:{params:"view=underrated",href:"/underrated"},
  watchlist:{params:"view=watchlist",href:"/watchlist"}
};
const discovery = $("#discovery");
const discoveryResults = $("#discovery-results");
let view = "latest";
let started = false;
let version = 0;

async function showDiscovery() {
  started = true;
  const stamp = ++version, selectedView = view, config = views[selectedView];
  $("#discovery-all").href = config.href;
  discoveryResults.innerHTML = message("프로젝트를 불러오는 중입니다.");
  try {
    const {items} = await load("/api/projects?limit=5&" + config.params);
    if (stamp !== version) return;
    discoveryResults.innerHTML = items.length ? items.map(p => {
      const tech = [p.category,p.language].filter(Boolean).join(" · ");
      const stats = [["Star",p.stars],["Fork",p.forks]].filter(([,n]) => n != null)
        .map(([name,n]) => name + " " + number.format(n)).join(" · ");
      let reason = p.scoreReason;
      if (!reason && selectedView === "priority" && p.score != null) reason = "우선 검토 대상 · 평가 " + number.format(p.score) + "점";
      return `<article class="project-row"><div>
        ${tech ? `<small class="topic">${escape(tech)}</small>` : ""}
        <h3><a href="${route("projects",p.id)}">${escape(p.repo)}</a></h3>
        ${p.summary ? `<p>${escape(p.summary)}</p>` : ""}
        ${selectedView === "priority" && reason ? `<p>${escape(reason)}</p>` : ""}
        </div><span class="stats">${escape(stats)}</span></article>`;
    }).join("") : message("이 분류에 저장된 프로젝트가 없습니다.");
  } catch {
    if (stamp === version) discoveryResults.innerHTML = error;
  } finally {
    if (stamp === version) alignSection();
  }
}

discovery.addEventListener("click", event => {
  const button = event.target.closest("[data-view]");
  if (event.target.closest("[data-retry]")) return showDiscovery();
  if (!button || (button.dataset.view === view && started)) return;
  view = button.dataset.view;
  for (const entry of discovery.querySelectorAll("[data-view]")) entry.setAttribute("aria-pressed", String(entry === button));
  showDiscovery();
});
onApproach(discovery, () => { if (!started) showDiscovery(); });

const research = $("#research-results");
function researchFlow(relation, projects) {
  const endpoints = [projects.get(relation.from),projects.get(relation.to)];
  if (!endpoints.every(Boolean)) return "";
  const details = p => [p.coreTechnologies,p.algorithms,p.modules,p.applications,p.developmentPlan].filter(Boolean).length;
  const [source,target] = endpoints.sort((a,b) => details(b) - details(a));
  const analysis = [source.coreTechnologies,source.algorithms,source.modules].filter(Boolean).join(" · ");
  const application = source.applications;
  const opportunity = source.developmentPlan;
  const stage = (label, content) => `<li><small>${label}</small>${content}</li>`;
  const link = (p, label) => `<a href="${route("projects",p.id)}">${escape(label ?? p.repo)}</a>`;
  return `<ol class="research-flow">
    ${stage("분석한 오픈소스",link(source) + (source.verification ? `<p>${escape(source.verification)}</p>` : ""))}
    ${analysis ? stage("핵심 기술·재사용 모듈",`<p>${escape(analysis)}</p>` + link(source,"분석 보기")) : ""}
    ${application ? stage("기술 응용",`<p>${escape(application)}</p>` + link(source,"응용 내용 보기")) : ""}
    ${stage("기술 결합",`<strong>${escape(relation.title)}</strong>${relation.body ? `<p>${escape(relation.body)}</p>` : ""}` + link(target))}
    ${opportunity ? stage("개발 방향",`<p>${escape(opportunity)}</p>` + link(source,"개발 계획 보기")) : ""}
  </ol>`;
}

async function showResearch() {
  try {
    const {items,projects} = await load("/api/relations?view=research&limit=3");
    const names = new Map(projects.map(project => [project.id,project]));
    research.innerHTML = items.map(item => researchFlow(item,names)).join("") || message("등록된 기술 연결이 없습니다. 기술 분석과 개별 응용 연구는 위 메뉴에서 확인할 수 있습니다.");
  } catch {
    research.innerHTML = error;
  } finally {
    alignSection();
  }
}
research.addEventListener("click", event => { if (event.target.closest("[data-retry]")) showResearch(); });
onApproach($("#research"), showResearch);

const folders = $("#report-folders");
const outcomes = $("#outcome-cards");
function reportMeta(report) {
  const published = report.publishedAt && !Number.isNaN(Date.parse(report.publishedAt))
    ? `<time datetime="${escape(report.publishedAt)}">${date.format(new Date(report.publishedAt))}</time>` : "";
  const count = Array.isArray(report.linkedProjects) ? "프로젝트 " + number.format(report.linkedProjects.length) + "개" : "";
  return [escape(reportTypes[report.type] ?? report.type),published,count].filter(Boolean).join(" · ");
}

async function showWorkspace() {
  try {
    const {items} = await load("/api/reports?view=workspace&limit=6");
    folders.innerHTML = items.map(r => `<a class="report-folder" href="${route("reports",r.id)}">
      <strong>${escape(r.title)}</strong><span class="report-meta">${reportMeta(r)}</span></a>`).join("")
      || message("등록된 보고서가 없습니다.");
    outcomes.innerHTML = items.filter(r => r.summary?.trim()).map(r => `<article class="outcome">
      <small class="report-meta">${escape(reportTypes[r.type] ?? r.type)}</small>
      <h4><a href="${route("reports",r.id)}">${escape(r.title)}</a></h4><p>${escape(r.summary)}</p>
      ${r.linkedProjects?.length ? `<div class="outcome-projects">${r.linkedProjects.map(p => `<a href="${route("projects",p.id)}">${escape(p.repo)}</a>`).join("")}</div>` : ""}
      </article>`).join("") || message("요약이 등록된 최근 보고서가 없습니다.");
  } catch {
    folders.innerHTML = error;
    outcomes.replaceChildren();
  } finally {
    alignSection();
  }
}
folders.addEventListener("click", event => { if (event.target.closest("[data-retry]")) showWorkspace(); });
onApproach($("#workspace"), showWorkspace);

const intro = $("#intro");
const assembly = $(".assembly");
let visible = true;
const pause = () => intro.toggleAttribute("data-paused", document.hidden || !visible);
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    pause();
  }).observe(intro);
}
document.addEventListener("visibilitychange", pause);
let game, loadingGame;
function prepareGame() {
  loadingGame ??= import("/assembly.js").then(module => {
    game = module.setupAssembly(assembly);
    return game;
  }).catch(() => { loadingGame = undefined; });
  return loadingGame;
}
assembly.addEventListener("pointerover", event => {
  if (event.target.closest("[data-piece]") && event.pointerType === "mouse") prepareGame();
});
assembly.addEventListener("focusin", event => {
  if (event.target.closest("[data-piece]")) prepareGame();
});
assembly.addEventListener("click", async event => {
  const piece = event.target.closest("[data-piece]");
  if (piece && !game) (await prepareGame())?.select(piece);
});
