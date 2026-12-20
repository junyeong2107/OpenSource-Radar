import {chromium, devices} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {verifyUsability} from './usability-review.mjs';
import {verifyArchive} from './archive-review.mjs';

const base = new URL(process.env.RADAR_REVIEW_URL ?? 'http://127.0.0.1:8814').origin;
const expected = process.env.RADAR_REVIEW_COMMIT ?? process.env.GITHUB_SHA;
const output = process.env.RADAR_REVIEW_DIR ?? 'dist/review-artifacts';
await mkdir(output, {recursive: true});
const results = {target: base, commit: null, profiles: {}, passed: false};
const channel = process.env.RADAR_REVIEW_CHANNEL;
let launchOptions = {channel:channel || undefined};
if (channel === 'ci-chromium') {
  const {default:shell} = await import('@sparticuz/chromium');
  launchOptions = {executablePath:await shell.executablePath()};
}
const browser = await chromium.launch(launchOptions);
const scenes = [['intro','.phase64-scene'], ['discovery','.lab-table'], ['research','.lab-canvas[data-lab-drawn]'], ['workspace','.phase-file']];
const railRoutes = ['/overview','/#discovery','/#research','/#workspace','/reports','/ideas','/search'];

async function assertPublic() {
  const result = await fetch(base);
  assert.equal(result.status, 200);
  results.commit = result.headers.get('x-radar-review-commit');
  assert.match(results.commit ?? '', /^[0-9a-f]{40}$/);
  if (expected) assert.equal(results.commit, expected);
  for (const path of ['/dashboard', '/database', '/operations', '/watchlist', '/api/database', '/api/backup', '/mcp']) {
    const blocked = await fetch(base + path, {headers:{'oai-authenticated-user-email':'radar-preview-seed@example.test','oai-authenticated-user-id':'radar-preview-seed'}});
    assert.equal(blocked.status, 404, path);
  }
  assert.equal((await fetch(base + '/api/write', {method:'POST'})).status, 405);
  const projects = await (await fetch(base + '/api/projects')).json();
  assert.ok(projects.items.length > 0);
  assert.ok(projects.items.every(project => project.repo.startsWith('radar-local-fixtures/')));
  assert.ok((await (await fetch(base + '/api/relations?view=research')).json()).items.length > 0);
}

async function show(page, name, selector) {
  await page.waitForFunction(scene => document.body.dataset.scene === scene && !document.body.hasAttribute('data-scene-transition'), name);
  await page.locator(selector).first().waitFor();
}

async function fontsReady(page) {
  await page.evaluate(() => document.fonts.ready.then(() => document.fonts.status));
}

async function verifyKorean(context, page) {
  await fontsReady(page);
  const connection=await context.newCDPSession(page);
  try {
    await connection.send('DOM.enable');
    await connection.send('CSS.enable');
    const {root}=await connection.send('DOM.getDocument');
    const korean=channel==='ci-chromium'?/Noto Sans (CJK )?KR/i:/Noto Sans|Malgun Gothic|Apple SD Gothic Neo|맑은 고딕|Gulim|Dotum|Batang/i;
    const actual={};
    for (const [label,selector,min] of [['heading','#lab-research-title',4],['edge','.graph-wire-label text',2]]) {
      const {nodeId}=await connection.send('DOM.querySelector',{nodeId:root.nodeId,selector});
      const {fonts}=await connection.send('CSS.getPlatformFontsForNode',{nodeId});
      assert.ok(fonts.some(font=>korean.test(font.familyName)&&font.glyphCount>=min),`Korean ${label} glyphs are missing: ${JSON.stringify(fonts)}`);
      actual[label]=fonts;
    }
    return actual;
  } finally { await connection.detach(); }
}

async function measure(context, target = base, baseline = false) {
  const page = await context.newPage();
  const start = performance.now();
  await page.goto(target + '/#research',{timeout:18000,waitUntil:'domcontentloaded'});
  await show(page, 'research', scenes[2][1]);
  const initialGraphMs = performance.now() - start;
  const session = await context.newCDPSession(page);
  await session.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(({name,value}) => [name,value]));
  const before = await metrics();
  const sample = await page.evaluate(() => new Promise(resolve => {
    let start, previous;
    const gaps = [];
    const limit = setTimeout(() => resolve(null), 5000);
    function tick(now) {
      start ??= now;
      if (previous !== undefined) gaps.push(now - previous);
      previous = now;
      if (now - start < 2000) return requestAnimationFrame(tick);
      clearTimeout(limit);
      gaps.sort((a,b) => a-b);
      resolve({seconds:(now-start)/1000, frames:gaps.length, p95Ms:gaps[Math.floor(gaps.length*.95)], longFrames:gaps.filter(gap=>gap>33.4).length});
    }
    requestAnimationFrame(tick);
  }));
  assert.ok(sample?.frames, 'Browser did not return frame timing samples');
  const after = await metrics();
  let interactions;
  if (baseline) { await fontsReady(page); await page.screenshot({path:join(output,'desktop-research-before.png')}); }
  else {
    const diagram = page.locator('[data-research-type]');
    const manipulationStart = performance.now();
    await diagram.selectOption('relationships');
    await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
    const switchGraphMs = performance.now() - manipulationStart;
    for (let i=0;i<16;i++) await diagram.selectOption(i%2?'relationships':'flow');
    const soak = await metrics();
    interactions={switchGraphMs, jsHeapAfter16SwitchesMiB:soak.JSHeapUsedSize/1048576};
  }
  const timing=await page.evaluate(()=>{
    const first=path=>performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname===path);
    const round=value=>Math.round(value*10)/10;
    const mark=name=>performance.getEntriesByName(name,'mark')[0]?.startTime??null;
    const resource=path=>{
      const entry=first(path);
      return entry?Object.fromEntries(['startTime','responseStart','responseEnd','decodedBodySize'].map(key=>[key,round(entry[key])])):null;
    };
    const resources=performance.getEntriesByType('resource');
    const nav=performance.getEntriesByType('navigation')[0];
    return {ttfbMs:round(nav.responseStart), relationRequest:resource('/api/relations'), projectEnrichment:resource('/api/projects'),
      firstPageParsedMs:mark('radar-research-first-page'), firstLayoutMs:mark('radar-research-graph-layout'),
      catalogCompleteMs:mark('radar-research-catalog'), firstDetailsMs:mark('radar-research-details'),
      decodedBytes:resources.reduce((sum,entry)=>sum+entry.decodedBodySize,0)};
  });
  await page.close();
  return {...sample, fps:sample.frames/sample.seconds, mainThreadPercent:100*(after.TaskDuration-before.TaskDuration)/sample.seconds, jsHeapMiB:after.JSHeapUsedSize/1048576, initialGraphMs,timing,...interactions};
}

