const order = ["intro", "discovery", "research", "workspace"];
const editable = "input, textarea, select, [contenteditable], [role=slider], [role=spinbutton]";
const pieces = "[data-intro-piece], [data-intro-berth]";
const reserved = `${editable}, dialog, [role=dialog]`;
const quietPeriod = 240;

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
  const jump = document.querySelector(".scene-jump");
  const rail = app.querySelector(".workspace-rail");
  const sections = new Map(order.map(name => [name, document.getElementById(name)]));
  const intro = sections.get("intro");
  const previous = jump.querySelector('[data-scene-step="-1"]');
  const next = jump.querySelector('[data-scene-step="1"]');
  const railJump = document.createElement("button");
  railJump.type = "button";
  railJump.className = "scene-rail-jump";
  railJump.dataset.sceneShift = "";
  railJump.textContent = "장면 이동";
  railJump.addEventListener("click", () => jump.querySelector("[aria-current]").focus());
  rail?.append(railJump);
  const scrollPositions = new Map();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current;
  let transition;
  let dragPointer = null;
  let touch;
  let wheelTime = -Infinity;
  let wheelDistance = 0;
  let wheelMode = "";
  let wheelZone;

  function blocksNavigation(target) {
    return target.closest(reserved) || document.querySelector("dialog[open]");
  }

  function render(name, focus) {
    const departing = current && sections.get(current);
    if (departing && current !== name) scrollPositions.set(current, departing.scrollTop);
    const focusIsLeaving = departing?.contains(document.activeElement) ||
      (name === "intro" ? app : header).contains(document.activeElement);
    current = name;
    body.dataset.scene = name;
    header.hidden = name !== "intro";
    app.hidden = name === "intro";
    for (const [key, section] of sections) section.hidden = key !== name;
    const section = sections.get(name);
    if (scrollPositions.has(name)) section.scrollTop = scrollPositions.get(name);
    void mount(name);
    for (const link of document.querySelectorAll("a[data-section], a[data-scene-select]")) {
      if ((link.dataset.section ?? link.dataset.sceneSelect) === name) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const index = order.indexOf(name);
    const activeStep = document.activeElement;
    previous.disabled = index === 0;
    next.disabled = index === order.length - 1;
    if ((activeStep === previous && previous.disabled) || (activeStep === next && next.disabled)) {
      jump.querySelector("[aria-current]").focus();
    }
    if (focus || focusIsLeaving) section.focus({preventScroll:true});
  }

  function stopTransition() {
    if (!transition) return;
    transition.animation?.cancel();
    transition = null;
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
    active.animation = veil.animate([{opacity:0}, {opacity:1}], {duration:210, easing:"ease-in", fill:"both"});
    try {
      await active.animation.finished;
      if (transition !== active) return;
      render(name, focus);
      body.dataset.sceneEntering = name;
      const cover = active.animation;
      active.animation = veil.animate([{opacity:1}, {opacity:0}], {duration:350, easing:"ease-out", fill:"both"});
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

  function step(direction, focus) {
    const next = order[order.indexOf(current) + direction];
    if (next && !transition && dragPointer === null) navigate(next, focus);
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
    const link = event.target.closest('a[href^="#"], .front-app a[href^="/#"], .front-app .rail-brand[href="/"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const name = link.hash.slice(1) || "intro";
    if (!order.includes(name)) return;
    event.preventDefault();
    navigate(name, !link.hasAttribute("data-scene-select"));
  });
  jump.addEventListener("click", event => {
    const button = event.target.closest("[data-scene-step]");
    if (button) step(Number(button.dataset.sceneStep), false);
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

  function markContentWheel(event) {
    if (!event.deltaY || event.ctrlKey || event.shiftKey) return;
    wheelTime = performance.now();
    wheelMode = "content";
  }
  app.addEventListener("wheel", event => {
    if (!event.defaultPrevented) markContentWheel(event);
  }, {passive:true});

  function onSceneWheel(event) {
    if (event.ctrlKey || event.shiftKey || !event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const scrollableRail = event.currentTarget === rail && !event.target.closest("[data-scene-shift]") &&
      (rail.scrollHeight > rail.clientHeight + 1 || rail.scrollWidth > rail.clientWidth + 1);
    if (blocksNavigation(event.target) || scrollableRail) {
      markContentWheel(event);
      return;
    }
    const now = performance.now();
    if (now - wheelTime > quietPeriod) {
      wheelDistance = 0;
      wheelMode = "scene";
      wheelZone = event.currentTarget;
    }
    wheelTime = now;
    if (transition || dragPointer !== null || wheelZone !== event.currentTarget) wheelMode = "used";
    event.preventDefault();
    if (wheelMode !== "scene") return;
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    wheelDistance += event.deltaY * units;
    if (Math.abs(wheelDistance) < 52) return;
    wheelMode = "used";
    step(Math.sign(wheelDistance), false);
  }
  for (const region of [intro, rail, jump]) region?.addEventListener("wheel", onSceneWheel, {passive:false});

  document.addEventListener("keydown", event => {
    const target = event.target;
    const inJump = jump.contains(target) || target === railJump;
    const inIntro = current === "intro" && (target === body || intro.contains(target));
    if ((!inJump && !inIntro) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || blocksNavigation(target)) return;
    const direction = {PageDown:1, ArrowDown:1, PageUp:-1, ArrowUp:-1}[event.key] ||
      (inJump && {ArrowRight:1, ArrowLeft:-1}[event.key]);
    if (!direction) return;
    event.preventDefault();
    if (!event.repeat) step(direction, !inJump);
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
    if (Math.abs(dy) < 64 || Math.abs(dy) <= Math.abs(start.x - finger.clientX) * 1.3) return;
    step(Math.sign(dy), false);
  }, {passive:true});

  void show(readRoute());
}
