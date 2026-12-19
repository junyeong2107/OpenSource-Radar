const names = {code:"소스 코드",metrics:"기술 분석",data:"저장소",idea:"개발 아이디어"};
const ship = `<svg class="boat" viewBox="0 0 260 166" aria-hidden="true">
  <defs>
    <linearGradient id="hull-glass" x2="20%" y2="100%">
      <stop stop-color="#b7d0ca" stop-opacity=".34"/><stop offset="1" stop-color="#24414a" stop-opacity=".73"/>
    </linearGradient>
    <linearGradient id="sail-glass" x2="100%" y2="100%">
      <stop stop-color="#e8f5ee" stop-opacity=".48"/><stop offset="1" stop-color="#496c76" stop-opacity=".37"/>
    </linearGradient>
  </defs>
  <g fill="none" stroke="#e4efea" stroke-linejoin="round">
    <path d="M17 105 58 93l173-22 17 7-23 40-43 27-103 11-41-16Z" fill="url(#hull-glass)" stroke-width="1.8"/>
    <path d="M17 105q66 18 231-27L208 93 57 115Z" fill="#456369" fill-opacity=".66"/>
    <path d="M27 120q70 30 206-24M39 139q58 20 178-18M66 114l12 41m33-49 8 45m34-54 3 49m35-59-2 51m33-58-9 43" opacity=".72"/>
    <g class="wake" stroke="#e9f4ed" stroke-width="1.35">
      <path d="M34 129 Q12 143 -24 153 M45 137 Q13 156 -44 165 M55 147 Q21 170 -19 177"/>
    </g>
    <g class="sail">
      <path d="m151 9 10 98" stroke-width="2.2"/>
      <path d="M150 13 79 95l76-10Z" fill="url(#sail-glass)" stroke-width="1.3"/>
      <path d="m156 25 41 48-36 11Z" fill="url(#sail-glass)"/>
      <path d="m95 76 59-8m-49-4 47-8m-35-6 34-5m12 16 24-1M46 156q70 16 151-5" opacity=".58"/>
    </g>
    ${Object.keys(names).map((name,index) => {
      const slots = [[76,117],[119,110],[159,102],[198,93]];
      const [x,y] = slots[index];
      return `<g transform="translate(${x} ${y})"><rect x="-4" y="-2" width="26" height="22" rx="2" class="slot" data-slot="${name}" stroke-dasharray="2 4" opacity=".56"/>
        <g class="installed" data-install="${name}"><path d="M-6-3 23-6 21 20-4 22Z" fill="#567f84" fill-opacity=".58" stroke="#cee4de" stroke-opacity=".85"/>
        <path d="M-3 18 20 15" stroke="#b4d6d0" opacity=".55"/><use href="#part-${name}" width="19" height="19"/></g></g>`;
    }).join("")}
  </g>
</svg>`;

