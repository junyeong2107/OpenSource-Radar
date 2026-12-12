const quietPeriod = 240;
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

export function setupWheelNavigation({rail, content, navigate, intro, enter, busy = () => false}) {
  let last = 0, zone, distance = 0, consumed = false;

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
    if (busy() || zone !== input) consumed = true;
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
    if (next) navigate(next);
  }
  rail.addEventListener("wheel", onWheel, {passive:false});
  intro?.addEventListener("wheel", onWheel, {passive:false});
}
