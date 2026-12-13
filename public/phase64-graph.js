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
  ["fit", "⊡", "전체 보기", "모든 노드가 화면에 들어오도록 맞춥니다."],
  ["reset", "↺", "100% 중앙 정렬", "원래 크기(100%)로 돌아가 그래프를 가운데에 놓습니다."],
  ["pan", "⤧", "이동 모드", "이동 모드를 켜면 빈 공간을 드래그해 그래프를 옮길 수 있습니다."],
];
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const distance = (x,y) => Math.hypot(x,y);
const clamp = (value,min,max) => Math.min(max, Math.max(min,value));
const size = {minNode:136, maxNode:206, height:108, columnGap:86, rowGap:64, margin:33};
const chapterHeading = 34;
const hasDirection = edge => edge.directed === true && edge.kind !== "proposal" && edge.status !== "proposed";
let graphs = 0;
const textMetrics = globalThis.OffscreenCanvas ? new OffscreenCanvas(1,1).getContext("2d") : null;

function arrange(nodes, viewportWidth, chapterNames, labelHeight) {
  const ordered = [...nodes].sort((a,b) => (a.column ?? 0)-(b.column ?? 0) || (a.row ?? 0)-(b.row ?? 0));
  const groups = new Map();
  for (const node of ordered) {
    const column = Math.max(0, Math.trunc(node.column ?? 0));
    if (!groups.has(column)) groups.set(column,[]);
    groups.get(column).push(node);
  }
  const positions = new Map();
  const chapters = [];
  const columns = Math.max(1, groups.size);
  const fixedWidth = size.margin*2+(columns-1)*size.columnGap;
  const nodeWidth = Math.min(size.maxNode, Math.floor((viewportWidth-fixedWidth)/columns));
  const rowGap = Math.max(size.rowGap,labelHeight+12);
  if (nodeWidth < size.minNode) {
    const width = Math.min(viewportWidth, 440);
    const margin = 30;
    let y = 20;
    let index = 0;
    for (const [column,group] of groups) {
      const title = chapterNames[column];
      const top = y;
      if (title) y += chapterHeading;
      for (const node of group) {
        positions.set(node.id, {x:margin, y, w:width-margin*2, h:size.height, index:index++});
        y += size.height+rowGap;
      }
      if (title) chapters.push({column,x:margin-8,y:top-8,w:width-(margin-8)*2,h:y-rowGap-top+16});
      y += 18;
    }
    return {stacked:true, positions, chapters, width, height:Math.max(222, y-rowGap+2), rowGap};
  }
  const rows = Math.max(1, ...ordered.map(node => (node.row ?? 0)+1));
  const width = fixedWidth+columns*nodeWidth;
  const header = chapterNames.length ? chapterHeading : 0;
  const height = Math.max(350, size.margin*2+rows*size.height+(rows-1)*rowGap+header);
  [...groups].forEach(([column,group],col) => {
    const x = size.margin+col*(nodeWidth+size.columnGap);
    if (chapterNames[column]) chapters.push({column,x:x-9,y:size.margin-10,w:nodeWidth+18,h:height-size.margin*2+20});
    group.forEach((node,row) => positions.set(node.id,{
      x, y:size.margin+header+(node.row ?? row)*(size.height+rowGap),
      w:nodeWidth, h:size.height,
    }));
  });
  return {stacked:false, positions, chapters, width, height, rowGap};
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
    if (Math.abs(a.index-b.index)===1) {
      const mid = (start+end)/2;
      return {path:`M ${x} ${start} V ${end}`,from:[x,start],to:[x,end],label:[x+shift,mid]};
    }
    const goRight = lane === 1;
    const side = goRight ? a.x+a.w : a.x;
    const corridor = goRight ? layout.width-10-lane*4 : 10+lane*4;
    const y1 = a.y+a.h*.5+shift, y2 = b.y+b.h*.5+shift;
    const labelX = corridor+(goRight?-43:43);
    const nextGap = ascending ? a.y-layout.rowGap/2 : a.y+a.h+layout.rowGap/2;
    const lastGap = ascending ? b.y+b.h+layout.rowGap/2 : b.y-layout.rowGap/2;
    return {path:`M ${side} ${y1} H ${corridor} V ${y2} H ${side}`,from:[side,y1],to:[side,y2],
      label:[labelX,nextGap], alternatives:[[labelX,lastGap],[labelX,nextGap-22],[labelX,nextGap+22]], labelAnchor:[corridor,nextGap]};
  }
  const forward = a.x < b.x;
  const x1 = forward ? a.x+a.w : a.x, x2 = forward ? b.x : b.x+b.w;
  const y1 = a.y+a.h/2+shift, y2 = b.y+b.h/2+shift;
  if (Math.abs(a.x-b.x) <= a.w+size.columnGap && a.x !== b.x) {
    const offset = (x2-x1)*.55+shift/2;
    const label=[(x1+x2)/2,(y1+y2)/2];
    return {path:`M ${x1} ${y1} C ${x1+offset} ${y1}, ${x2-offset} ${y2}, ${x2} ${y2}`,from:[x1,y1],to:[x2,y2],label,
      alternatives:[[label[0],label[1]-24],[label[0],label[1]+24]]};
  }
  if (a.x === b.x) {
    const corridor = a.x+a.w+16+lane*5;
    const gap = (a.y < b.y ? a.y+a.h : a.y)+(a.y < b.y ? layout.rowGap : -layout.rowGap)/2;
    return {path:`M ${a.x+a.w} ${y1} H ${corridor} V ${y2} H ${b.x+b.w}`,from:[a.x+a.w,y1],to:[b.x+b.w,y2],
      label:[corridor,gap]};
  }
  const track = lane === 1 ? layout.height-16 : 14+lane*5;
  const xOut=x1+(forward?20:-20), xIn=x2+(forward?-20:20);
  return {path:`M ${x1} ${y1} H ${xOut} V ${track} H ${xIn} V ${y2} H ${x2}`,from:[x1,y1],to:[x2,y2],label:[(xOut+xIn)/2,track]};
}

