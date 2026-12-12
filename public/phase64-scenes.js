import {animatePageEntry, blocksNavigation, createScrollMemory, keyboardClick, navigateAcrossPages, setCurrentRail, setupWheelNavigation} from "/phase64-navigation.js";

const order = ["intro", "discovery", "research", "workspace"];
const pieces = "[data-intro-piece], [data-intro-berth]";

function readRoute() {
  const hash = location.hash.slice(1);
  return order.includes(hash) ? hash : "intro";
}

function transitionFor(from, to) {
  if (from === "intro" || to === "intro") return "shore";
  if ([from, to].includes("workspace")) return "archive";
  return "network";
}

export function setupScenes(mount) {
  const {body} = document;
  const header = document.querySelector(".front-top");
  const app = document.querySelector(".front-app");
  const veil = document.querySelector(".scene-veil");
  const rail = app.querySelector(".workspace-rail");
  const sections = new Map(order.map(name => [name, document.getElementById(name)]));
  const intro = sections.get("intro");
  const scrollPositions = createScrollMemory();
  const scrollKey = name => name === "intro" ? "/" : `/#${name}`;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current;
  let transition;
  let dragPointer = null;
  let touch;

  function rememberCurrent() {
    if (current && current !== "intro") scrollPositions.save(scrollKey(current), sections.get(current).scrollTop);
  }
  window.addEventListener("pagehide", rememberCurrent);

  function render(name, focus) {
    if (current !== name) rememberCurrent();
    current = name;
    body.dataset.scene = name;
    header.hidden = name !== "intro";
    app.hidden = name === "intro";
    for (const [key, section] of sections) section.hidden = key !== name;
    const section = sections.get(name);
    const restored = scrollPositions.read(scrollKey(name));
    section.scrollTop = restored;
    const initialScroll = section.scrollTop;
    const ready = mount(name);
    if (initialScroll !== restored) {
      void Promise.resolve(ready).then(() => {
        if (current === name && section.scrollTop === initialScroll) section.scrollTop = restored;
      });
    }
    setCurrentRail(rail, link => link.dataset.section === name);
    if (focus) section.focus({preventScroll:true});
  }

  function stopTransition() {
    if (!transition) return;
    transition.animation?.cancel();
    transition = null;
    veil.style.removeProperty("inset");
    delete body.dataset.sceneTransition;
    delete body.dataset.sceneDirection;
    delete body.dataset.sceneEntering;
  }

  async function show(name, focus = false) {
    if (transition?.target === name || (current === name && !transition)) return;
    stopTransition();
    if (!current || current === name || motion.matches) {
      render(name, focus);
      return;
    }
    const active = {target:name, focus};
    transition = active;
    const forward = order.indexOf(name) > order.indexOf(current);
    body.dataset.sceneTransition = transitionFor(current, name);
    body.dataset.sceneDirection = forward ? "forward" : "reverse";
    if (body.dataset.sceneTransition !== "shore") {
      const {left, top, right, bottom} = sections.get(current).getBoundingClientRect();
      veil.style.inset = `${top}px ${innerWidth-right}px ${innerHeight-bottom}px ${left}px`;
    }
    const shore = body.dataset.sceneTransition === "shore";
    const peak = shore ? 1 : .76;
    active.animation = veil.animate([{opacity:0}, {opacity:peak}], {duration:shore?210:150, easing:"ease-in", fill:"both"});
    try {
      await active.animation.finished;
      if (transition !== active) return;
      render(name, focus);
      body.dataset.sceneEntering = name;
      const cover = active.animation;
      active.animation = veil.animate([{opacity:peak}, {opacity:0}], {duration:320, easing:"ease-out", fill:"both"});
      cover.cancel();
      await active.animation.finished;
    } catch (error) {
      if (error.name !== "AbortError") throw error;
    } finally {
      if (transition === active) stopTransition();
    }
  }

  function navigate(name, focus) {
    if (readRoute() !== name) history.pushState(null, "", `#${name}`);
    void show(name, focus);
  }

  function enter(focus = false) {
    if (!transition && dragPointer === null && current === "intro") navigate("discovery", focus);
  }

  function restoreRoute() { void show(readRoute()); }
  window.addEventListener("popstate", restoreRoute);
  window.addEventListener("hashchange", restoreRoute);
  motion.addEventListener("change", () => {
    if (!motion.matches || !transition) return;
    const {target, focus} = transition;
    stopTransition();
    render(target, focus);
  });

  document.addEventListener("click", event => {
    const pageLink = event.target.closest('a[href^="/"]:not([target]):not([download])');
    if (pageLink && pageLink.origin === location.origin && pageLink.pathname !== "/" &&
        !event.defaultPrevented && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      rememberCurrent();
      navigateAcrossPages(pageLink,{focus:keyboardClick(event)});
      return;
    }
    const link = event.target.closest('a[href^="#"], .front-app a[href^="/#"], .front-app .rail-brand[href="/"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const name = link.hash.slice(1) || "intro";
    if (!order.includes(name)) return;
    event.preventDefault();
    navigate(name, keyboardClick(event));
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
    busy: () => Boolean(transition) || dragPointer !== null,
    navigate: link => {
      if (link.dataset.section) navigate(link.dataset.section, false);
      else {
        rememberCurrent();
        navigateAcrossPages(link);
      }
    },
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
    if (event.touches.length !== 1 || event.target.closest(`${pieces}, button, a`) || blocksNavigation(event.target) || transition) {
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

  void show(readRoute());
  animatePageEntry(sections.get(readRoute()));
}
