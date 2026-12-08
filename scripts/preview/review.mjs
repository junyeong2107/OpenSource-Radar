import {chromium, devices} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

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

async function assertPublic() {
  const result = await fetch(base);
  assert.equal(result.status, 200);
  results.commit = result.headers.get('x-radar-review-commit');
  assert.match(results.commit ?? '', /^[0-9a-f]{40}$/);
  if (expected) assert.equal(results.commit, expected);
  for (const path of ['/dashboard', '/operations', '/watchlist', '/api/backup', '/mcp']) {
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

async function measure(context, target = base, baseline = false) {
  const page = await context.newPage();
  const start = performance.now();
  await page.goto(target + '/#research',{timeout:12000});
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
  if (baseline) await page.screenshot({path:join(output,'desktop-research-before-0643.png')});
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
  await page.close();
  return {...sample, fps:sample.frames/sample.seconds, mainThreadPercent:100*(after.TaskDuration-before.TaskDuration)/sample.seconds, jsHeapMiB:after.JSHeapUsedSize/1048576, initialGraphMs, ...interactions};
}

async function verifyGraphs(page, profile) {
  const type=page.locator('[data-research-type]');
  for(const view of ['flow','relationships','combination','application']) {
    await type.selectOption(view);
    await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
    const nodes=page.locator('[data-graph-node]');
    assert.ok(await nodes.count()>=3);
    assert.ok(await page.locator('.lab-wire-base').first().evaluate(path=>path.getTotalLength())>15);
    const overlap=await nodes.evaluateAll(all=>all.some((node,i)=>{
      const a=node.getBoundingClientRect();
      return all.slice(i+1).some(other=>{const b=other.getBoundingClientRect();return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;});
    }));
    assert.equal(overlap,false,`${view} node overlap`);
    if(view==='relationships') await page.waitForFunction(()=>[...document.querySelectorAll('[data-lab-wire-directed] .lab-wire-pulse')].some(path=>getComputedStyle(path).animationName!=='none'));
    else assert.equal(await page.locator('.lab-wire-base[marker-end]').count(),0,`${view} may not infer direction`);
    await page.locator('[data-graph-viewport]').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>{
      const layer=document.querySelector('.graph-wires');
      return layer&&Number(getComputedStyle(layer).opacity)>.93;
    });
    await page.screenshot({path:join(output,`${profile}-graph-${view}.png`)});
  }
  await type.selectOption('relationships');
  await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
  const node=page.locator('[data-graph-node]').first();
  await node.press('Enter');
  await page.locator('.research-inspector-body').getByText('선택한 노드',{exact:true}).waitFor();
  const edge=page.locator('[data-graph-edge]').first();
  await edge.press('Enter');
  await page.locator('.research-inspector-body').getByText('선택한 연결',{exact:true}).waitFor();
  await page.locator('[data-graph-command=zoom-in]').click();
  await page.locator('[data-graph-command=pan]').click();
  if (profile==='desktop') {
    const viewport=page.locator('.lab-canvas[data-lab-drawn]');
    await viewport.scrollIntoViewIfNeeded();
    const {x,y}=await viewport.boundingBox();
    const world=viewport.locator('.graph-world');
    const before=await world.evaluate(el=>el.style.transform);
    await page.mouse.move(x+9,y+16);
    await page.mouse.down();
    await page.mouse.move(x+43,y+48,{steps:8});
    await page.mouse.up();
    await page.waitForFunction(initial=>document.querySelector('.graph-world').style.transform!==initial,before,{timeout:5000});
    const beforeZoom=await world.evaluate(el=>el.style.transform);
    await page.keyboard.down('Control');
    try {
      await page.mouse.wheel(0,-120);
      await page.waitForFunction(initial=>document.querySelector('.graph-world').style.transform!==initial,beforeZoom,{timeout:5000});
    } finally { await page.keyboard.up('Control'); }
    assert.equal(await page.locator('body').getAttribute('data-scene'),'research');
  }
  for(const command of ['fit','reset']) await page.locator(`[data-graph-command="${command}"]`).click();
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
  const copies=Array.from({length:72},(_,index)=>({...fixture.items[index%fixture.items.length],
    title:`합성 페이지 검수 ${String(index).padStart(3,'0')}`,
    ...(index===71?{directionKnown:false,sourceId:null,targetId:null}:{}),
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
  await page.locator('.lab-status').filter({hasText:'전체 72건'}).waitFor();
  assert.ok(last>=2);
  await page.locator('.research-filters input').fill('합성 페이지 검수 071');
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
  const nav=page.locator('.scene-jump');
  await nav.locator('[data-scene-select=research]').click();
  await show(page,'research',scenes[2][1]);
  await nav.locator('[data-scene-select=workspace]').click();
  await show(page,'workspace',scenes[3][1]);
  assert.ok(Math.abs((await workspace.evaluate(el=>el.scrollTop))-saved)<4);
}

try {
  await assertPublic();
  for (const [profile, options] of [['desktop',{viewport:{width:1440,height:900}}],['mobile',devices['Pixel 7']]]) {
    const context = await browser.newContext({...options, recordVideo:{dir:output,size:profile==='desktop'?{width:1280,height:800}:{width:390,height:844}}});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(base);
      for (const [name, ready] of scenes) {
        if (name!=='intro') await page.locator(name==='discovery'?'.phase64-actions a':`.workspace-rail [data-section="${name}"]`).click();
        await show(page, name, ready);
        await page.screenshot({path:join(output,`${profile}-${name}.png`)});
        if (name==='research') await verifyGraphs(page,profile);
      }
      if(profile==='desktop') await verifyScroll(page);
      await page.goBack();
      await show(page, 'research', scenes[2][1]);
      assert.deepEqual(errors,[]);
      results.profiles[profile] = {screens:4, connectedDiagram:true, backNavigation:true};
    } finally {
      const video = page.video();
      await context.close();
      await video.saveAs(join(output,`${profile}-transitions.webm`));
      await video.delete();
    }
  }
  const performanceContext = await browser.newContext({viewport:{width:1440,height:900}});
  try { results.performance = await measure(performanceContext); results.catalog=await verifyLargeCatalog(performanceContext); }
  finally { await performanceContext.close(); }
  const baselineUrl=process.env.RADAR_REVIEW_BASELINE;
  if (baselineUrl) {
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    try {
      const response=await fetch(baselineUrl,{signal:AbortSignal.timeout(6000)});
      assert.equal(response.headers.get('x-radar-review-commit'),'3f59376e25d2f75af41af90fb895281bc9fdd856');
      results.baseline0643={target:baselineUrl, ...await measure(context,new URL(baselineUrl).origin,true)};
    } catch (error) { results.baseline0643={target:baselineUrl,error:error.message}; }
    finally { await context.close(); }
  }
  results.passed = true;
} finally {
  await browser.close();
  await writeFile(join(output,'results.json'),JSON.stringify(results,null,2));
}