async function verifyGraphs(page, profile) {
  await page.waitForFunction(()=>Boolean(performance.getEntriesByName('radar-research-details','mark').length));
  const type=page.locator('[data-research-type]');
  for(const view of ['flow','relationships','combination','application']) {
    await type.selectOption(view);
    await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
    const nodes=page.locator('[data-graph-node]');
    assert.ok(await nodes.count()>=3);
    assert.ok(await page.locator('.lab-wire-base').first().evaluate(path=>path.getTotalLength())>15);
    const portsAligned=await page.locator('.graph-edge').evaluateAll(edges=>edges.every(edge=>{
      const path=edge.querySelector('.lab-wire-base');
      return [['.graph-start',path.getPointAtLength(0)],['.graph-end',path.getPointAtLength(path.getTotalLength())]]
        .every(([selector,point])=>{
          const circle=edge.querySelector(selector);
          return Math.hypot(circle.cx.baseVal.value-point.x,circle.cy.baseVal.value-point.y)<1;
        });
    }));
    assert.ok(portsAligned,`${view} ports should match wire endpoints`);
    const overlap=await nodes.evaluateAll(all=>all.some((node,i)=>{
      const a=node.getBoundingClientRect();
      return all.slice(i+1).some(other=>{const b=other.getBoundingClientRect();return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;});
    }));
    assert.equal(overlap,false,`${view} node overlap`);
    const headingsFit=await nodes.evaluateAll(all=>all.every(node=>{
      const heading=node.querySelector('strong').getBoundingClientRect();
      return heading.bottom<=node.getBoundingClientRect().bottom-3;
    }));
    assert.ok(headingsFit,`${view} titles should stay inside their nodes`);
    if(view==='relationships') await page.waitForFunction(()=>[...document.querySelectorAll('[data-lab-wire-directed] .lab-wire-pulse')].some(path=>getComputedStyle(path).animationName!=='none'));
    else assert.equal(await page.locator('.lab-wire-base[marker-end]').count(),0,`${view} may not infer direction`);
    await page.locator('[data-graph-viewport]').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>{
      const layer=document.querySelector('.graph-wires');
      return layer&&Number(getComputedStyle(layer).opacity)>.93;
    });
    await fontsReady(page);
    const fits=await page.locator('[data-graph-viewport]').evaluate(view=>{
      const area=view.getBoundingClientRect();
      return [...view.querySelectorAll('[data-graph-node]')].every(node=>{
        const bounds=node.getBoundingClientRect();
        return bounds.left>=area.left-2&&bounds.right<=area.right+2;
      });
    });
    assert.equal(fits,true,`${profile} ${view} should fit horizontally`);
    await page.screenshot({path:join(output,`${profile}-graph-${view}.png`)});
  }
  await type.selectOption('relationships');
  await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
  assert.match(await page.locator('#research-type-help').innerText(),/공통 기술과 차이/);
  assert.equal(await page.locator('[data-graph-node][aria-pressed="true"],[data-graph-edge][aria-pressed="true"]').count(),0);
  await page.getByText('노드나 연결선을 선택하면 상세 분석을 볼 수 있습니다.').waitFor();
  const node=page.locator('[data-graph-node]').first();
  if (profile==='mobile') await node.tap();
  else await node.press('Enter');
  assert.equal(await node.getAttribute('aria-pressed'),'true');
  await page.locator('.research-inspector-body').getByText('선택한 노드',{exact:true}).waitFor();
  const edge=page.locator('[data-graph-edge]').first();
  await edge.press('Enter');
  await page.locator('.research-inspector-body').getByText('선택한 연결',{exact:true}).waitFor();
  await page.locator('.research-inspector summary').click();
  await page.getByRole('button',{name:'상세 보기',exact:true}).click();
  assert.equal(await page.locator('.research-inspector').evaluate(element=>element.open),true);
  assert.equal(await page.locator('.research-inspector summary').evaluate(element=>element===document.activeElement),true);
  await page.getByRole('button',{name:'선택 해제',exact:true}).click();
  assert.equal(await edge.getAttribute('aria-pressed'),'false');
  await page.getByText('연구 개요',{exact:true}).waitFor();
  const initialZoom=await page.locator('.graph-zoom').innerText();
  await page.locator('[data-graph-command=zoom-in]').click();
  assert.ok(parseInt(await page.locator('.graph-zoom').innerText(),10)>parseInt(initialZoom,10));
  const pan=page.getByRole('button',{name:'이동 모드',exact:true});
  assert.match(await pan.innerText(),/끔/);
  await pan.click();
  assert.equal(await pan.getAttribute('aria-pressed'),'true');
  assert.match(await pan.innerText(),/켬/);
  await page.getByText(/빈 공간을 드래그해 옮기세요/).waitFor();
  const viewport=page.locator('.lab-canvas[data-lab-drawn]');
  await viewport.evaluate((element,block)=>element.scrollIntoView({block}),profile==='desktop'?'center':'start');
  const {x,y}=await viewport.boundingBox();
  const world=viewport.locator('.graph-world');
  const before=await world.evaluate(el=>el.style.transform);
  if (profile==='desktop') {
    await page.mouse.move(x+9,y+85);
    await page.mouse.down();
    await page.mouse.move(x+34,y+118,{steps:8});
    await page.mouse.up();
    await page.waitForFunction(initial=>document.querySelector('.graph-world').style.transform!==initial,before,{timeout:5000});
    const beforeZoom=await world.evaluate(el=>el.style.transform);
    await page.keyboard.down('Control');
    try {
      await page.mouse.move(x+9,y+85);
      await page.mouse.wheel(0,-120);
      await page.waitForFunction(initial=>document.querySelector('.graph-world').style.transform!==initial,beforeZoom,{timeout:5000});
    } finally { await page.keyboard.up('Control'); }
    assert.equal(await page.locator('body').getAttribute('data-scene'),'research');
  } else {
    const touch=await page.context().newCDPSession(page);
    const start=await viewport.evaluate(element=>{
      const bounds=element.getBoundingClientRect();
      const x=bounds.left+9;
      for(let y=Math.max(24,bounds.top+8);y<Math.min(innerHeight-70,bounds.bottom-45);y+=12) {
        const hit=document.elementFromPoint(x,y);
        if (hit && element.contains(hit) && !hit.closest('[data-graph-node],[data-graph-edge]')) return {x,y};
      }
    });
    assert.ok(start,'Mobile has visible graph background for panning');
    try {
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+28,y:start.y+42}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.waitForFunction(initial=>document.querySelector('.graph-world').style.transform!==initial,before,{timeout:5000});
    } finally { await touch.detach(); }
  }
  await pan.click();
  assert.equal(await pan.getAttribute('aria-pressed'),'false');
  await page.getByRole('button',{name:'전체 보기',exact:true}).click();
  const overviewZoom=parseInt(await page.locator('.graph-zoom').innerText(),10);
  if (profile==='mobile') assert.ok(overviewZoom<parseInt(initialZoom,10),'Mobile overview fits the tall graph in a single view');
  const overviewFits=await world.evaluate(element=>{
    const graph=element.getBoundingClientRect(), canvas=element.parentElement.getBoundingClientRect();
    return graph.left>=canvas.left-2&&graph.top>=canvas.top-2&&graph.right<=canvas.right+2&&graph.bottom<=canvas.bottom+2;
  });
  assert.ok(overviewFits,'Overview fits the full graph inside the canvas');
  if (profile==='mobile') {
    assert.ok(await viewport.evaluate(element=>{
      const canvas=element.getBoundingClientRect(), scrollport=element.closest('.front-view').getBoundingClientRect();
      return canvas.top>=scrollport.top-2 && canvas.bottom<=Math.min(scrollport.bottom,innerHeight)+2;
    }),'The entire mobile overview is visible in the scrollport');
  }
  await page.getByRole('button',{name:'100% 중앙 정렬',exact:true}).click();
  assert.equal(await page.locator('.graph-zoom').innerText(),'100%');
  const search=page.locator('.research-filters input[name=query]');
  await search.fill('존재할수없는검수질의');
  await page.getByText('조건에 맞는 기술 관계가 없습니다.').waitFor();
  await search.fill('');
  await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
  await page.locator('[data-lab-mode=board]').click(); await page.locator('.lab-board').waitFor();
  await page.locator('[data-lab-mode=list]').click(); await page.locator('.lab-research-list').waitFor();
  await page.locator('[data-lab-mode=flow]').click(); await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
}

