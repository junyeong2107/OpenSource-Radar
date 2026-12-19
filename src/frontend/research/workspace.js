import {GRAPH_TYPES, RELATION_KINDS, EVIDENCE_STATES, relationKey, relationEndpoints, matchesRelation, loadResearch, loadResearchDetails, buildGraph} from '/phase64-research-data.js';
import {renderGraph} from '/phase64-graph.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const modes = {flow:'연결 흐름', board:'보드', list:'목록'};
const lanes = {relation:'결합 근거', application:'응용 기록', plan:'개발 방향'};
const recordStates = {recorded:'저장 기록', proposed:'가설·제안', unknown:'미기록'};
const options = values => Object.entries(values).map(([key,label]) => `<option value="${escape(key)}">${escape(label)}</option>`).join('');
const localLink = (id) => `/projects/${encodeURIComponent(id)}`;
const sliceSize = 36;
const graphDescriptions = {
  flow:'연구 대상에서 핵심 기술 분석, 검증 근거, 후속 연구까지의 순서를 살펴봅니다.',
  relationships:'두 프로젝트의 공통 기술과 차이, 기록된 관계를 비교합니다.',
  combination:'두 기술을 어떻게 연결할 수 있는지, 결합 제안과 제약을 살펴봅니다.',
  application:'기술을 어디에 활용할 수 있는지, 검증 근거와 후속 아이디어를 살펴봅니다.',
};
const recentDetailsMs = 30_000;
const nodeAppearance = ['id','title','kind','column','row','status'];
const edgeAppearance = ['id','from','to','label','kind','status','directed'];
function sameAppearance(left,right,fields) {
  return left.length===right.length && left.every((item,index)=>
    fields.every(field=>item[field]===right[index][field])
  );
}

