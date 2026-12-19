const groups = {relation:"결합 근거",application:"응용 기록",plan:"개발 방향"};

export function setupResearch(root,{load,escape,route,message,error,alignSection}) {
  const search = root.querySelector("#research-q");
  const filter = root.querySelector("#research-filter");
  const panel = root.querySelector("#research-panel");
  const tabs = [...root.querySelectorAll("[data-tab]")];
  const more = root.querySelector("#more-research");
  const scope = root.querySelector("#research-scope");
  const projects = new Map();
  const records = [];
  let page=0, pending=false, hasNext=false, mode="board", selected, preferred, stageIndex=0, side=0, failed=false, wireObserver;
  const projectLink = (project,label) => project ? `<a href="${route("projects",project.id)}">${escape(label ?? project.repo)}</a>` : "";
  const from = item => projects.get(item.sourceId ?? item.from);
  const to = item => projects.get(item.targetId ?? item.to);
  const categories = item => {
    const project = from(item);
    const labels = [];
    if (project?.applications) labels.push("application");
    if (project?.developmentPlan) labels.push("plan");
    if (item.body || !labels.length) labels.unshift("relation");
    return labels;
  };
  const stageData = item => {
    const source = from(item);
    return [
      ["핵심 기술",source?.coreTechnologies],["알고리즘",source?.algorithms],
      ["재사용 모듈",source?.modules],["기술 응용",source?.applications],
      ["결합 근거",item.body],["개발 방향",source?.developmentPlan],
    ].filter(([,value])=>value);
  };
  const summary = (value, count=128) => {
    const raw = String(value ?? "");
    const sample = raw.slice(0,count);
    return raw.length > count ? sample.trimEnd() + "…" : sample;
  };
  function matching() {
    const term=search.value.trim().toLocaleLowerCase();
    return records.filter(r => (!filter.value || categories(r).includes(filter.value)) &&
      [r.title,r.body,from(r)?.repo,to(r)?.repo,from(r)?.verification,...stageData(r).map(([,value])=>value)]
        .some(value=>String(value??"").toLocaleLowerCase().includes(term)));
  }
  function card(item) {
    return `<article class="research-card">
      <small>${escape([from(item)?.repo,to(item)?.repo].filter(Boolean).join(item.directionKnown ? " → " : " · ") || "저장소 미확인")}</small>
      <h3>${escape(item.title)}</h3>
      ${item.body ? `<p>${escape(summary(item.body))}</p>` : ""}
      ${from(item)?.verification ? `<div class="research-verification">${escape(summary(from(item).verification,70))}</div>` : ""}
      <footer><button type="button" data-flow="${records.indexOf(item)}">흐름 열기</button>${projectLink(from(item),item.directionKnown?"원본 기술":"저장소 상세")}</footer>
    </article>`;
  }
  function board(items) {
    return `<div class="research-board">${Object.entries(groups).map(([key,label])=>{
      if (filter.value && filter.value!==key) return "";
      const entries=items.filter(item=>categories(item).includes(key));
      return `<section><h3>${label}<span>${entries.length}</span></h3>
        ${entries.map(card).join("") || message("등록된 항목이 없습니다.")}</section>`;
    }).join("")}</div>`;
  }
  function flow(item,items) {
    const source=from(item), target=to(item);
    const sourceLabel=item.directionKnown?"원본 저장소":"저장소 A · 방향 미기록";
    const stages=stageData(item);
    const active=side===1 ? ["결합 근거",item.body] : stages[stageIndex];
    return `<label class="research-select">연구 대상 <select id="flow-target">${items.map(r=>`<option value="${records.indexOf(r)}" ${r===item?"selected":""}>${escape(r.title)}</option>`).join("")}</select></label>
      <div class="network" ${item.directionKnown?"":"data-undirected"}>
        <svg class="network-wires" aria-hidden="true" viewBox="0 0 1000 430" preserveAspectRatio="none">${[0,1,2,3].map(i=>`<g data-wire="${i}" ${[side,3].includes(i)?"data-active":""}><path class="wire"/><path class="signal" pathLength="100"/></g>`).join("")}</svg>
        <div class="network-in">
          <div class="network-node" data-node="0" ${side===0?"data-active":""}><small>${sourceLabel}</small>${projectLink(source)}
            <button type="button" data-endpoint="0" aria-pressed="${side===0}">분석 근거 보기</button></div>
          <div class="network-node" data-node="1" ${side===1?"data-active":""}><small>${item.directionKnown?"관련 저장소":"저장소 B"}</small>${projectLink(target)}
            <button type="button" data-endpoint="1" aria-pressed="${side===1}">관계 근거 보기</button></div>
        </div>
        <div class="network-center">
          <div class="network-node study" data-node="center"><small>저장된 기술 분석</small><h3>${escape(item.title)}</h3>
            <ol>${stages.map(([label],i)=>`<li><button type="button" data-stage="${i}" aria-pressed="${side===0 && i===stageIndex}">${label}</button></li>`).join("")}</ol>
          </div>
          ${source?.verification ? `<div class="network-node network-verification"><small>검증 상태</small><p>${escape(source.verification)}</p></div>`:""}
        </div>
        <div class="network-out">
          <div class="network-node" data-node="2"><small>${item.directionKnown?"결합 대상":"관련 기술"}</small>${projectLink(target)}${target?.modules ? `<p>${escape(target.modules)}</p>` : ""}</div>
          <div class="network-node evidence" data-node="3" data-active tabindex="0" aria-labelledby="evidence-label"><small id="evidence-label">${escape(active?.[0] ?? "저장 근거")}</small>
            <p id="evidence-text" tabindex="0" aria-live="polite">${escape(active?.[1] || "상세 기록이 없습니다.")}</p>${projectLink(source,"기술 상세 열기")}</div>
        </div>
      </div>`;
  }
  function connectNodes() {
    wireObserver?.disconnect();
    const network=panel.querySelector(".network");
    if (!network)return;
    const svg=network.querySelector(".network-wires");
    const center=network.querySelector('[data-node="center"]');
    const nodes=[0,1,2,3].map(id=>network.querySelector(`[data-node="${id}"]`));
    const update=()=>{
      const bounds=network.getBoundingClientRect();
      const middle=center.getBoundingClientRect();
      const stage=center.querySelector('[data-stage][aria-pressed="true"]')?.getBoundingClientRect();
      if(!bounds.width||!bounds.height)return;
      svg.setAttribute("viewBox",`0 0 ${bounds.width} ${bounds.height}`);
      const port=stage ? stage.top+stage.height*.5-middle.top : middle.height*.5;
      const cy=middle.top+port-bounds.top;
      center.style.setProperty("--port-y",port+"px");
      for(const [i,node] of nodes.entries()){
        const box=node.getBoundingClientRect(),incoming=i<2;
        const x1=(incoming?box.right:middle.right)-bounds.left;
        const x2=(incoming?middle.left:box.left)-bounds.left;
        const ny=box.top+box.height*.5-bounds.top;
        const y1=incoming?ny:cy, y2=incoming?cy:ny;
        const bend=(x2-x1)*.58;
        for(const path of svg.querySelectorAll(`[data-wire="${i}"] path`)) {
          path.setAttribute("d",`M ${x1} ${y1} C ${x1+bend} ${y1}, ${x2-bend} ${y2}, ${x2} ${y2}`);
        }
      }
    };
    update();
    network.addEventListener("flowstage",update);
    if ("ResizeObserver" in window){
      wireObserver=new ResizeObserver(update);
      for(const element of [network,center,...nodes])wireObserver.observe(element);
    }
  }
  function render() {
    const items=matching();
    const visible = items.includes(preferred) ? preferred : items[0];
    if (visible!==selected) {selected=visible;stageIndex=0;side=0;}
    if (!page && pending) panel.innerHTML=message("기술 연결을 불러오는 중입니다.");
    else if (!page && failed) panel.innerHTML=error;
    else if (mode==="board") panel.innerHTML=board(items);
    else if (!items.length) panel.innerHTML=message("조건에 맞는 기술 연결이 없습니다.");
    else if (mode==="flow") panel.innerHTML=flow(selected,items);
    else panel.innerHTML=`<div class="research-list">${items.map(card).join("")}</div>`;
    connectNodes();
    more.hidden=!hasNext && (!failed || !page);
    more.disabled=pending;
    more.textContent=failed?"다시 시도":"연구 더 불러오기";
    scope.textContent=page ? `검색·분류 범위 · 불러온 연결 ${records.length}건` : "";
    panel.setAttribute("aria-labelledby",mode+"-tab");
    alignSection();
  }
  function activate(tab,focus=true) {
    if (mode===tab.dataset.tab) {
      if(focus) tab.focus({preventScroll:true});
      return;
    }
    mode=tab.dataset.tab;
    for (const entry of tabs) {
      entry.setAttribute("aria-selected",String(entry===tab));
      entry.tabIndex=entry===tab?0:-1;
    }
    if(focus) tab.focus({preventScroll:true});
    render();
  }
  async function nextPage() {
    if(pending)return;
    pending=true;
    failed=false;
    if(!page)render();
    more.disabled=true;
    try {
      const result=await load("/api/relations?view=research&limit=12&relationPage="+(page+1));
      for(const entry of result.projects)projects.set(entry.id,entry);
      records.push(...result.items);
      page++;
      hasNext=result.hasNext;
    } catch { failed=true; }
    finally {pending=false;render();}
  }
  root.addEventListener("click",event=>{
    const tab=event.target.closest("[data-tab]");
    const item=event.target.closest("[data-flow]");
    const stage=event.target.closest("[data-stage]");
    const endpoint=event.target.closest("[data-endpoint]");
    if(tab)activate(tab);
    else if(item){preferred=records[Number(item.dataset.flow)];stageIndex=0;side=0;activate(tabs[1]);}
    else if(stage || endpoint){
      side=Number(endpoint?.dataset.endpoint ?? 0);
      if(stage) stageIndex=Number(stage.dataset.stage);
      const active=side===1 ? ["결합 근거",selected.body] : stageData(selected)[stageIndex];
      panel.querySelector("#evidence-label").textContent=active?.[0] ?? "저장 근거";
      panel.querySelector("#evidence-text").textContent=active?.[1] || "상세 기록이 없습니다.";
      for(const button of panel.querySelectorAll("[data-stage]"))button.setAttribute("aria-pressed",String(side===0 && Number(button.dataset.stage)===stageIndex));
      for(const button of panel.querySelectorAll("[data-endpoint]")) {
        const active=Number(button.dataset.endpoint)===side;
        button.setAttribute("aria-pressed",String(active));
        button.closest("[data-node]").toggleAttribute("data-active",active);
      }
      for(const wire of panel.querySelectorAll("[data-wire]"))wire.toggleAttribute("data-active",[side,3].includes(Number(wire.dataset.wire)));
      panel.querySelector(".network").dispatchEvent(new Event("flowstage"));
    } else if(event.target.closest("[data-retry]")||event.target===more)nextPage();
  });
  root.addEventListener("keydown",event=>{
    const index=tabs.indexOf(event.target);
    if(index<0)return;
    const offset={ArrowLeft:-1,ArrowRight:1,Home:-index,End:tabs.length-index-1}[event.key];
    if(offset===undefined)return;
    event.preventDefault();
    activate(tabs[(index+offset+tabs.length)%tabs.length]);
  });
  panel.addEventListener("change",event=>{
    if(event.target.id!=="flow-target")return;
    preferred=records[Number(event.target.value)];stageIndex=0;side=0;render();
    panel.querySelector("#flow-target")?.focus({preventScroll:true});
  });
  search.addEventListener("input",render);
  filter.addEventListener("change",render);
  nextPage();
}