async function verifyLargeCatalog(context) {
  const page=await context.newPage();
  const fixture=await (await fetch(base+'/api/relations?view=research')).json();
  const copies=Array.from({length:220},(_,index)=>({...fixture.items[index%fixture.items.length],
    title:`합성 페이지 검수 ${String(index).padStart(3,'0')}`,
    ...(index===219?{directionKnown:false,sourceId:null,targetId:null}:{}),
  }));
  let first=true, last=0;
  await page.route(url=>url.pathname==='/api/relations',route=>{
    if(first){first=false;return route.fulfill({status:503,body:'Synthetic recovery test'});}
    const query=new URL(route.request().url()).searchParams;
    const count=Number(query.get('limit')??50), pageNumber=Number(query.get('relationPage')??1);
    last=Math.max(last,pageNumber);
    return route.fulfill({json:{...fixture,page:pageNumber,total:copies.length,hasNext:pageNumber*count<copies.length,items:copies.slice((pageNumber-1)*count,pageNumber*count)}});
  });
  await page.goto(base+'/#research');
  await page.locator('[data-research-retry]').click();
  await page.locator('.lab-status').filter({hasText:`전체 ${copies.length}건`}).waitFor();
  assert.ok(last>=5);
  await page.locator('.research-filters input').fill('합성 페이지 검수 219');
  await page.locator('.lab-status').filter({hasText:'일치 1건'}).waitFor();
  await page.locator('[data-research-type]').selectOption('relationships');
  await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
  assert.equal(await page.locator('.lab-wire-base[marker-end]').count(),0);
  await page.close();
  return {syntheticRelations:copies.length,pages:last,apiRetry:true,lastPageSearch:true,undirectedRelation:true};
}