export function mountResearch(root) {
  root.classList.add('lab-section','lab-research');
  root.setAttribute('aria-labelledby','lab-research-title');
  root.innerHTML = `<header class="lab-heading"><h2 id="lab-research-title">연결 연구</h2><nav aria-label="연결 연구 관련 페이지"><a href="/technical">심층 분석</a><a href="/applications">기술 응용</a><a href="/combinations">기술 결합</a><a href="/ideas">개발 기회 ↗</a></nav></header>
    <div class="lab-surface research-desk">
      <div class="lab-toolbar"><div class="lab-segment lab-mode" role="tablist" aria-label="연구 뷰">${Object.entries(modes).map(([value,label])=>`<button type="button" id="lab-tab-${value}" role="tab" aria-controls="lab-research-panel" data-lab-mode="${value}" aria-selected="${value==='flow'}" tabindex="${value==='flow'?0:-1}">${label}</button>`).join('')}</div><p class="lab-status" role="status"></p><button type="button" class="front-button" data-research-partial-retry hidden>전체 목록 다시 불러오기</button></div>
      <div class="research-columns">
        <aside class="research-filters" aria-label="연구 대상 및 필터">
          <label>연구 검색<input type="search" name="query" placeholder="프로젝트 또는 분석 근거" autocomplete="off"></label>
          <label>중심 프로젝트<select name="project"><option value="">전체 프로젝트</option></select></label>
          <label>기술 분야<select name="category"><option value="">전체 분야</option></select></label>
          <label>관계 유형<select name="kind"><option value="">전체 관계</option>${options(RELATION_KINDS)}</select></label>
          <label>검증 근거<select name="evidence"><option value="">전체 상태</option>${options(EVIDENCE_STATES)}</select></label>
          <label>연구 대상<select data-lab-target></select></label>
          <div class="research-neighbors" aria-label="연결된 프로젝트"></div>
        </aside>
        <div class="lab-research-content research-content" id="lab-research-panel" role="tabpanel" aria-labelledby="lab-tab-flow" tabindex="0"></div>
      </div>
    </div>`;

  const panel=root.querySelector('#lab-research-panel');
  const filters=root.querySelector('.research-filters');
  const target=filters.querySelector('[data-lab-target]');
  const status=root.querySelector('[role=status]');
  const tabs=[...root.querySelectorAll('[data-lab-mode]')];
  const selectedFilters=()=>Object.fromEntries([...filters.querySelectorAll('[name]')].map(input=>[input.name,input.value]));
  let projects=new Map(), records=[], filtered=[], preferred='', relation, supplemental;
  let targetRecords=[];
  let mode='flow', graphType='flow', selectedItem, limit=sliceSize, complete=false, loading=false, failure=false;
  let detailsOpen=true, detailsRequest, detailsFrame, graph, currentGraph;
  let recentDetails;

  function project(id) { return supplemental?.projects?.get(id) ?? projects.get(id) ?? {id}; }
  function byRelation(item) { return relationEndpoints(item).map(id=>project(id)); }
  function setOptions(name, entries) {
    const select=filters.querySelector(`[name="${name}"]`);
    if (select.length===entries.length+1 && entries.every(([id,label],index)=>
      select.options[index+1].value===id && select.options[index+1].text===label
    )) return;
    const previous=select.value;
    select.length=1;
    const choices=document.createDocumentFragment();
    for (const [id,label] of entries) choices.append(new Option(label,id));
    select.append(choices);
    select.value=previous;
    if (select.selectedIndex<0) select.selectedIndex=0;
  }
  function groups(item) {
    const repos=byRelation(item);
    return ['relation', ...(repos.some(p=>p.applications)?['application']:[]), ...(repos.some(p=>p.developmentPlan)?['plan']:[])];
  }
  function card(item, lane) {
    const repos=byRelation(item);
    const field=lane==='application'?'applications':'developmentPlan';
    const wording=lane==='relation'||!lane?item.body:repos.find(p=>p[field])?.[field];
    return `<article class="lab-card"><div class="lab-card-meta">${repos.map(p=>`<a href="${localLink(p.id)}">${escape(p.repo??p.id)}</a>`).join(item.directionKnown?' → ':' · ')}</div><h3>${escape(item.title)}</h3>${wording?`<p>${escape(String(wording).slice(0,145))}</p>`:''}<button type="button" class="lab-card-flow" data-research-open="${escape(relationKey(item))}">연결 흐름 ↗</button></article>`;
  }
  function renderCollection() {
    const items=filtered.slice(0,limit);
    const body=mode==='board'?`<div class="lab-board">${Object.entries(lanes).map(([key,label])=>{
      const matches=items.filter(item=>groups(item).includes(key));
      return `<section class="lab-lane" aria-label="${label}"><h3 class="lab-lane-title">${label}<span>${matches.length}</span></h3><div class="lab-lane-cards">${matches.map(item=>card(item,key)).join('')||'<p class="lab-state">관련 기록 없음</p>'}</div></section>`;
    }).join('')}</div>`:`<div class="lab-research-list">${items.map(item=>card(item)).join('')}</div>`;
    panel.innerHTML=body+(items.length<filtered.length?'<button type="button" class="front-button" data-research-more>연구 더 보기</button>':'');
  }

  function link(item) {
    try {
      const url=new URL(item.href??item.url,location.origin);
      if (!['https:','http:'].includes(url.protocol)) return '';
      return `<li><a href="${escape(url.href)}"${url.origin===location.origin?'':' target="_blank" rel="noopener noreferrer"'}>${escape(item.label??item.title??url.hostname)} ↗</a></li>`;
    } catch { return ''; }
  }
  function renderInspector(item=selectedItem) {
    const inspector=panel.querySelector('.research-inspector');
    if (!inspector) return;
    const node=item?.node, edge=item?.edge;
    const primary=node??edge;
    const selection=panel.querySelector('[data-research-selection]');
    const label=node?.title??edge?.label??'연결';
    selection.textContent=primary ? `${node?'노드':'연결선'} 선택 · ${label}` : '노드나 연결선을 선택하면 상세 분석을 볼 수 있습니다.';
    panel.querySelector('[data-research-show-detail]').hidden=!primary;
    panel.querySelector('[data-research-clear-selection]').hidden=!primary;
    const linked=(node?currentGraph?.edges.filter(wire=>wire.from===node.id||wire.to===node.id):edge?[edge]:[])??[];
    const adjacent=linked.map(wire=>{
      const from=currentGraph.nodes.find(point=>point.id===wire.from)?.title;
      const to=currentGraph.nodes.find(point=>point.id===wire.to)?.title;
      return `${from??''} ${wire.directed?'→':'·'} ${to??''} (${wire.label??''})`;
    });
    const reports=(supplemental?.reports??[]).map(record=>link({href:`/reports/${encodeURIComponent(record.id)}`,title:record.title})).join('');
    const ideas=(supplemental?.ideas??[]).map(record=>link({href:`/ideas?q=${encodeURIComponent(record.title)}`,title:record.title})).join('');
    const sources=[...(node?.href?[{href:node.href,title:'상세 보기'}]:[]),...(node?.sourceLinks??edge?.sourceLinks??[])].map(link).join('');
    inspector.querySelector('.research-inspector-body').innerHTML=`<p class="research-inspector-kind">${edge?'선택한 연결':node?'선택한 노드':'연구 개요'}</p>
      <h3>${escape(node?.title??edge?.label??relation?.title)}</h3>
      ${recordStates[primary?.status]?`<p>${recordStates[primary.status]}</p>`:''}
      <p class="research-evidence-text">${escape(primary?.detail??relation?.body??'저장된 근거가 없습니다.')}</p>
      ${edge?`<p>${edge.directed?'저장된 방향이 있는 연결':'방향 정보 없음'}</p>`:''}
      ${adjacent.length?`<h4>연결된 항목</h4><ul>${adjacent.map(value=>`<li>${escape(value)}</li>`).join('')}</ul>`:''}
      ${sources?`<h4>출처 및 상세</h4><ul>${sources}</ul>`:''}
      <h4>관련 보고서</h4>${reports?`<ul>${reports}</ul>`:'<p>연결된 보고서 기록 없음</p>'}
      <h4>후속 개발 아이디어</h4>${ideas?`<ul>${ideas}</ul>`:'<p>연결된 아이디어 기록 없음</p>'}
      ${supplemental?.warnings?.length?'<p>일부 상세 자료를 가져오지 못했습니다.</p>':''}`;
  }

  function resolveSelection(item) {
    if (item?.node) {
      const node=currentGraph.nodes.find(point=>point.id===item.node.id);
      return node?{node}:undefined;
    }
    if (item?.edge) {
      const edge=currentGraph.edges.find(wire=>wire.id===item.edge.id);
      return edge?{edge}:undefined;
    }
  }

  function selectDiagramItem(item) {
    selectedItem=resolveSelection(item);
    renderInspector();
  }

  function renderDiagram() {
    const [leftId,rightId]=relationEndpoints(relation);
    const left=projects.get(leftId), right=projects.get(rightId);
    if (currentGraph?.relation===relation && currentGraph.type===graphType &&
        currentGraph.left===left && currentGraph.right===right && currentGraph.supplemental===supplemental) return;

    if (!panel.querySelector('[data-research-graph]')) {
      panel.innerHTML=`<div class="research-diagram-tools"><label>분석 유형<select data-research-type aria-describedby="research-type-help">${options(GRAPH_TYPES)}</select></label><p id="research-type-help"></p><small data-research-summary></small></div>
        <div class="research-analysis"><div class="research-map">
          <div class="research-map-selection"><p role="status" data-research-selection></p><button class="front-button" type="button" data-research-show-detail hidden>상세 보기</button><button class="front-button" type="button" data-research-clear-selection hidden>선택 해제</button></div>
          <div data-research-graph></div>
        </div><details class="research-inspector"${detailsOpen?' open':''}><summary>상세 분석</summary><div class="research-inspector-body"></div></details></div>`;
      panel.querySelector('[data-research-type]').value=graphType;
      panel.querySelector('.research-inspector').addEventListener('toggle',event=>{ detailsOpen=event.target.open; });
    }
    const graphKey=`${graphType}:${relationKey(relation)}`;
    const graphRoot=panel.querySelector('[data-research-graph]');
    const sameDiagram=currentGraph?.key===graphKey;
    const model=buildGraph(graphType,relation,projects,supplemental);
    const preserveGraph=sameDiagram && sameAppearance(currentGraph.nodes,model.nodes,nodeAppearance) &&
      sameAppearance(currentGraph.edges,model.edges,edgeAppearance);
    if (sameDiagram && !preserveGraph && graphRoot.querySelector('[data-graph-dragging]')) {
      graphRoot.querySelector('[data-graph-viewport]').addEventListener('lostpointercapture',render,{once:true});
      return;
    }
    currentGraph={...model,key:graphKey,type:graphType,relation,left,right,supplemental};
    selectedItem=resolveSelection(selectedItem);
    const summary=panel.querySelector('[data-research-summary]');
    if (summary.textContent!==(model.summary??'')) summary.textContent=model.summary??'';
    panel.querySelector('#research-type-help').textContent=graphDescriptions[graphType];
    if (preserveGraph) {
      renderInspector();
      return;
    }
    const focused=graphRoot.contains(document.activeElement)?document.activeElement.dataset:null;
    const focusKey=['graphNode','graphEdge','graphCommand','graphViewport'].find(key=>focused?.[key]!==undefined);
    const focusValue=focusKey?focused[focusKey]:undefined;
    const viewState=sameDiagram?graph?.snapshot():undefined;
    graph?.dispose();
    graph=renderGraph(graphRoot,model,selectDiagramItem,selectedItem,viewState);
    if (!selectedItem) renderInspector();
    if (focusKey) {
      [...graphRoot.querySelectorAll('[data-graph-node],[data-graph-edge],[data-graph-command],[data-graph-viewport]')].find(element=>
        element.dataset[focusKey]===focusValue
      )?.focus({preventScroll:true});
    }
  }

  function cancelDetails() {
    if (detailsFrame!==undefined) cancelAnimationFrame(detailsFrame);
    detailsFrame=undefined;
    detailsRequest?.abort();
    detailsRequest=undefined;
  }

  function scheduleDetails() {
    if (supplemental || detailsFrame!==undefined || detailsRequest) return;
    // Let the graph draw and paint before selected-project, report and idea requests.
    detailsFrame=requestAnimationFrame(()=>{
      detailsFrame=requestAnimationFrame(async ()=>{
        detailsFrame=undefined;
        const request=new AbortController();
        detailsRequest=request;
        const requestedRelation=relation;
        let data;
        try { data=await loadResearchDetails(requestedRelation,{signal:request.signal}); }
        catch { data={warnings:['request']}; }
        if (detailsRequest!==request || request.signal.aborted) return;
        detailsRequest=undefined;
        supplemental=data;
        if(!data.warnings?.length) recentDetails={relation:requestedRelation,data,expires:performance.now()+recentDetailsMs};
        render();
      });
    });
  }

  function render() {
    panel.setAttribute('aria-labelledby',`lab-tab-${mode}`);
    panel.setAttribute('aria-busy',String(loading&&!records.length));
    status.textContent=loading?`관계 ${records.length}건 불러오는 중`:`일치 ${filtered.length}건 · 전체 ${records.length}건${complete?'':' · 일부 자료'}`;
    root.querySelector('[data-research-partial-retry]').hidden=!failure||!records.length;
    if (mode==='flow'&&relation) {
      renderDiagram();
      scheduleDetails();
      return;
    }
    cancelDetails();
    graph?.dispose();
    graph=undefined;
    currentGraph=undefined;
    if (!filtered.length) {
      panel.innerHTML=`<p class="lab-state">${loading?'연구 자료를 불러오는 중입니다.':failure?'자료를 불러오지 못했습니다.':'조건에 맞는 기술 관계가 없습니다.'}${failure?' <button type="button" data-research-retry>다시 시도</button>':''}</p>`;
    } else renderCollection();
  }

  function update() {
    const selections=selectedFilters();
    filtered=Object.values(selections).some(Boolean)
      ? records.filter(item=>(!selections.project||relationEndpoints(item).includes(selections.project))&&matchesRelation(item,projects,selections))
      : records;
    if (targetRecords!==filtered) {
      let common=0;
      while (common<filtered.length && targetRecords[common]===filtered[common]) common++;
      if (target.length!==common || filtered.length!==common) {
        target.length=common;
        const choices=document.createDocumentFragment();
        for (let index=common; index<filtered.length; index++) {
          const item=filtered[index];
          choices.append(new Option(item.title,relationKey(item)));
        }
        target.append(choices);
      }
      targetRecords=filtered;
    }
    if (preferred) target.value=preferred;
    if (!preferred || (target.selectedIndex<0 && filtered.length)) target.selectedIndex=0;
    const next=filtered[target.selectedIndex];
    target.disabled=!next;
    const ids=next?relationEndpoints(next):[];
    filters.querySelector('.research-neighbors').innerHTML=ids.map(id=>`<a href="${localLink(id)}">${escape(project(id).repo??id)}</a>`).join('');
    if (relation!==next) {
      cancelDetails();
      relation=next;
      supplemental=recentDetails?.relation===next && performance.now()<recentDetails.expires ? recentDetails.data : undefined;
      selectedItem=undefined;
    }
    render();
  }

  function activate(next, focus, refreshSelection=false) {
    mode=next;
    for (const tab of tabs) {
      const active=tab.dataset.labMode===mode;
      tab.tabIndex=active?0:-1;
      tab.setAttribute('aria-selected',String(active));
      if (active&&focus) tab.focus({preventScroll:true});
    }
    if (refreshSelection) update();
    else render();
  }
  async function refresh() {
    if (loading) return;
    recentDetails=undefined;
    loading=true; failure=false;
    render();
    function ingest(data) {
      records=data.relations; projects=data.projects; complete=Boolean(data.complete);
      setOptions('project',[...projects].map(([id,p])=>[id,p.repo??id]).sort((a,b)=>a[1].localeCompare(b[1])));
      setOptions('category',[...new Set([...projects.values()].map(p=>p.category).filter(Boolean))].sort().map(value=>[value,value]));
      update();
    }
    try {
      const data=await loadResearch({onPage:ingest});
      loading=false;
      ingest(data);
    } catch {
      loading=false;
      failure=true;
      render();
    }
  }

  filters.addEventListener('input',event=>{
    if (event.target===target) preferred=target.value;
    limit=sliceSize;
    update();
  });
  panel.addEventListener('change',event=>{
    if (!event.target.matches('[data-research-type]')) return;
    graphType=event.target.value;
    selectedItem=undefined;
    render();
  });
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if (!button) return;
    if (button.dataset.labMode) activate(button.dataset.labMode);
    else if (button.hasAttribute('data-research-show-detail')) {
      const inspector=panel.querySelector('.research-inspector');
      inspector.open=true;
      inspector.querySelector('summary').focus({preventScroll:true});
      inspector.scrollIntoView({block:'nearest'});
    } else if (button.hasAttribute('data-research-clear-selection')) {
      graph?.clearSelection();
      panel.querySelector('[data-graph-viewport]')?.focus({preventScroll:true});
    } else if (button.hasAttribute('data-research-retry')||button.hasAttribute('data-research-partial-retry')) void refresh();
    else if (button.hasAttribute('data-research-more')) { limit+=sliceSize; render(); }
    else if (button.dataset.researchOpen) { preferred=button.dataset.researchOpen; activate('flow',false,true); target.focus(); }
  });
  root.querySelector('[role=tablist]').addEventListener('keydown',event=>{
    const index=tabs.indexOf(event.target), offset={ArrowLeft:-1,ArrowRight:1,Home:-index,End:tabs.length-index-1}[event.key];
    if (index<0||offset==null) return;
    event.preventDefault();
    activate(tabs[(index+offset+tabs.length)%tabs.length].dataset.labMode,true);
  });
  return refresh();
}
