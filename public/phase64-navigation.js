const quietPeriod = 240;
const carryKey = "radar-wheel-navigation";
const editable = "input, textarea, select, [contenteditable], [role=slider], [role=spinbutton]";
export const blocksNavigation = target => target.closest(editable) || document.querySelector("dialog[open], [role=dialog][aria-modal=true]");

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
