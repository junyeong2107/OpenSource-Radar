const nodeTypes = {
  project:["프로젝트", "◇"], technology:["핵심 기술", "⬡"], stage:["분석 단계", "◈"],
  process:["데이터 처리", "▤"], combination:["기술 결합", "⊕"], evidence:["검증 근거", "▧"],
  result:["연구 결과", "◎"], idea:["개발 아이디어", "✧"], report:["연구 보고서", "▱"],
};
const edgeTypes = {
  record:["저장된 기록", "record"], relation:["기술 관계", "record"], sequence:["연구 단계", "sequence"],
  proposal:["검토 가설", "proposal"], evidence:["검증 근거", "evidence"], related:["관련 자료", "related"],
};
const states = {recorded:"기록됨", proposed:"가설", unknown:"미기록"};
const controls = [
  ["zoom-out", "−", "축소"], ["zoom-in", "+", "확대"], ["fit", "⊡", "전체 맞춤"],
  ["reset", "↺", "배율 및 위치 초기화"], ["pan", "⤧", "이동 모드"],
];
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const distance = (x,y) => Math.hypot(x,y);
const clamp = (value,min,max) => Math.min(max, Math.max(min,value));
const size = {node:178, height:77, columnGap:88, rowGap:42, margin:26};
const hasDirection = edge => edge.directed === true && edge.kind !== "proposal" && edge.status !== "proposed";
let graphs = 0;

function arrange(nodes, stacked, viewportWidth) {
  const ordered = [...nodes].sort((a,b) => (a.column ?? 0)-(b.column ?? 0) || (a.row ?? 0)-(b.row ?? 0));
  const groups = new Map();
  for (const node of ordered) {
    const column = Math.max(0, Math.trunc(node.column ?? 0));
    if (!groups.has(column)) groups.set(column,[]);
    groups.get(column).push(node);
  }
  const positions = new Map();
  if (stacked) {
    const width = Math.max(245, Math.floor(viewportWidth));
    const margin = 42;
    ordered.forEach((node,index) => positions.set(node.id, {
      x:margin, y:18+index*(size.height+50), w:width-margin*2, h:size.height,
    }));
    return {stacked, positions, width, height:Math.max(222, ordered.length*(size.height+50)-16)};
  }
  const rows = Math.max(1, ...[...groups.values()].map(group => group.length));
  const columns = Math.max(1, groups.size);
  const width = size.margin*2+columns*size.node+(columns-1)*size.columnGap;
  const height = Math.max(325, size.margin*2+rows*size.height+(rows-1)*size.rowGap+28);
  [...groups.values()].forEach((group,col) => {
    const columnHeight = group.length*size.height+(group.length-1)*size.rowGap;
    group.forEach((node,row) => positions.set(node.id,{
      x:size.margin+col*(size.node+size.columnGap), y:(height-columnHeight)/2+row*(size.height+size.rowGap),
      w:size.node, h:size.height,
    }));
  });
  return {stacked, positions, width, height};
}

