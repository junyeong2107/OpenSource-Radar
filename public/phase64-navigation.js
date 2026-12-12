const quietPeriod = 240;
const carryKey = "radar-wheel-navigation";
const pageEntryKey = "radar-content-entry";
const scrollKey = "radar-scroll-positions";
const maxScrollEntries = 40;
const editable = "input, textarea, select, [contenteditable], [role=slider], [role=spinbutton]";
export const blocksNavigation = target => target.closest(editable) || document.querySelector("dialog[open], [role=dialog][aria-modal=true]");
export const routeKey = () => location.pathname + location.search + location.hash;
export const keyboardClick = event => event.detail === 0;

export function createScrollMemory() {
  let positions = new Map();
  function sync() {
    try { positions = new Map(JSON.parse(sessionStorage.getItem(scrollKey) ?? "[]")); } catch { /* Storage is optional. */ }
  }
  return {
    read(key) {
      sync();
      return positions.get(key) ?? 0;
    },
    save(key, position) {
      sync();
      positions.delete(key);
      if (position > 0) positions.set(key, position);
      if (positions.size > maxScrollEntries) positions.delete(positions.keys().next().value);
      try { sessionStorage.setItem(scrollKey, JSON.stringify([...positions])); } catch { /* Keep in-document history available. */ }
    },
  };
}

export function setCurrentRail(rail, isCurrent) {
  for (const link of rail.querySelectorAll("a[data-section], a[data-workspace-page]")) {
    if (isCurrent(link)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const active = rail.querySelector('[aria-current="page"]');
  if (!active || rail.scrollWidth <= rail.clientWidth) return;
  const bounds = rail.getBoundingClientRect();
  const item = active.getBoundingClientRect();
  if (item.left < bounds.left) rail.scrollLeft += item.left - bounds.left;
  else if (item.right > bounds.right) rail.scrollLeft += item.right - bounds.right;
}

let leavingPage = false;
export function navigateAcrossPages(link, {focus = false} = {}) {
  if (leavingPage) return;
  leavingPage = true;
  const target = link.pathname + link.search + link.hash;
  const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const content = document.querySelector("#content, .front-view:not([hidden]), .phase64-intro:not([hidden])");
  let fade;
  window.addEventListener("pageshow", function restore(event) {
    if (!event.persisted) return;
    fade?.cancel();
    leavingPage = false;
    window.removeEventListener("pageshow", restore);
  });
  try { sessionStorage.setItem(pageEntryKey, JSON.stringify({target, focus, motion, expires: Date.now() + 15000})); } catch { /* Navigation remains available. */ }
  if (!motion || !content) {
    location.assign(link.href);
    return;
  }
  fade = content.animate([{opacity:1},{opacity:.7}], {duration:150,easing:"ease-in",fill:"forwards"});
  let scheduled = false;
  const leave = () => {
    if (scheduled) return;
    scheduled = true;
    location.assign(link.href);
  };
  const deadline = setTimeout(leave, 220);
  void fade.finished.then(()=>{
    clearTimeout(deadline);
    leave();
  },()=>{});
}

export function animatePageEntry(content) {
  let entry;
  try {
    const saved = sessionStorage.getItem(pageEntryKey);
    sessionStorage.removeItem(pageEntryKey);
    entry = saved && JSON.parse(saved);
  } catch { return; }
  if (!entry || Date.now() > entry.expires || entry.target !== routeKey()) return;
  if (entry.focus) content.focus({preventScroll:true});
  if (!entry.motion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  content.setAttribute("data-rail-enter","");
  function clear(event) {
    if (event.target !== content || event.animationName !== "radar-content-enter") return;
    content.removeAttribute("data-rail-enter");
    content.removeEventListener("animationend", clear);
  }
  content.addEventListener("animationend", clear);
}

export function setupWheelNavigation({rail, content, navigate, intro, enter, busy = () => false}) {
  function takeCarry() {
    try {
      const carried = sessionStorage.getItem(carryKey);
      sessionStorage.removeItem(carryKey);
      return carried ? Date.now() : 0;
    } catch { return 0; }
  }
  let last = takeCarry();
  let zone, distance = 0, consumed = Boolean(last);

  content.addEventListener("wheel", event => {
    if (!event.deltaY || event.ctrlKey || event.shiftKey) return;
    last = Date.now();
    consumed = true;
  }, {passive:true});

  function onWheel(event) {
    const input = event.currentTarget;
    if (event.ctrlKey || event.shiftKey || !event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const now = Date.now();
    const railCanScroll = input === rail && (event.deltaY < 0 ? rail.scrollTop > 1 :
      rail.scrollTop + rail.clientHeight < rail.scrollHeight - 1);
    if (blocksNavigation(event.target) || railCanScroll) {
      last = now;
      consumed = true;
      return;
    }
    if (now - last > quietPeriod) {
      zone = input;
      distance = 0;
      consumed = false;
    }
    last = now;
    event.preventDefault();
    if (leavingPage || busy() || zone !== input) consumed = true;
    if (consumed) return;
    distance += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    if (Math.abs(distance) < 52) return;
    consumed = true;
    const direction = Math.sign(distance);
    if (input === intro) {
      if (direction > 0) enter();
      return;
    }
    const links = [...rail.querySelectorAll(":scope > a:is([data-section], [data-workspace-page])")]
      .filter(link => link.getClientRects().length);
    const index = links.findIndex(link => link.getAttribute("aria-current") === "page");
    const next = index < 0 ? undefined : links[index + direction];
    if (next) {
      const hereIsWorkspace = location.pathname === "/";
      if (hereIsWorkspace !== (next.pathname === "/")) {
        try { sessionStorage.setItem(carryKey, "1"); } catch { /* The link remains usable without storage. */ }
      }
      navigate(next);
    }
  }
  rail.addEventListener("wheel", onWheel, {passive:false});
  intro?.addEventListener("wheel", onWheel, {passive:false});
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    last = takeCarry();
    consumed = Boolean(last);
  });
}
