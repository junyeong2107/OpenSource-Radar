const order = ["intro", "discovery", "research", "workspace"];
const editable = "input, textarea, select, [contenteditable], [role=slider], [role=spinbutton]";
const pieces = "[data-intro-piece], [data-intro-berth]";
const quietPeriod = 240;

function readRoute() {
  const hash = location.hash.slice(1);
  return order.includes(hash) ? hash : "intro";
}

function findScroller(target, direction) {
  for (let node = target; node instanceof HTMLElement && node !== document.body; node = node.parentElement) {
    const range = node.scrollHeight - node.clientHeight;
    if (range <= 2 || !/^(auto|scroll)$/.test(getComputedStyle(node).overflowY)) continue;
    if (direction > 0 ? node.scrollTop < range - 2 : node.scrollTop > 2) return node;
  }
  return null;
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
  const sections = new Map(order.map(name => [name, document.getElementById(name)]));
  const scrollPositions = new Map();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current;
  let transition;
  let dragPointer = null;
  let touch;
  let wheelTime = -Infinity;
  let wheelDistance = 0;
  let wheelMode = "";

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
    for (const link of document.querySelectorAll("a[data-section]")) {
      if (link.dataset.section === name) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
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
    navigate(name, true);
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

  window.addEventListener("wheel", event => {
    if (event.ctrlKey || event.shiftKey || !event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const direction = Math.sign(event.deltaY);
    const now = performance.now();
    if (now - wheelTime > quietPeriod) {
      wheelDistance = 0;
      wheelMode = findScroller(event.target, direction) ? "scroll" : "scene";
    }
    wheelTime = now;
    if (transition || dragPointer !== null) wheelMode = "used";
    if (wheelMode === "scroll") return;
    event.preventDefault();
    if (wheelMode !== "scene") return;
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    wheelDistance += event.deltaY * units;
    if (Math.abs(wheelDistance) < 52) return;
    wheelMode = "used";
    step(Math.sign(wheelDistance), false);
  }, {passive:false});

  document.addEventListener("keydown", event => {
    const direction = {PageDown:1, ArrowDown:1, PageUp:-1, ArrowUp:-1}[event.key];
    if (!direction || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.target.closest(editable)) return;
    const scroller = findScroller(event.target, direction) || findScroller(sections.get(current), direction);
    event.preventDefault();
    if (scroller && !transition && dragPointer === null) {
      const distance = event.key.startsWith("Page") ? scroller.clientHeight * .87 : 48;
      scroller.scrollBy(0, direction * distance);
    } else if (!event.repeat) step(direction, true);
  });

  document.addEventListener("touchstart", event => {
    const finger = event.touches[0];
    if (event.touches.length !== 1 || event.target.closest(`${pieces}, ${editable}`) || transition) {
      touch = null;
      return;
    }
    touch = {id:finger.identifier, x:finger.clientX, y:finger.clientY,
      canScrollUp:!!findScroller(event.target, -1), canScrollDown:!!findScroller(event.target, 1)};
  }, {passive:true});
  document.addEventListener("touchcancel", () => { touch = null; }, {passive:true});
  document.addEventListener("touchend", event => {
    const start = touch;
    touch = null;
    if (!start || event.touches.length) return;
    const finger = [...event.changedTouches].find(item => item.identifier === start.id);
    if (!finger) return;
    const dy = start.y - finger.clientY;
    if (Math.abs(dy) < 64 || Math.abs(dy) <= Math.abs(start.x - finger.clientX) * 1.3) return;
    if (dy > 0 ? start.canScrollDown : start.canScrollUp) return;
    step(Math.sign(dy), false);
  }, {passive:true});

  void show(readRoute());
}