function route(layout, from, to, index, parallel) {
  const a = layout.positions.get(from), b = layout.positions.get(to);
  if (!a || !b) return null;
  const lane = index % 3;
  const shift = Math.max(-14, Math.min(14, ((parallel?.index ?? 0) - ((parallel?.count ?? 1) - 1)/2)*9));
  if (layout.stacked) {
    const ascending = a.y > b.y;
    const x = a.x+a.w/2+shift;
    const start = ascending ? a.y : a.y+a.h;
    const end = ascending ? b.y+b.h : b.y;
    if (Math.abs(a.y-b.y) < size.height+53) {
      const mid = (start+end)/2;
      return {path:`M ${x} ${start} V ${end}`,label:[x+shift,mid]};
    }
    const goRight = lane === 1;
    const side = goRight ? a.x+a.w : a.x;
    const corridor = goRight ? layout.width-10 : 10;
    const y1 = a.y+a.h*.5+shift, y2 = b.y+b.h*.5+shift;
    return {path:`M ${side} ${y1} H ${corridor} V ${y2} H ${side}`,label:[corridor,(y1+y2)/2], rotate:true};
  }
  const forward = a.x < b.x;
  const x1 = forward ? a.x+a.w : a.x, x2 = forward ? b.x : b.x+b.w;
  const y1 = a.y+a.h/2+shift, y2 = b.y+b.h/2+shift;
  if (Math.abs(a.x-b.x) <= size.node+size.columnGap && a.x !== b.x) {
    const offset = (x2-x1)*.55+shift/2;
    return {path:`M ${x1} ${y1} C ${x1+offset} ${y1}, ${x2-offset} ${y2}, ${x2} ${y2}`,label:[(x1+x2)/2,(y1+y2)/2]};
  }
  if (a.x === b.x) {
    const corridor = a.x+a.w+18+lane*13;
    return {path:`M ${a.x+a.w} ${y1} H ${corridor} V ${y2} H ${b.x+b.w}`,label:[corridor+8,(y1+y2)/2],rotate:true};
  }
  const track = lane === 1 ? layout.height-16 : 15+lane*6;
  const xOut=x1+(forward?20:-20), xIn=x2+(forward?-20:20);
  return {path:`M ${x1} ${y1} H ${xOut} V ${track} H ${xIn} V ${y2} H ${x2}`,label:[(xOut+xIn)/2,track]};
}

function wireMarkup(edge, marker, index) {
  const definition = edgeTypes[edge.kind] ?? edgeTypes.relation;
  const status = states[edge.status] ?? (edge.kind === "proposal" ? states.proposed : "");
  const caption = edge.label || definition[0];
  const badge = `${caption}${status ? ` · ${status}` : ""}`;
  const directed = hasDirection(edge);
  const title = `${badge} · ${directed ? "기록된 방향" : "방향 미기록"}`;
  const truncated = caption.length > 9 ? `${caption.slice(0,8)}…` : caption;
  const labelWidth = Math.min(78, 9*truncated.length+10);
  return `<g class="graph-edge" data-graph-edge="${escape(edge.id)}" data-lab-wire="${index}" data-edge-kind="${definition[1]}"
    data-edge-status="${escape(edge.status ?? "")}" ${directed ? "data-lab-wire-directed" : ""} role="button" tabindex="0"
    aria-label="${escape(title)}" aria-pressed="false" style="--graph-edge-delay:${Math.min(index,8)*24}ms">
    <title>${escape(title)}</title>
    <path class="graph-wire-hit"/>
    <path class="lab-wire-base" ${directed ? `marker-end="url(#${marker})"` : ""}/>
    <circle class="graph-port graph-start" r="3"/><circle class="graph-port graph-end" r="3"/>
    ${directed ? '<path class="lab-wire-pulse" pathLength="100"/>' : ""}
    <g class="graph-wire-label" aria-hidden="true"><rect x="${-labelWidth/2}" y="-9" width="${labelWidth}" height="18" rx="4"/>
      <text y="3.4" text-anchor="middle"${truncated.length>=8?` textLength="${labelWidth-9}" lengthAdjust="spacingAndGlyphs"`:""}>${escape(truncated)}</text></g>
  </g>`;
}

function nodeMarkup(node,index) {
  const [type, symbol] = nodeTypes[node.kind] ?? nodeTypes.stage;
  return `<button class="graph-node" data-graph-node="${escape(node.id)}" data-node-kind="${escape(node.kind)}" type="button"
    aria-pressed="false" style="--graph-node-delay:${Math.min(index,12)*24}ms">
    <span class="graph-node-label"><span class="graph-glyph" aria-hidden="true">${symbol}</span>${type}
      ${node.status && node.status!=="recorded"?`<span class="graph-node-state" data-node-state="${escape(node.status)}">${escape(states[node.status]??"")}</span>`:""}</span>
    <strong>${escape(node.title)}</strong>
  </button>`;
}