async function verifyScroll(page) {
  const workspace=page.locator('#workspace');
  await workspace.evaluate(view=>{
    const spacer=document.createElement('div');spacer.style.height='1600px';spacer.setAttribute('aria-hidden','true');view.append(spacer);
  });
  const {x,y,width,height}=await workspace.boundingBox();
  await page.mouse.move(x+width*.53,y+height*.6);
  await page.mouse.wheel(0,680);
  await page.waitForFunction(()=>document.querySelector('#workspace').scrollTop>300);
  const saved=await workspace.evaluate(el=>el.scrollTop);
  await workspace.evaluate(el=>el.scrollTop=0);
  await page.mouse.wheel(0,-800);
  await page.waitForTimeout(280);
  assert.equal(await page.locator('body').getAttribute('data-scene'),'workspace');
  await workspace.evaluate(el=>el.scrollTop=el.scrollHeight);
  await page.mouse.wheel(0,800);
  await page.waitForTimeout(280);
  assert.equal(await page.locator('body').getAttribute('data-scene'),'workspace');
  await workspace.evaluate((el,value)=>el.scrollTop=value,saved);
  const nav=page.locator('.workspace-rail');
  await nav.locator('[data-section=research]').click();
  await show(page,'research',scenes[2][1]);
  await nav.locator('[data-section=workspace]').click();
  await show(page,'workspace',scenes[3][1]);
  assert.ok(Math.abs((await workspace.evaluate(el=>el.scrollTop))-saved)<4);
  const rail=page.locator('.front-app .workspace-rail');
  const hit=rail.locator('[data-section=research]');
  await hit.hover();
  await page.waitForTimeout(260);
  await page.mouse.wheel(0,-120);
  await page.waitForFunction(()=>document.body.dataset.sceneTransition==='network'&&document.body.dataset.sceneDirection==='reverse');
  await page.mouse.wheel(0,-120);
  await show(page,'research',scenes[2][1]);
  await page.waitForTimeout(260);
  await hit.hover();
  await page.mouse.wheel(0,120);
  await page.waitForFunction(()=>document.body.dataset.sceneTransition==='network'&&document.body.dataset.sceneDirection==='forward');
  await show(page,'workspace',scenes[3][1]);
  await rail.evaluate(el=>el.style.maxHeight='145px');
  try {
    await hit.hover();
    await page.mouse.wheel(0,140);
    await page.waitForFunction(()=>document.querySelector('.front-app .workspace-rail').scrollTop>0);
    assert.equal(await page.locator('body').getAttribute('data-scene'),'workspace');
  } finally { await rail.evaluate(el=>el.style.removeProperty('max-height')); }
}

async function spotlight(page, path) {
  await page.waitForFunction(target=>
    document.querySelector('.workspace-rail a[aria-current="page"]')?.getAttribute('href')===target &&
    !document.body.hasAttribute('data-scene-transition') &&
    !document.querySelector('#content[aria-busy=true]'),path);
  const sequence=path.startsWith('/#');
  if(sequence){
    const name=path.slice(2);
    await show(page,name,scenes.find(([scene])=>scene===name)[1]);
  }else{
    await page.locator('#content .page-head').waitFor();
  }
  const active=page.locator('.workspace-rail a[aria-current="page"]');
  assert.equal(await active.count(),1,`One active menu at ${path}`);
  assert.equal(await active.getAttribute('href'),path);
}

