const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const route = (kind, id) => "/" + kind + "/" + encodeURIComponent(id);
const date = new Intl.DateTimeFormat("ko-KR", {dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Seoul"});
const day = new Intl.DateTimeFormat("ko-KR", {dateStyle:"medium",timeZone:"Asia/Seoul"});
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
const sectionHashes = new Set(["#intro","#discovery","#research","#workspace"]);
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

const sceneLinks = [...document.querySelectorAll(".scene-index a")];
if ("IntersectionObserver" in window) {
  const scenes = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const shown = entry.isIntersecting;
      entry.target.toggleAttribute("data-visible",shown);
      if (shown) {
        const active = "#"+entry.target.id;
        for (const link of sceneLinks) {
          if (link.hash===active) link.setAttribute("aria-current","location");
          else link.removeAttribute("aria-current");
        }
      }
    }
  },{rootMargin:"-24% 0px -64% 0px"});
  for (const hash of sectionHashes) scenes.observe($(hash));
}
document.addEventListener("visibilitychange",()=>document.documentElement.toggleAttribute("data-tab-hidden",document.hidden));

function onApproach(section, callback, rootMargin="140px") {
  if (!("IntersectionObserver" in window)) return callback();
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      callback();
    }
  }, {rootMargin});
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
    discoveryResults.innerHTML = items.length ? items.map((p,index) => {
      const tech = [p.category,p.language].filter(Boolean).join(" · ");
      const stats = [["Star",p.stars],["Fork",p.forks]].filter(([,n]) => n != null)
        .map(([name,n]) => name + " " + number.format(n)).join(" · ");
      let reason = p.scoreReason;
      if (!reason && selectedView === "priority" && p.score != null) reason = "우선 검토 대상 · 평가 " + number.format(p.score) + "점";
      return `<article class="project-row" ${index===0?"data-featured":""}><div>
        ${tech ? `<small class="topic">${escape(tech)}</small>` : ""}
        <h3><a href="${route("projects",p.id)}">${escape(p.repo)}</a></h3>
        ${p.summary ? `<p>${escape(p.summary.length===105 ? p.summary.replace(/\s+\S*$/,"") + "…" : p.summary)}</p>` : ""}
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
onApproach(discovery, () => { if (!started) showDiscovery(); }, "-12px 0px");

const research = $("#research-results");
async function showResearch() {
  try {
    const {setupResearch} = await import("/research.js");
    setupResearch(research,{load,escape,route,message,error,alignSection});
  } catch {
    const panel=research.querySelector("#research-panel");
    panel.innerHTML=error;
    panel.querySelector("[data-retry]").addEventListener("click",showResearch,{once:true});
  }
}
onApproach($("#research"), showResearch);

const folders = $("#report-folders");
const outcomes = $("#outcome-cards");
function reportMeta(report) {
  const published = report.publishedAt && !Number.isNaN(Date.parse(report.publishedAt))
    ? `<time datetime="${escape(report.publishedAt)}" title="${date.format(new Date(report.publishedAt))}">${day.format(new Date(report.publishedAt))}</time>` : "";
  const count = Array.isArray(report.linkedProjects) ? "프로젝트 " + number.format(report.linkedProjects.length) + "개" : "";
  const internal = /^phase\d/i.test(report.id) || /^phase\s*\d/i.test(report.title);
  return `<span>${escape(internal?"개발·운영":reportTypes[report.type] ?? report.type)}</span>${published}${count?`<span>${count}</span>`:""}`;
}

async function showWorkspace() {
  try {
    const [{items},ideas] = await Promise.all([
      load("/api/reports?view=workspace&limit=6"),
      load("/api/ideas?limit=6").catch(()=>null),
    ]);
    folders.innerHTML = items.map(r => `<a class="report-folder" href="${route("reports",r.id)}">
      <strong>${escape(r.title)}</strong><span class="report-meta">${reportMeta(r)}</span></a>`).join("")
      || message("등록된 보고서가 없습니다.");
    const names = new Map((ideas?.projects ?? []).map(project=>[project.id,project]));
    const types = {application:"응용 연구",combination:"결합 연구",monetization:"수익화 연구",development:"개발 아이디어"};
    const states = {pending:"검토 대기",review:"검토 중",candidate:"개발 후보",building:"개발 진행",hold:"보류",excluded:"제외"};
    outcomes.innerHTML = ideas?.items.map(idea => {
      const linked = idea.projectIds.map(id=>names.get(id)).filter(Boolean);
      const related = items.filter(report=>report.linkedProjects?.some(project=>idea.projectIds.includes(project.id)));
      return `<article class="outcome"><small class="report-meta">${escape(types[idea.type] ?? "연구 아이디어")}${idea.status ? " · "+escape(states[idea.status] ?? "") : ""}</small>
        <h4><a href="/search?q=${encodeURIComponent(idea.title)}">${escape(idea.title)}</a></h4>
        ${idea.body ? `<p>${escape(idea.body)}</p>` : ""}
        <div class="outcome-projects">${linked.map(p=>`<a href="${route("projects",p.id)}">${escape(p.repo)}</a>`).join("")}
        ${related.length ? `<a href="${route("reports",related[0].id)}">관련 보고서</a>` : ""}</div></article>`;
    }).join("") || message(ideas?"등록된 연구 결과가 없습니다.":"연구 결과를 불러오지 못했습니다.");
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
const pause = () => {
  intro.toggleAttribute("data-paused", document.hidden || !visible);
  game?.setPaused(intro.hasAttribute("data-paused"));
};
let game, loadingGame;
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .01;
    pause();
  },{threshold:.01}).observe(intro);
}
document.addEventListener("visibilitychange", pause);
function prepareGame() {
  loadingGame ??= import("/assembly.js").then(module => {
    game = module.setupAssembly(assembly);
    pause();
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
// Capture the initial gesture while the optional module is still in flight.
assembly.addEventListener("pointerdown", event => {
  const piece = event.target.closest("[data-piece]");
  if (game || !piece || event.pointerType === "touch" || event.button !== 0) return;
  const start = {pointerId:event.pointerId,clientX:event.clientX,clientY:event.clientY};
  let last, end;
  function track(update) {
    if (update.pointerId !== start.pointerId) return;
    if (update.type === "pointermove") last = update;
    else {
      end = update;
      stop();
    }
  }
  const events = ["pointermove","pointerup","pointercancel","lostpointercapture"];
  function stop() {
    for (const name of events) assembly.removeEventListener(name,track);
  }
  for (const name of events) assembly.addEventListener(name,track);
  piece.setPointerCapture(start.pointerId);
  prepareGame().then(loaded => {
    stop();
    if (end && end.type !== "pointerup") return;
    loaded?.resumeDrag(piece,start,last,end);
  });
});
assembly.addEventListener("click", async event => {
  const piece = event.target.closest("[data-piece]");
  if (piece && !game) (await prepareGame())?.select(piece);
});