export function renderGraph(root, model, onSelect, initialSelection, viewState) {
  const nodeMap = new Map(model.nodes.map(node => [String(node.id),node]));
  const edges = model.edges.filter(edge => String(edge.from) !== String(edge.to) &&
    nodeMap.has(String(edge.from)) && nodeMap.has(String(edge.to)));
  const edgeMap = new Map(edges.map(edge => [String(edge.id),edge]));
  const pairs = new Map();
  for (const edge of edges) {
    const key=[String(edge.from),String(edge.to)].sort().join("\u0000");
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(edge);
  }
  const parallels = new Map();
  for (const siblings of pairs.values()) siblings.forEach((edge,index)=>parallels.set(edge, {index,count:siblings.length}));
  const nodes = [...nodeMap.values()];
  const marker = `graph-arrow-${++graphs}`;
  const visibleKinds = [...new Set(edges.map(edge => edgeTypes[edge.kind] ?? edgeTypes.relation))];
  root.innerHTML = `<section class="research-graph" aria-label="연구 다이어그램">
    <div class="graph-tools" role="group" aria-label="다이어그램 화면 조작">
      ${controls.map(([key,symbol,label])=>`<button type="button" data-graph-command="${key}" aria-label="${label}" title="${label}" ${key==="pan"?'aria-pressed="false"':""}><span aria-hidden="true">${symbol}</span><span class="graph-command-label">${label}</span></button>`).join("")}
      <output class="graph-zoom" aria-label="배율">100%</output>
    </div>
    <div class="lab-canvas graph-viewport" data-graph-viewport data-graph-gesture tabindex="0" role="region" aria-label="다이어그램. 확대와 화면 이동은 도구를 사용하세요." aria-describedby="${marker}-hint">
      <div class="graph-world">
        <svg class="lab-wires graph-wires" aria-label="기술 연결선" xmlns="http://www.w3.org/2000/svg">
          <defs><marker id="${marker}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M 0 1 L 6 4 L 0 7" fill="none" stroke="#d8c6f0" stroke-width="1.3"/></marker></defs>
          ${edges.map((edge,index)=>wireMarkup(edge,marker,index)).join("")}
        </svg>
        ${nodes.map(nodeMarkup).join("")}
      </div>
    </div>
    <div class="graph-footer">
      <p id="${marker}-hint">Ctrl + 휠로 확대 · 이동 모드에서 드래그하거나 방향키 사용</p>
      <ul class="graph-legend" aria-label="연결 범례">
        ${visibleKinds.map(([label,kind])=>`<li><i data-edge-kind="${kind}" aria-hidden="true"></i>${label}</li>`).join("")}
        ${edges.some(hasDirection)?'<li><span aria-hidden="true">→</span> 기록된 방향</li>':""}
        ${edges.some(edge=>!hasDirection(edge))?'<li><span aria-hidden="true">•</span> 방향 미기록</li>':""}
        ${edges.some(edge=>edge.status==="unknown")?'<li><i data-edge-status="unknown" aria-hidden="true"></i> 근거 미기록</li>':""}
      </ul>
    </div>
  </section>`;
  const panel = root.firstElementChild;
  const viewport = panel.querySelector("[data-graph-viewport]");
  const world = panel.querySelector(".graph-world");
  const svg = panel.querySelector(".graph-wires");
  const output = panel.querySelector(".graph-zoom");
  const nodeElements = new Map([...world.querySelectorAll("[data-graph-node]")].map(item=>[item.dataset.graphNode,item]));
  const wires = new Map([...svg.querySelectorAll("[data-graph-edge]")].map(item=>[item.dataset.graphEdge,{
    item, paths:[...item.querySelectorAll("path")], hit:item.querySelector(".graph-wire-hit"), label:item.querySelector(".graph-wire-label"),
    start:item.querySelector(".graph-start"), end:item.querySelector(".graph-end"),
  }]));
  const listeners = new AbortController();
  const add = (target,event,handler,options={})=>target.addEventListener(event, handler, {...options,signal:listeners.signal});
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let view, width, height, fittedScale=1, scale=1, x=0, y=0, resizeFrame=0, inView=true, pan=Boolean(viewState?.pan), drag;
  const panButton=panel.querySelector('[data-graph-command="pan"]');
  panButton.setAttribute('aria-pressed',String(pan));
  viewport.toggleAttribute('data-graph-pan',pan);

  function applyTransform() {
    world.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
    output.value = `${Math.round(scale*100)}%`;
  }

  function fit(resetScale = false) {
    if (!view) return;
    fittedScale = Math.min(width/view.width, height/view.height, 1);
    scale = resetScale ? 1 : fittedScale;
    x=(width-view.width*scale)/2;
    y=(height-view.height*scale)/2;
    applyTransform();
  }

  function zoom(factor, anchorX=width/2, anchorY=height/2) {
    if (!view) return;
    const next = clamp(scale*factor, Math.min(.5,fittedScale), 2.5);
    x=anchorX-(anchorX-x)*next/scale;
    y=anchorY-(anchorY-y)*next/scale;
    scale=next;
    applyTransform();
  }

  function draw() {
    resizeFrame=0;
    const nextWidth=viewport.clientWidth;
    if (nextWidth < 1 || nextWidth===width) return;
    width=nextWidth;
    view=arrange(nodes,width<510,width);
    height=view.stacked?view.height:Math.min(670,Math.max(372,view.height+38));
    viewport.dataset.graphLayout=view.stacked?"vertical":"horizontal";
    viewport.style.height=`${height}px`;
    world.style.width=`${view.width}px`;
    world.style.height=`${view.height}px`;
    svg.setAttribute("viewBox",`0 0 ${view.width} ${view.height}`);
    for (const [id, position] of view.positions) {
      const node=nodeElements.get(String(id));
      Object.assign(node.style,{left:`${position.x}px`,top:`${position.y}px`,width:`${position.w}px`,height:`${position.h}px`});
    }
    edges.forEach((edge,index)=>{
      const wire=wires.get(String(edge.id));
      const line=route(view,edge.from,edge.to,index,parallels.get(edge));
      if (!line) return;
      for (const path of wire.paths) path.setAttribute("d",line.path);
      wire.label.setAttribute("transform",`translate(${line.label.join(" ")})${line.rotate ? " rotate(-90)" : ""}`);
      const from=wire.hit.getPointAtLength(0), to=wire.hit.getPointAtLength(wire.hit.getTotalLength());
      for (const [port, point] of [[wire.start,from],[wire.end,to]]) {
        port.setAttribute("cx",String(point.x));port.setAttribute("cy",String(point.y));
      }
    });
    fit();
    if (viewState?.width===width) {
      ({x,y,scale}=viewState);
      applyTransform();
    }
    viewState=undefined;
    viewport.setAttribute("data-lab-drawn","");
  }

  function requestDraw() {
    if (!resizeFrame) resizeFrame=requestAnimationFrame(draw);
  }

  function select(node,edge,initial=false) {
    const related = new Set(node?[String(node.id)]:[String(edge.from),String(edge.to)]);
    const activeEdges = edges.filter(item=>edge ? item.id===edge.id : item.from===node.id || item.to===node.id);
    const activeIds = new Set(activeEdges.map(item=>String(item.id)));
    for (const item of activeEdges) { related.add(String(item.from)); related.add(String(item.to)); }
    for (const [id,element] of nodeElements) {
      element.setAttribute("aria-pressed",String(String(node?.id ?? "")===id));
      element.toggleAttribute("data-graph-dim",!initial && !related.has(id));
    }
    for (const [id,{item}] of wires) {
      item.setAttribute("aria-pressed",String(String(edge?.id ?? "")===id));
      item.toggleAttribute("data-lab-active",activeIds.has(id));
      item.toggleAttribute("data-graph-dim",!initial && !activeIds.has(id));
    }
    onSelect(node ? {node} : {edge});
  }

  function activate(element) {
    const node=nodeMap.get(element.dataset.graphNode);
    const edge=edgeMap.get(element.dataset.graphEdge);
    if (node || edge) select(node,edge);
  }

  add(panel,"click",event=>{
    const button=event.target.closest("[data-graph-command]");
    if (button) {
      const key=button.dataset.graphCommand;
      if (key==="pan") {
        pan=!pan;
        button.setAttribute("aria-pressed",String(pan));
        viewport.toggleAttribute("data-graph-pan",pan);
      } else if (key==="fit" || key==="reset") fit(key==="reset");
      else zoom(key==="zoom-in"?1.2:1/1.2);
      return;
    }
    const item=event.target.closest("[data-graph-node],[data-graph-edge]");
    if (item) activate(item);
  });
  add(viewport,"keydown",event=>{
    if (event.target.matches("[data-graph-edge]") && ["Enter"," "].includes(event.key)) {
      event.preventDefault();activate(event.target);return;
    }
    if (event.target!==viewport) return;
    if (["+","=","-"].includes(event.key)) zoom(event.key==="-"?1/1.18:1.18);
    else if (event.key==="Home") fit();
    else if (pan && event.key.startsWith("Arrow")) {
      x+=event.key==="ArrowLeft"?28:event.key==="ArrowRight"?-28:0;
      y+=event.key==="ArrowUp"?28:event.key==="ArrowDown"?-28:0;
      applyTransform();
    } else return;
    event.preventDefault();
  });
  add(viewport,"wheel",event=>{
    if (!event.ctrlKey) return;
    event.preventDefault();
    const rect=viewport.getBoundingClientRect();
    zoom(clamp(Math.exp(-event.deltaY*.003),.72,1.4),event.clientX-rect.left,event.clientY-rect.top);
  },{passive:false});
  add(viewport,"pointerdown",event=>{
    if (!event.isPrimary || !pan || event.button!==0 || event.target.closest("[data-graph-node],[data-graph-edge]")) return;
    drag={id:event.pointerId,left:event.clientX-x,top:event.clientY-y};
    viewport.setPointerCapture(event.pointerId);
    viewport.toggleAttribute("data-graph-dragging",true);
    viewport.focus({preventScroll:true});
  });
  add(viewport,"pointermove",event=>{
    if (drag?.id!==event.pointerId) return;
    const nextX=event.clientX-drag.left, nextY=event.clientY-drag.top;
    if (distance(nextX-x,nextY-y)<1) return;
    x=nextX;y=nextY;applyTransform();
  });
  const release=event=>{
    if (drag?.id!==event.pointerId) return;
    drag=null;viewport.removeAttribute("data-graph-dragging");
  };
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) add(viewport,event,release);

  const visibility=new IntersectionObserver(([entry])=>{
    inView=entry.isIntersecting;
    viewport.toggleAttribute("data-graph-paused",!inView || motion.matches);
  });
  visibility.observe(viewport);
  add(motion,"change",()=>viewport.toggleAttribute("data-graph-paused",!inView || motion.matches));
  const resize=new ResizeObserver(requestDraw);
  resize.observe(viewport);
  requestDraw();
  const first=edges.find(hasDirection) ?? edges[0];
  if (initialSelection?.node) select(initialSelection.node,undefined);
  else if (initialSelection?.edge) select(undefined,initialSelection.edge);
  else if (first) select(undefined,first,true);
  else if (nodes.length) select(nodes[0],undefined,true);

  return {
    snapshot:()=>({x,y,scale,width,pan}),
    dispose(){
      listeners.abort();resize.disconnect();visibility.disconnect();
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
    },
  };
}