async function verifyInterruptedNavigation() {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  let releaseModule,releaseIdeas;
  const moduleGate=new Promise(resolve=>{releaseModule=resolve;});
  const ideasGate=new Promise(resolve=>{releaseIdeas=resolve;});
  try {
    await page.route('**/phase64-home.js',async route=>{await moduleGate;await route.continue();},{times:1});
    await page.goto(base+'/#workspace',{waitUntil:'commit'});
    await page.locator('.topbar').waitFor();
    assert.equal(await page.locator('#intro').isVisible(),false,'A deep link must begin with the common frame');
    releaseModule();
    await spotlight(page,'/#workspace');
    await page.route('**/api/ideas**',async route=>{await ideasGate;await route.continue();},{times:1});
    const samples=await page.evaluateHandle(()=>{
      const veil=document.querySelector('.scene-veil');
      const result={maxDrop:0,frames:0,done:false};
      let opacity=0,previous=performance.now();
      function frame(now){
        const next=Number(getComputedStyle(veil).opacity);
        if(now-previous<45) result.maxDrop=Math.max(result.maxDrop,opacity-next);
        previous=now;
        opacity=next;
        result.frames++;
        if(!result.done) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      return result;
    });
    const rail=page.locator('.workspace-rail');
    await rail.hover({position:{x:70,y:114}});
    await page.mouse.wheel(0,135);
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.scene-veil')).opacity)>.42);
    await page.evaluate(()=>document.querySelector('.workspace-rail a[href="/ideas"]').click());
    for(let i=0;i<5;i++) await page.mouse.wheel(0,135);
    await page.waitForTimeout(160);
    releaseIdeas();
    await spotlight(page,'/ideas');
    const measurement=await samples.evaluate(value=>{value.done=true;return value;});
    assert.ok(measurement.frames>10);
    assert.ok(measurement.maxDrop<.25,'Interrupting the fade must not uncover the old content in one frame');
    assert.equal(new URL(page.url()).pathname,'/ideas','Wheel inertia must not skip the clicked destination');
    return {stableDirectEntry:true,interruptedFade:true,wheelBurst:true};
  } finally {
    releaseModule();
    releaseIdeas();
    await page.close();
  }
}

async function verifySidebarJourney() {
  const context=await browser.newContext({viewport:{width:1440,height:900},recordVideo:{dir:output,size:{width:1280,height:800}}});
  await context.addInitScript(()=>{
    window.__reviewTransitions=[];
    new MutationObserver(()=>{
      const style=document.body?.dataset.sceneTransition;
      if(style) window.__reviewTransitions.push({path:location.pathname+location.hash,style,direction:document.body.dataset.sceneDirection});
    }).observe(document,{subtree:true,attributes:true,attributeFilter:["data-scene-transition"]});
  });
  const page=await context.newPage();
  const journey=[];
  try{
    await page.goto(base+railRoutes[0]);
    await spotlight(page,railRoutes[0]);
    const links=await page.locator('.workspace-rail a:not(.rail-brand):visible').evaluateAll(items=>items.map(link=>link.getAttribute('href')));
    assert.deepEqual(links,railRoutes,'Sidebar wheel order follows only visible menu entries');
    const destinations=[...railRoutes.slice(1),...railRoutes.slice(0,-1).reverse()];
    const rail=page.locator('.workspace-rail');
    let previous=railRoutes[0];
    const shell=await page.evaluateHandle(()=>[document.querySelector('.workspace-rail'),document.querySelector('.topbar .workspace-search')]);
    const frame=async()=>page.evaluate(([rail,search])=>{
      const rect=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
      return [rect(rail),rect(search),rect(document.querySelector('.front-view:not([hidden]),#content:not([hidden])'))];
    },shell);
    const bounds=await frame();
    for(const [index,path] of destinations.entries()){
      const direction=index<railRoutes.length-1?1:-1;
      const mode='network';
      if(previous==='/reports'&&path==='/ideas'){
        const content=page.locator('#content');
        await content.evaluate(el=>{
          const filler=document.createElement('div');
          filler.style.height='1600px';
          el.append(filler);
        });
        await content.hover({position:{x:400,y:180}});
        for(const delta of [-240,240]){
          await content.evaluate((el,direction)=>{el.scrollTop=direction<0?0:el.scrollHeight;},delta);
          await page.mouse.wheel(0,delta);
          await page.waitForTimeout(280);
          assert.equal(new URL(page.url()).pathname,'/reports','Central content edges must stay on Reports');
        }
      }
      await rail.hover({position:{x:70,y:114}});
      await page.waitForTimeout(260);
      await page.mouse.wheel(0,direction*130);
      await page.waitForURL(base+path);
      await page.waitForFunction(path=>window.__reviewTransitions.some(event=>event.path===path&&event.style==="network"),path);
      await page.waitForFunction(path=>document.querySelector('.workspace-rail [aria-current="page"]')?.getAttribute("href")===path,path);
      assert.deepEqual(await frame(),bounds,"Sidebar, toolbar and content bounds persist across each route");
      assert.ok(await page.evaluate(([rail,search])=>rail.isConnected&&search.isConnected,shell));
      assert.equal(await page.locator('.front-view:focus-visible,#content:focus-visible').count(),0);
      await spotlight(page,path);
      await page.waitForFunction(()=>
        !document.body.hasAttribute('data-scene-transition') && !document.querySelector('#content[aria-busy=true]'));
      assert.equal(await page.locator('.scene-jump,.scene-rail-jump').count(),0);
      journey.push({from:previous,to:path,direction,animation:mode});
      previous=path;
    }

    await rail.locator('a[href="/reports"]').click();
    await spotlight(page,'/reports');
    await page.waitForFunction(()=>window.__reviewTransitions.some(event=>
      event.style==='network'&&event.path==='/reports'));
    const report=page.locator('#content a[href^="/reports/"]').first();
    const path=await report.getAttribute('href');
    await report.click();
    await page.waitForURL(base+path);
    await page.waitForFunction(path=>window.__reviewTransitions.some(event=>event.style==='network'&&event.path===path&&event.direction==='forward'),path);
    await page.locator('#content .report-sheet').waitFor();
    await page.waitForFunction(()=>!document.body.hasAttribute('data-scene-transition'));
    assert.equal(await rail.locator('a[aria-current="page"]').getAttribute('href'),'/reports');
    await page.evaluate(()=>{window.__reviewTransitions=[];});
    await page.goBack();
    await page.waitForFunction(()=>document.querySelector('.workspace-rail [aria-current=page]')?.getAttribute('href')==='/reports');
    await spotlight(page,'/reports');
    await page.waitForFunction(()=>window.__reviewTransitions.some(event=>event.style==='network'&&event.path==='/reports'&&event.direction==='reverse'));
    await page.evaluate(()=>{
      const rail=document.querySelector('.workspace-rail');
      for (const path of ['/#workspace','/ideas','/search']) rail.querySelector('a[href="'+path+'"]').click();
    });
    await page.waitForFunction(()=>document.querySelector('.workspace-rail [aria-current=page]')?.getAttribute('href')==='/search' &&
      !document.body.hasAttribute('data-scene-transition') && !document.querySelector('#content[aria-busy=true]'));
    await spotlight(page,'/search');
    assert.deepEqual(await frame(),bounds);
    return {journey,menuClick:true,details:true,centralScroll:true,rapidNavigation:true};
  }finally{
    const video=page.video();
    await context.close();
    await video.saveAs(join(output,'sidebar-wheel-roundtrip.webm'));
    await video.delete();
  }
}

async function verifyProgressive(context) {
  const page=await context.newPage();
  let release;
  let releaseDetails;
  let releaseRepeatedDetails;
  let detailsSettled=false;
  let repeatedRequests=0;
  let notify;
  const requestStarted=new Promise(resolve=>{notify=resolve;});
  const waitForEnrichment=new Promise(resolve=>{release=resolve;});
  const waitForDetails=new Promise(resolve=>{releaseDetails=resolve;});
  const waitForRepeatedDetails=new Promise(resolve=>{releaseRepeatedDetails=resolve;});
  await page.route(url=>url.pathname==='/api/projects' && url.searchParams.has('id'),async route=>{
    notify();
    await waitForEnrichment;
    await route.continue();
  });
  await page.route(url=>url.pathname.startsWith('/api/projects/') || url.pathname==='/api/ideas',async route=>{
    if (detailsSettled) {
      repeatedRequests++;
      await waitForRepeatedDetails;
    } else await waitForDetails;
    await route.continue();
  });
  try {
    await page.goto(base+'/#research');
    await show(page,'research',scenes[2][1]);
    await page.locator('[data-graph-node]').first().waitFor();
    await Promise.race([requestStarted, new Promise((_,reject)=>setTimeout(()=>reject(Error('Expected a held project-enrichment request')),3000).unref())]);
    const svg=await page.locator('.graph-wires').elementHandle();
    try {
      release();
      await page.waitForFunction(()=>Boolean(performance.getEntriesByName('radar-research-catalog').length));
      assert.ok(await svg.evaluate(element=>element.isConnected),'Unchanged graph layout should survive catalog enrichment');
      releaseDetails();
      await page.waitForFunction(()=>Boolean(performance.getEntriesByName('radar-research-details').length));
      const report=page.locator(`.research-inspector-body a[href^="${base}/reports/"]`).first();
      await report.waitFor();
      detailsSettled=true;
      const search=page.locator('.research-filters input[name=query]');
      await search.fill('phase0649-no-match');
      await page.locator('.lab-canvas').waitFor({state:'detached'});
      await search.clear();
      await report.waitFor({timeout:2500});
      assert.equal(repeatedRequests,0,'Clearing a temporary filter should reuse the latest completed research details');
    } finally { await svg.dispose(); }
    return {visibleBeforeEnrichment:true, retainedThroughEnrichment:true, detailReportsLoaded:true,detailsReused:true};
  } finally { release(); releaseDetails(); releaseRepeatedDetails(); await page.close(); }
}

async function verifyOffscreenMotion(context) {
  const page=await context.newPage();
  try {
    await page.goto(base+'/#research');
    await show(page,'research',scenes[2][1]);
    await page.waitForFunction(()=>Boolean(performance.getEntriesByName('radar-research-details','mark').length));
    await page.locator('[data-research-type]').selectOption('relationships');
    const graph=page.locator('[data-graph-viewport]');
    const pulse=graph.locator('[data-lab-wire-directed][data-lab-active] .lab-wire-pulse').first();
    await graph.scrollIntoViewIfNeeded();
    await page.locator('[data-lab-drawn]:not([data-graph-paused])').waitFor();
    assert.equal(await pulse.evaluate(el=>getComputedStyle(el).animationName),'graph-signal');
    const scene=page.locator('.workspace-rail');
    await scene.locator('[data-section=workspace]').click();
    await page.locator('[data-graph-viewport][data-graph-paused]').waitFor({state:'attached'});
    assert.equal(await pulse.evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
    await scene.locator('[data-section=research]').click();
    await show(page,'research',scenes[2][1]);
    await graph.scrollIntoViewIfNeeded();
    await page.locator('[data-lab-drawn]:not([data-graph-paused])').waitFor();
    assert.equal(await pulse.evaluate(el=>getComputedStyle(el).animationPlayState),'running');
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await pulse.evaluate(el=>getComputedStyle(el).animationName),'none');
    return true;
  } finally { await page.close(); }
}

async function repeatInteractions(context,duration) {
  const page=await context.newPage();
  await page.goto(base+'/#research');
  await show(page,'research',scenes[2][1]);
  const session=await context.newCDPSession(page);
  await session.send('Performance.enable');
  const heap=async()=>{
    await session.send('HeapProfiler.collectGarbage');
    const {metrics}=await session.send('Performance.getMetrics');
    return metrics.find(metric=>metric.name==='JSHeapUsedSize').value/1048576;
  };
  const samples=[await heap()];
  const start=performance.now();
  let cycles=0,reentries=0,drags=0;
  try {
    while (performance.now()-start<duration) {
      if (cycles && cycles%4===0) {
        await page.locator('.workspace-rail [data-section=workspace]').click();
        await show(page,'workspace',scenes[3][1]);
        await page.locator('.workspace-rail [data-section=research]').click();
        await show(page,'research',scenes[2][1]);
        reentries++;
      }
      await page.locator('[data-research-type]').selectOption(['flow','relationships','combination','application'][cycles%4]);
      const viewport=page.locator('.lab-canvas[data-lab-drawn]');
      await viewport.waitFor();
      const controls=page.locator('.graph-tools');
      await controls.locator('[data-graph-command=zoom-in]').click();
      await controls.locator('[data-graph-command=zoom-out]').click();
      const pan=controls.locator('[data-graph-command=pan]');
      if(await pan.getAttribute('aria-pressed')==='false')await pan.click();
      await viewport.scrollIntoViewIfNeeded();
      const {x,y}=await viewport.boundingBox();
      const world=viewport.locator('.graph-world');
      const before=await world.evaluate(el=>el.style.transform);
      await page.mouse.move(x+9,y+16); await page.mouse.down();
      await page.mouse.move(x+41,y+44,{steps:4}); await page.mouse.up();
      await page.waitForFunction(initial=>document.querySelector('.graph-world').style.transform!==initial,before,{timeout:5000});
      drags++;
      await controls.locator('[data-graph-command=fit]').click();
      cycles++;
      if(cycles%8===0)samples.push(await heap());
    }
    samples.push(await heap());
    assert.ok(cycles>=4&&drags>=4);
    return {seconds:(performance.now()-start)/1000,cycles,reentries,drags,postGcMiB:samples};
  } finally { await page.close(); }
}

async function verifyTabletBrand(context) {
  const page=await context.newPage();
  try {
    await page.setViewportSize({width:768,height:900});
    for (const target of ['/#discovery','/#research','/#workspace','/reports']) {
      await page.goto(base+target);
      const brand=page.locator('.workspace-rail .rail-brand');
      await brand.waitFor();
      const ok=await brand.evaluate(el=>el.scrollWidth<=el.clientWidth+1);
      assert.ok(ok,`Tablet brand clipped on ${target}`);
      const toolbar=await page.locator('.topbar').boundingBox();
      assert.equal(toolbar.height,76,`Tablet toolbar stays on one row on ${target}`);
      assert.ok(toolbar.x>=0 && toolbar.x+toolbar.width<=768,`Tablet toolbar fits on ${target}`);
    }
    return true;
  } finally {await page.close();}
}

async function verifyDeferredIntro() {
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    await page.goto(base+'/#research');
    await show(page,'research',scenes[2][1]);
    assert.equal(await page.locator('.scene-jump,.scene-rail-jump').count(),0,'Only the original sidebar may provide workspace navigation');
    assert.equal(await page.locator('#intro canvas').count(),0,'Direct research must not initialize the hidden coast');
    await page.locator('.workspace-rail .rail-brand').click();
    await show(page,'intro',scenes[0][1]);
    await page.locator('[data-intro-start]').click();
    const piece=page.locator('[data-intro-piece]').first();
    await piece.focus();
    await piece.press('Enter');
    await page.locator('[data-intro-fit]').click();
    await piece.waitFor({state:'hidden'});
    await page.locator('.phase64-actions a').click();
    await show(page,'discovery',scenes[1][1]);
    await page.locator('.workspace-rail .rail-brand').click();
    await show(page,'intro',scenes[0][1]);
    assert.equal(await page.locator('#intro canvas').count(),1);
    assert.equal(await piece.isVisible(),false,'Returning to the coast should preserve assembly progress');
    await page.locator('.phase64-overview-link').click();
    await page.locator('[data-metric="projects"] strong').waitFor();
    assert.ok(Number(await page.locator('[data-metric="projects"] strong').textContent())>0);
    await page.locator('[data-action="overview-days"][data-value="30"]').click();
    await page.locator('[data-action="overview-days"][data-value="30"][aria-pressed="true"]').waitFor();
    await page.goBack();
    await page.locator('[data-action="overview-days"][data-value="7"][aria-pressed="true"]').waitFor();
    await page.locator('.overview-head a').click();
    await show(page,'discovery',scenes[1][1]);
    await page.locator('[data-lab-layout="cards"]').click();
    await page.locator('.lab-project-card a').first().waitFor();
    await page.screenshot({path:join(output,'project-summary-cards.png')});
    await page.locator('[data-lab-layout="table"]').click();
    await page.locator('.lab-table').waitFor();
    await page.locator('.workspace-rail [data-workspace-page="overview"]').click();
    await page.locator('.overview-metrics').waitFor();
    await fontsReady(page);
    await page.screenshot({path:join(output,'public-overview.png')});
    return true;
  } finally {await context.close();}
}