export function setupAssembly(stage) {
  const status = stage.querySelector(".assembly-status");
  const progress = stage.querySelector(".assembly-progress");
  const fit = stage.querySelector(".assembly-fit");
  const pieces = [...stage.querySelectorAll("[data-piece]")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const installed = new Set();
  let boat, active, drag, joining, paused, settling = false, suppressedClick;
  const cancelJoin = () => joining?.cancel();
  reduced.addEventListener("change", event => { if (event.matches) cancelJoin(); });

  function update() {
    if (!installed.size && !active) return;
    const hint = active ? " · " + names[active.dataset.piece] + " 선택됨" : "";
    progress.textContent = `결합 ${installed.size}/4${hint}`;
    fit.disabled = !active || settling;
  }

  function select(piece) {
    if (settling || piece.hidden || installed.size === pieces.length) return;
    if (!boat) {
      stage.insertAdjacentHTML("afterbegin",ship);
      boat = stage.querySelector(".boat");
      status.hidden = false;
    }
    if (active) active.setAttribute("aria-pressed","false");
    active = piece;
    for (const slot of boat.querySelectorAll(".slot")) slot.toggleAttribute("data-active",slot.dataset.slot===piece.dataset.piece);
    piece.setAttribute("aria-pressed","true");
    update();
  }

  function resetOffset(piece) {
    piece.style.removeProperty("--drag-x");
    piece.style.removeProperty("--drag-y");
    delete piece.dataset.dragging;
  }

  async function install(piece) {
    if (!piece || settling || piece.hidden) return;
    const id = piece.dataset.piece;
    const slot = boat.querySelector(`[data-slot="${id}"]`);
    const pieceBox = piece.getBoundingClientRect(), slotBox = slot.getBoundingClientRect();
    const current = getComputedStyle(piece).transform;
    const moveFocus = document.activeElement === piece || document.activeElement === fit;
    settling = true;
    update();
    if (!reduced.matches && !paused) {
      const dx = slotBox.x + slotBox.width/2 - pieceBox.x - pieceBox.width/2;
      const dy = slotBox.y + slotBox.height/2 - pieceBox.y - pieceBox.height/2;
      const scaleX = slotBox.width / piece.offsetWidth;
      const scaleY = slotBox.height / piece.offsetHeight;
      const matrix = new DOMMatrix(current);
      const x = matrix.m41, y = matrix.m42;
      joining = piece.animate([
        {transform:current},
        {transform:`translate(${dx*.64}px,${dy*.64-10}px) ${current} rotate(-7deg) scale(.76)`,offset:.58},
        {transform:`translate(${x+dx}px,${y+dy}px) skewY(-7deg) scale(${scaleX},${scaleY})`,opacity:.88}
      ], {duration:430,easing:"cubic-bezier(.28,.55,.28,1)",fill:"both"});
      await joining.finished.catch(() => {});
      cancelJoin();
      joining = undefined;
    }
    const restoreFocus = moveFocus && [piece,fit,document.body].includes(document.activeElement);
    piece.hidden = true;
    resetOffset(piece);
    slot.setAttribute("visibility","hidden");
    boat.querySelector(`[data-install="${id}"]`).dataset.in = "";
    installed.add(id);
    active = undefined;
    settling = false;
    update();
    if (installed.size < pieces.length) {
      if (restoreFocus) pieces.find(fragment => !fragment.hidden)?.focus({preventScroll:true});
      return;
    }
    boat.dataset.ready = "";
    progress.textContent = "결합 4/4 · 데이터 돛단배가 완성됐습니다.";
    fit.hidden = true;
    const link = document.createElement("a");
    link.href = "#discovery";
    link.textContent = "기술 탐색으로";
    status.append(link);
    if (restoreFocus) link.focus({preventScroll:true});
    if (!reduced.matches) {
      boat.dataset.sailing = "";
      boat.addEventListener("animationend", event => {
        if(event.target===boat) progress.textContent = "결합 4/4 · 데이터 돛단배가 출항했습니다.";
      });
    }
  }

  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const {piece,moving} = drag;
    drag = undefined;
    if (!moving) return;
    suppressedClick = piece;
    setTimeout(() => { if (suppressedClick === piece) suppressedClick = undefined; },0);
    const slot = boat.querySelector(`[data-slot="${piece.dataset.piece}"]`).getBoundingClientRect();
    const pad = Math.min(12,slot.width*.3);
    const onSlot = event.clientX >= slot.left-pad && event.clientX <= slot.right+pad
      && event.clientY >= slot.top-pad && event.clientY <= slot.bottom+pad;
    if (event.type === "pointerup" && onSlot) install(piece);
    else resetOffset(piece);
  }

  stage.addEventListener("pointerdown", event => {
    const piece = event.target.closest("[data-piece]");
    if (!piece || event.pointerType === "touch" || event.button !== 0 || settling || drag) return;
    drag = {id:event.pointerId,piece,x:event.clientX,y:event.clientY,moving:false};
    piece.setPointerCapture(event.pointerId);
  });
  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moving && Math.hypot(dx,dy) < 5) return;
    if (!drag.moving) {
      drag.moving = true;
      select(drag.piece);
      drag.piece.dataset.dragging = "";
    }
    drag.piece.style.setProperty("--drag-x",dx + "px");
    drag.piece.style.setProperty("--drag-y",dy + "px");
  }
  stage.addEventListener("pointermove",moveDrag);
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) stage.addEventListener(event,finishDrag);
  stage.addEventListener("click", event => {
    const piece = event.target.closest("[data-piece]");
    if (piece && piece !== suppressedClick) select(piece);
  });
  fit.addEventListener("click", () => install(active));
  return {select,setPaused(value) {
    paused = value;
    if (value) cancelJoin();
  },resumeDrag(piece,start,last,end) {
    if (drag || settling || piece.hidden) return;
    drag = {id:start.pointerId,piece,x:start.clientX,y:start.clientY,moving:false};
    if (last) moveDrag(last);
    if (end) finishDrag(end);
  }};
}