const measureCaption = value => textMetrics?.measureText(value).width ??
  [...value].reduce((width,char)=>width+(char===" "?4:char.charCodeAt(0)<128?8:12),0);

function wireLabel(caption, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of caption.trim().split(/\s+/u)) {
    const next = line ? `${line} ${word}` : word;
    if (measureCaption(next) <= maxWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (line && measureCaption(line+char) > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  lines.push(line);
  return {lines,width:Math.ceil(Math.max(...lines.map(measureCaption))+14),height:8+lines.length*15};
}

function placeLabel(line,{width,height},layout,occupied) {
  const rx=width/2, ry=height/2, gap=4;
  const within=([x,y])=>x-rx>=2 && x+rx<=layout.width-2 && y-ry>=2 && y+ry<=layout.height-2;
  const free=([x,y])=>within([x,y]) && occupied.every(box=>
    x+rx+gap<=box.x || x-rx-gap>=box.x+box.w || y+ry+gap<=box.y || y-ry-gap>=box.y+box.h);
  const bound=([x,y])=>[clamp(x,rx+2,layout.width-rx-2),clamp(y,ry+2,layout.height-ry-2)];
  const preferred=[line.label,...(line.alternatives??[])].map(bound);
  let point=preferred.find(free);
  if (!point) {
    const [x,y]=preferred[0];
    const xs=new Set([x,rx+2,layout.width-rx-2]);
    const ys=new Set([y,ry+2,layout.height-ry-2]);
    for (const box of occupied) {
      xs.add(box.x-rx-gap); xs.add(box.x+box.w+rx+gap);
      ys.add(box.y-ry-gap); ys.add(box.y+box.h+ry+gap);
    }
    let nearest=Infinity;
    for (const left of xs) for (const top of ys) {
      const distance=(left-x)**2+(top-y)**2;
      if (distance<nearest && free([left,top])) {
        nearest=distance;
        point=[left,top];
      }
    }
    if (!point) {
      point=[x,layout.height+ry+gap];
      layout.height+=height+gap*2;
    }
  }
  occupied.push({x:point[0]-rx,y:point[1]-ry,w:width,h:height});
  return point;
}

function wireMarkup(edge, marker, index) {
  const definition = edgeTypes[edge.kind] ?? edgeTypes.relation;
  const status = states[edge.status] ?? (edge.kind === "proposal" ? states.proposed : "");
  const caption = edge.label || definition[0];
  const badge = `${caption}${status ? ` · ${status}` : ""}`;
  const directed = hasDirection(edge);
  const title = `${badge} · ${directed ? "기록된 방향" : "방향 미기록"}`;
  return `<g class="graph-edge" data-graph-edge="${escape(edge.id)}" data-lab-wire="${index}" data-edge-kind="${definition[1]}"
    data-edge-status="${escape(edge.status ?? "")}" ${directed ? "data-lab-wire-directed" : ""} role="button" tabindex="0"
    aria-label="${escape(title)}" aria-pressed="false" style="--graph-edge-delay:${Math.min(index,8)*24}ms">
    <title>${escape(title)}</title>
    <path class="graph-wire-hit"/>
    <path class="lab-wire-base" ${directed ? `marker-end="url(#${marker})"` : ""}/>
    <circle class="graph-port graph-start" r="3"/><circle class="graph-port graph-end" r="3"/>
    ${directed ? '<path class="lab-wire-pulse" pathLength="100"/>' : ""}
    <g class="graph-wire-label" aria-hidden="true">
      <line class="graph-label-leader" stroke="currentColor"/>
      <rect rx="4"/>
      <text text-anchor="middle"></text></g>
  </g>`;
}

function nodeMarkup(node,index) {
  const [type, symbol] = nodeTypes[node.kind] ?? nodeTypes.stage;
  const title = String(node.title ?? "");
  const separator = node.kind==="project" ? title.lastIndexOf("/") : -1;
  const project = separator>0 && separator<title.length-1;
  return `<button class="graph-node" data-graph-node="${escape(node.id)}" data-node-kind="${escape(node.kind)}" type="button"
    aria-pressed="false" style="--graph-node-delay:${Math.min(index,12)*24}ms">
    <span class="graph-node-label"><span class="graph-glyph" aria-hidden="true">${symbol}</span>${type}
      ${node.status && node.status!=="recorded"?`<span class="graph-node-state" data-node-state="${escape(node.status)}">${escape(states[node.status]??"")}</span>`:""}</span>
    <strong${project?` class="graph-project-title" title="${escape(title)}"`:""}>${project
      ? `<span class="graph-project-owner">${escape(title.slice(0,separator))}</span><span class="graph-project-name">${escape(title.slice(separator+1))}</span>`
      : escape(title)}</strong>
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
      <div class="graph-zoom-tools" role="group" aria-label="배율 조절">
        <button type="button" data-graph-command="zoom-out" aria-label="축소" title="축소">−</button>
        <output class="graph-zoom" aria-label="현재 배율">100%</output>
        <button type="button" data-graph-command="zoom-in" aria-label="확대" title="확대">+</button>
      </div>
      ${controls.map(([key,symbol,label,help])=>`<button type="button" data-graph-command="${key}" title="${help}" ${key==="pan"?'aria-pressed="false"':''}><span aria-hidden="true">${symbol}</span><span>${label}</span>${key==="pan"?'<span data-graph-pan-state aria-hidden="true"></span>':""}</button>`).join("")}
    </div>
    <p class="graph-help" id="${marker}-hint" aria-live="polite"></p>
    <div class="lab-canvas graph-viewport" data-graph-viewport data-graph-gesture ${viewState ? 'data-graph-refresh' : ''} tabindex="0" role="region" aria-label="다이어그램. 확대와 화면 이동은 도구를 사용하세요." aria-describedby="${marker}-hint">
      <div class="graph-world">
        ${(model.chapters??[]).map((title,column)=>`<div class="graph-chapter" data-graph-chapter="${column}"><h4>${escape(title)}</h4></div>`).join("")}
        <svg class="lab-wires graph-wires" aria-label="기술 연결선" xmlns="http://www.w3.org/2000/svg">
          <defs><marker id="${marker}" markerWidth="14" markerHeight="14" refX="13" refY="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M 1 1 L 11 7 L 1 13 L 3.5 7 Z" fill="#e4d5f4"/></marker></defs>
          ${edges.map((edge,index)=>wireMarkup(edge,marker,index)).join("")}
        </svg>
        ${nodes.map(nodeMarkup).join("")}
      </div>
    </div>
    <div class="graph-footer">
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
  const hint = panel.querySelector(".graph-help");
  const panState = panel.querySelector("[data-graph-pan-state]");
  const zoomOut = panel.querySelector('[data-graph-command="zoom-out"]');
  const zoomIn = panel.querySelector('[data-graph-command="zoom-in"]');
  const nodeElements = new Map([...world.querySelectorAll("[data-graph-node]")].map(item=>[item.dataset.graphNode,item]));
  const chapterElements = [...world.querySelectorAll("[data-graph-chapter]")];
  const wires = new Map([...svg.querySelectorAll("[data-graph-edge]")].map(item=>[item.dataset.graphEdge,{
    item, paths:[...item.querySelectorAll("path")], label:item.querySelector(".graph-wire-label"),
    caption:item.querySelector(".graph-wire-label text"), box:item.querySelector(".graph-wire-label rect"),
    leader:item.querySelector(".graph-label-leader"),
    start:item.querySelector(".graph-start"), end:item.querySelector(".graph-end"),
  }]));
  const listeners = new AbortController();
  const add = (target,event,handler,options={})=>target.addEventListener(event, handler, {...options,signal:listeners.signal});
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let view, width, height, fittedScale=1, scale=1, x=0, y=0, resizeFrame=0, inView=true, pan=Boolean(viewState?.pan), drag;
  let overview=Boolean(viewState?.overview);
  const content=viewport.closest(".front-view");
  const map=root.closest(".research-map") ?? panel;
  const panButton=panel.querySelector('[data-graph-command="pan"]');
  function updatePan() {
    panButton.setAttribute("aria-pressed",String(pan));
    viewport.toggleAttribute("data-graph-pan",pan);
    panState.textContent = pan ? "켬" : "끔";
    hint.textContent = pan
      ? "그래프의 빈 공간을 드래그해 옮기세요. 키보드는 그래프에 초점을 두고 방향키를 사용하세요."
      : "전체 보기는 모든 노드를 맞추고, 100% 중앙 정렬은 원래 크기로 돌아갑니다.";
  }
  updatePan();

  function applyTransform(updateZoom = true) {
    world.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
    if (updateZoom) {
      output.value = `${Math.round(scale*100)}%`;
      zoomOut.disabled = scale <= Math.min(.5,fittedScale);
      zoomIn.disabled = scale >= 2.5;
    }
  }

  function fit(showOverview = false, reveal = false) {
    if (!view) return;
    overview=showOverview;
    const naturalHeight=view.stacked?view.height:Math.max(372,view.height+38);
    height=naturalHeight;
    if (overview) {
      const controlsHeight=viewport.getBoundingClientRect().top-map.getBoundingClientRect().top;
      const visibleHeight=(content?.clientHeight || window.innerHeight)-controlsHeight-16;
      height=Math.min(naturalHeight,Math.max(222,visibleHeight));
    }
    viewport.style.height=`${height+viewport.offsetHeight-viewport.clientHeight}px`;
    fittedScale = Math.min(width/view.width, height/view.height, 1);
    scale = overview ? fittedScale : 1;
    x=(width-view.width*scale)/2;
    y=(height-view.height*scale)/2;
    applyTransform();
    if (reveal && content) {
      const bounds=content.getBoundingClientRect();
      if (map.getBoundingClientRect().top<bounds.top || viewport.getBoundingClientRect().bottom>bounds.bottom) {
        map.scrollIntoView({block:"start"});
      }
    }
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
    const chapters=model.chapters??[];
    view=arrange(nodes,width,chapters,0);
    if (textMetrics) textMetrics.font=`650 12px ${getComputedStyle(viewport).fontFamily}`;
    const boxes=edges.map(edge=>wireLabel(edge.label || (edgeTypes[edge.kind] ?? edgeTypes.relation)[0],
      view.stacked?Math.min(112,view.width-24):size.columnGap-18));
    const maxLabelHeight=Math.max(0,...boxes.map(label=>label.height));
    if(maxLabelHeight+12>view.rowGap) view=arrange(nodes,width,chapters,maxLabelHeight);
    const occupied=[...view.positions.values(), ...view.chapters.map(({x,y,w})=>({x,y,w,h:chapterHeading-5}))];
    const lines=edges.map((edge,index)=>route(view,edge.from,edge.to,index,parallels.get(edge)));
    const labels=lines.map((line,index)=>line&&placeLabel(line,boxes[index],view,occupied));
    viewport.dataset.graphLayout=view.stacked?"vertical":"horizontal";
    world.style.width=`${view.width}px`;
    world.style.height=`${view.height}px`;
    svg.setAttribute("viewBox",`0 0 ${view.width} ${view.height}`);
    for (const {column,x,y,w,h} of view.chapters) {
      Object.assign(chapterElements[column].style,{left:`${x}px`,top:`${y}px`,width:`${w}px`,height:`${h}px`});
    }
    for (const [id, position] of view.positions) {
      const node=nodeElements.get(String(id));
      Object.assign(node.style,{left:`${position.x}px`,top:`${position.y}px`,width:`${position.w}px`,height:`${position.h}px`});
    }
    edges.forEach((edge,index)=>{
      const wire=wires.get(String(edge.id));
      const line=lines[index];
      if (!line) return;
      for (const path of wire.paths) path.setAttribute("d",line.path);
      const [x,y] = labels[index];
      const label=boxes[index];
      const [anchorX,anchorY]=line.labelAnchor??line.label;
      wire.label.setAttribute("transform",`translate(${x} ${y})`);
      wire.leader.setAttribute("x1",String(anchorX-x));
      wire.leader.setAttribute("y1",String(anchorY-y));
      wire.box.setAttribute("x",String(-label.width/2));
      wire.box.setAttribute("y",String(-label.height/2));
      wire.box.setAttribute("width",String(label.width));
      wire.box.setAttribute("height",String(label.height));
      wire.caption.innerHTML=label.lines.map((text,row)=>
        `<tspan x="0" y="${4+(row-(label.lines.length-1)/2)*15}">${escape(text)}</tspan>`).join("");
      for (const [port, [portX,portY]] of [[wire.start,line.from],[wire.end,line.to]]) {
        port.setAttribute("cx",String(portX));port.setAttribute("cy",String(portY));
      }
    });
    fit(overview);
    if (viewState?.width===width) {
      ({x,y,scale}=viewState);
      applyTransform();
    }
    viewState=undefined;
    viewport.setAttribute("data-lab-drawn","");
    const layoutMark = "radar-research-graph-layout";
    if (!performance.getEntriesByName(layoutMark,"mark").length) performance.mark(layoutMark);
  }

  function requestDraw() {
    if (!resizeFrame) resizeFrame=requestAnimationFrame(draw);
  }

  function select(node,edge,example=false) {
    const hasSelection = Boolean(node || edge) && !example;
    const related = new Set(node ? [String(node.id)] : []);
    const activeEdges = edges.filter(item=>edge ? item.id===edge.id : node && (item.from===node.id || item.to===node.id));
    const activeIds = new Set(activeEdges.map(item=>String(item.id)));
    for (const item of activeEdges) { related.add(String(item.from)); related.add(String(item.to)); }
    for (const [id,element] of nodeElements) {
      element.setAttribute("aria-pressed",String(String(node?.id ?? "")===id));
      element.toggleAttribute("data-graph-dim",hasSelection && !related.has(id));
    }
    for (const [id,{item}] of wires) {
      item.setAttribute("aria-pressed",String(hasSelection && String(edge?.id ?? "")===id));
      item.toggleAttribute("data-lab-active",activeIds.has(id));
      item.toggleAttribute("data-graph-dim",hasSelection && !activeIds.has(id));
    }
    if (!example) onSelect(node ? {node} : edge ? {edge} : undefined);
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
        updatePan();
      } else if (key==="fit" || key==="reset") fit(key==="fit",key==="fit");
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
    else if (event.key==="Home") fit(true);
    else if (pan && event.key.startsWith("Arrow")) {
      x+=event.key==="ArrowLeft"?28:event.key==="ArrowRight"?-28:0;
      y+=event.key==="ArrowUp"?28:event.key==="ArrowDown"?-28:0;
      applyTransform(false);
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
    x=nextX;y=nextY;applyTransform(false);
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

  return {
    clearSelection:()=>select(),
    snapshot:()=>({x,y,scale,width,pan,overview}),
    dispose(){
      listeners.abort();resize.disconnect();visibility.disconnect();
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      for (const animation of viewport.getAnimations({subtree:true})) animation.cancel();
    },
  };
}