function comparisonReport(data) {
  const previous=data.baseline;
  const current=data.performance;
  const columns=[['첫 그래프 표시', 'initialGraphMs','ms'],['프레임 간격 p95','p95Ms','ms'],['메인 스레드 사용률','mainThreadPercent','%'],['JS 힙','jsHeapMiB','MiB']];
  const format=(row,key)=>row?.[key]?.toFixed(2)??'—';
  const values=columns.map(([label,key,unit])=>`| ${label} (${unit}) | ${format(previous,key)} | ${format(current,key)} |`).join('\n');
  const diagnostics=[['첫 관계 응답 완료',current.timing.relationRequest?.responseEnd],['첫 관계 데이터 파싱',current.timing.firstPageParsedMs],['첫 그래프 배치',current.timing.firstLayoutMs],['프로젝트 보강 응답 완료',current.timing.projectEnrichment?.responseEnd],['상세 정보 완료',current.timing.firstDetailsMs]]
    .map(([label,value])=>`- ${label} ${value==null?'기록 없음':`${value.toFixed(1)} ms`}`).join('\n');
  const soak=data.soak;
  const soakText=soak?`${soak.seconds.toFixed(1)}초 동안 ${soak.cycles}회 조작, ${soak.reentries}회 재진입, ${soak.drags}회 드래그. 강제 GC 후 JS 힙 ${soak.postGcMiB.map(value=>value.toFixed(2)).join(' / ')} MiB.`:'장시간 반복 측정은 이 실행에서 제외했다.';
  return `# Phase 06.4.9 다이어그램 성능 비교

커밋 ${data.commit} · 검수 주소 ${data.target}. Chrome 또는 CI Chromium의 1440 × 900 뷰포트에서 같은 연결 연구 장면을 약 2초 측정했다.
${new URL(data.target).hostname==='127.0.0.1'?'CI는 새 버전을 로컬 SQLite 서버, 이전 버전을 공개 Preview에서 측정한다. 첫 그래프 시간에는 다른 네트워크 조건이 포함된다.':'두 버전은 같은 컴퓨터의 Chrome에서 공개 Preview로 측정했다. 첫 그래프 시간에는 네트워크 지연이 포함된다.'}
${previous?.error?`이전 버전 측정 오류 ${previous.error}`:''}

| 지표 | 06.4.8 | 06.4.9 |
|---|---:|---:|
${values}

## 06.4.9 시작 시점

${diagnostics}

## 반복 검증

${soakText}

공개 화면의 기존 합성 관계를 사용했다. 별도 220관계 테스트는 브라우저에서만 응답을 확장했다. 관찰한 기간의 GC 후 힙을 기록했으며, 물리적 트랙패드나 모바일 기기는 측정 대상에 포함되지 않았다.
`;
}

