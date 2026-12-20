import {blocksNavigation, createScrollMemory, keyboardClick, routeKey, setCurrentRail, setupWheelNavigation} from "/phase64-navigation.js";

const workScenes = ["discovery", "research", "workspace"];
const pieces = "[data-intro-piece], [data-intro-berth]";
const pageRoutes = /^\/(?:(?:projects|reports)\/[a-zA-Z0-9._:%-]+|overview|new|trending|underrated|dashboard|database|technical|applications|combinations|monetization|ideas|watchlist|reports|operations|search)$/;

function readScene() {
  if (location.pathname !== "/") return "page";
  const hash = location.hash.slice(1);
  return workScenes.includes(hash) ? hash : "intro";
}

function currentMenu(name, path, link) {
  if (name !== "page") return link.dataset.section === name;
  if (path.startsWith("/reports/")) return link.dataset.workspacePage === "reports";
  if (path.startsWith("/projects/") || ["/new", "/trending", "/underrated"].includes(path)) {
    return link.dataset.section === "discovery";
  }
  if (["/technical", "/applications", "/combinations", "/monetization"].includes(path)) {
    return link.dataset.section === "research";
  }
  return link.dataset.workspacePage === path.slice(1);
}

export function setupScenes(mount, {loadPage, rememberContent, updatePageToolbar}) {
  const {body} = document;
  const header = document.querySelector(".front-top");
  const app = document.querySelector(".front-app");
  const veil = document.querySelector(".scene-veil");
  const rail = app.querySelector(".workspace-rail");
  const main = document.getElementById("content");
  const sections = new Map(["intro", ...workScenes].map(name => [name, document.getElementById(name)]));
  sections.set("page", main);
  const intro = sections.get("intro");
  const skip = document.querySelector(".skip");
  const scroll = createScrollMemory();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current, displayed, pending, transition, animation;
  let dragPointer = null;
  let touch;

  function rememberCurrent() {
    if (current === "page") rememberContent();
    else if (current && current !== "intro") {
      const position=sections.get(current).scrollTop;
      scroll.save(displayed.key, position);
      if (displayed.scrollKey) scroll.save(displayed.scrollKey, position);
    }
  }
  window.addEventListener("pagehide", rememberCurrent);

  function render(request, update) {
    const {name, key, path, focus} = request;
    const section = sections.get(name);
    current = name;
    displayed = request;
    document.documentElement.removeAttribute("data-workspace-entry");
    body.dataset.scene = name;
    header.hidden = name !== "intro";
    app.hidden = name === "intro";
    skip.href = "#" + section.id;
    for (const [id, view] of sections) view.hidden = id !== name;
    setCurrentRail(rail, link => currentMenu(name, path, link));
    updatePageToolbar(path);
    if (update) update();
    if (name !== "page") {
      let scrollKey=key;
      if (name === "workspace") {
        const entry=history.state?.archiveEntry;
        if (entry) scrollKey=request.scrollKey=key+"#"+entry;
        else {
          const id=crypto.randomUUID();
          history.replaceState({...history.state, archiveEntry:id}, "");
          request.scrollKey=key+"#"+id;
        }
      }
      const restored = scroll.read(scrollKey);
      section.scrollTop = restored;
      document.title = "OpenSource Radar";
      const ready = mount(name);
      const before = section.scrollTop;
      if (before !== restored) {
        void Promise.resolve(ready).then(() => {
          if (displayed === request && section.scrollTop === before) section.scrollTop = restored;
        });
      }
    }
    if (focus) section.focus({preventScroll:true});
    else if (!app.hidden && document.activeElement === section) section.blur();
  }

  function clearTransition() {
    animation?.cancel();
    animation = undefined;
    veil.style.removeProperty("inset");
    delete body.dataset.sceneTransition;
    delete body.dataset.sceneDirection;
    delete body.dataset.sceneEntering;
  }

  async function present(request, update) {
    if (transition) await transition;
    if (pending !== request) return;
    if (!displayed || motion.matches || (current === request.name && displayed.path === request.path)) {
      render(request, update);
      return;
    }
    const running = animateTransition(request, update);
    transition = running;
    try { await running; }
    finally { if (transition === running) transition = undefined; }
  }

  async function animateTransition(request, update) {
    const {name, path} = request;
    const shore = current === "intro" || name === "intro";
    const anchors = [...rail.querySelectorAll(":scope > a")];
    const next = anchors.findIndex(link => currentMenu(name, path, link));
    const active = anchors.findIndex(link => link.getAttribute("aria-current") === "page");
    body.dataset.sceneTransition = shore ? "shore" : "network";
    const reverse = next < active || (next === active && displayed.path.startsWith(path + "/"));
    body.dataset.sceneDirection = reverse ? "reverse" : "forward";
    if (!shore) {
      const {left, top, right, bottom} = sections.get(current).getBoundingClientRect();
      veil.style.inset = top+"px "+(innerWidth-right)+"px "+(innerHeight-bottom)+"px "+left+"px";
    }
    const peak = shore ? 1 : .76;
    animation = veil.animate([{opacity:0}, {opacity:peak}], {duration:shore?210:150, easing:"ease-in", fill:"both"});
    try {
      await animation.finished;
      if (pending === request) {
        render(request, update);
        body.dataset.sceneEntering = name;
      }
      const cover = animation;
      animation = veil.animate([{opacity:peak}, {opacity:0}], {duration:320, easing:"ease-out", fill:"both"});
      cover.cancel();
      await animation.finished;
    } catch (error) {
      if (error.name !== "AbortError") throw error;
      if (pending === request && displayed !== request) render(request, update);
    } finally {
      clearTransition();
    }
  }

  async function show({focus=false, scrollTop}={}) {
    const key = routeKey();
    if (pending?.key === key || (!pending && displayed?.key === key)) return;
    const request = {name:readScene(), path:location.pathname, key, focus};
    pending = request;
    try {
      if (request.name === "page") {
        if (!displayed) render(request);
        await loadPage({scrollTop, presentPage:update=>present(request, update)});
      } else {
        await present(request);
      }
    } finally {
      if (pending === request) pending = undefined;
    }
  }

  function navigate(url, options) {
    const target = new URL(url, location.origin);
    const key = target.pathname + target.search + target.hash;
    if (key === routeKey()) return;
    rememberCurrent();
    document.querySelector("dialog[open]")?.close();
    document.querySelector(".section-menu").open = false;
    history.pushState(null, "", key);
    void show(options);
  }
  function enter(focus = false) {
    if (!pending && dragPointer === null && current === "intro") navigate("/#discovery", {focus});
  }

  function restoreRoute() {
    if (pending?.key === routeKey() || displayed?.key === routeKey() && !pending) return;
    rememberCurrent();
    void show();
  }
  window.addEventListener("popstate", restoreRoute);
  window.addEventListener("hashchange", restoreRoute);
  motion.addEventListener("change", () => { if (motion.matches) clearTransition(); });

  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || link.origin !== location.origin || link.target || link.hasAttribute("download") ||
        event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (link === skip) {
      event.preventDefault();
      sections.get(current)?.focus({preventScroll:true});
      return;
    }
    if (link.pathname !== "/" && !pageRoutes.test(link.pathname)) return;
    event.preventDefault();
    navigate(link.href, {focus:keyboardClick(event)});
  });

  document.addEventListener("pointerdown", event => {
    if (event.isPrimary && event.button === 0 && event.target.closest(pieces)) dragPointer = event.pointerId;
  }, {capture:true});
  function releasePointer(event) {
    if (event.pointerId === dragPointer) dragPointer = null;
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    document.addEventListener(event, releasePointer, {capture:true});
  }
  window.addEventListener("blur", () => { dragPointer = null; });

  setupWheelNavigation({
    rail, content: app.querySelector(".front-content"), intro, enter,
    busy: () => Boolean(pending) || dragPointer !== null,
    navigate: link => navigate(link.href),
  });

  document.addEventListener("keydown", event => {
    const target = event.target;
    const inIntro = current === "intro" && (target === body || intro.contains(target));
    if (!inIntro || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || blocksNavigation(target)) return;
    if (event.key !== "PageDown" && event.key !== "ArrowDown") return;
    event.preventDefault();
    if (!event.repeat) enter(true);
  });

  intro.addEventListener("touchstart", event => {
    const finger = event.touches[0];
    if (event.touches.length !== 1 || event.target.closest(pieces+", button, a") || blocksNavigation(event.target) || pending) {
      touch = null;
      return;
    }
    touch = {id:finger.identifier, x:finger.clientX, y:finger.clientY};
  }, {passive:true});
  intro.addEventListener("touchcancel", () => { touch = null; }, {passive:true});
  intro.addEventListener("touchend", event => {
    const start = touch;
    touch = null;
    if (!start || event.touches.length) return;
    const finger = [...event.changedTouches].find(item => item.identifier === start.id);
    if (!finger) return;
    const dy = start.y - finger.clientY;
    if (dy < 64 || dy <= Math.abs(start.x - finger.clientX) * 1.3) return;
    enter();
  }, {passive:true});

  void show();
  return navigate;
}