try {
  await assertPublic();
  const usabilityPage=await browser.newPage({viewport:{width:1440,height:900}});
  try {
    results.usability=await verifyUsability(usabilityPage,base,output);
    await verifyArchive(usabilityPage,base);
    results.archiveSearch=true;
  }
  finally { await usabilityPage.close(); }
  results.deferredIntro=await verifyDeferredIntro();
  results.sidebar=await verifySidebarJourney();
  results.interruptedNavigation=await verifyInterruptedNavigation();
  for (const [profile, options] of [['desktop',{viewport:{width:1440,height:900}}],['mobile',devices['Pixel 7']]]) {
    const context = await browser.newContext({...options, recordVideo:{dir:output,size:profile==='desktop'?{width:1280,height:800}:{width:390,height:844}}});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(base);
      let koreanFonts;
      for (const [name, ready] of scenes) {
        if (name!=='intro') await page.locator(name==='discovery'?'.phase64-actions a':`.workspace-rail [data-section="${name}"]`).click();
        await show(page, name, ready);
        await fontsReady(page);
        if (name==='research') koreanFonts=await verifyKorean(context,page);
        await page.screenshot({path:join(output,`${profile}-${name}.png`)});
        if (name==='research') await verifyGraphs(page,profile);
      }
      if(profile==='desktop') await verifyScroll(page);
      await page.goBack();
      await show(page, 'research', scenes[2][1]);
      if(profile==='mobile'){
        const rail=page.locator('.workspace-rail');
        await rail.getByRole('link',{name:'보고서',exact:true}).tap();
        await spotlight(page,'/reports');
        await rail.getByRole('link',{name:'아이디어',exact:true}).tap();
        await spotlight(page,'/ideas');
        await rail.getByRole('link',{name:'검색',exact:true}).tap();
        await spotlight(page,'/search');
        await rail.getByRole('link',{name:'연구 보관함',exact:true}).tap();
        await spotlight(page,'/#workspace');
      }
      assert.deepEqual(errors,[]);
      results.profiles[profile] = {screens:4, connectedDiagram:true, backNavigation:true,koreanFonts};
    } finally {
      const video = page.video();
      await context.close();
      await video.saveAs(join(output,`${profile}-transitions.webm`));
      await video.delete();
    }
  }
  const performanceContext = await browser.newContext({viewport:{width:1440,height:900}});
  try {
    results.performance = await measure(performanceContext);
    results.tabletBrand=await verifyTabletBrand(performanceContext);
    results.catalog=await verifyLargeCatalog(performanceContext);
    results.progressive=await verifyProgressive(performanceContext);
    results.offscreenMotion=await verifyOffscreenMotion(performanceContext);
    const duration=Number(process.env.RADAR_REVIEW_SOAK_MS??0);
    if(duration>0)results.soak=await repeatInteractions(performanceContext,duration);
  }
  finally { await performanceContext.close(); }
  const baselineUrl=process.env.RADAR_REVIEW_BASELINE;
  if (baselineUrl) {
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    try {
      const response=await fetch(baselineUrl,{signal:AbortSignal.timeout(6000)});
      assert.equal(response.headers.get('x-radar-review-commit'),
        process.env.RADAR_REVIEW_BASELINE_COMMIT ?? '9011883eff6ec0b168485a91c7d4c600428ee443');
      results.baseline={target:baselineUrl, ...await measure(context,new URL(baselineUrl).origin,true)};
    } catch (error) { results.baseline={target:baselineUrl,error:error.message}; }
    finally { await context.close(); }
  }
  await writeFile(join(output,'performance-comparison.md'),comparisonReport(results));
  results.passed = true;
} finally {
  await browser.close();
  await writeFile(join(output,'results.json'),JSON.stringify(results,null,2));
}
