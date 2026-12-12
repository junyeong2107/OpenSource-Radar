import assert from 'node:assert/strict';
import {createWriteStream} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {finished} from 'node:stream/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const base = new URL(process.env.RADAR_SOAK_URL ?? 'http://127.0.0.1:8814');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use a loopback fixture');
const out = process.env.RADAR_SOAK_DIR ?? 'dist/review-soak';
const minutes = Number(process.env.RADAR_SOAK_MINUTES ?? 30);
const inputMode = process.env.RADAR_SOAK_INPUT ?? 'native';
assert.ok(Number.isFinite(minutes) && minutes > 0);
assert.ok(['native','scripted'].includes(inputMode));
await mkdir(out, {recursive:true});
const browser = await chromium.launch({channel:'chrome'});
const context = await browser.newContext({viewport:{width:1440,height:900}});
const page = await context.newPage();
const session = await context.newCDPSession(page);
const samples = [];
const types = ['flow','relationships','combination','application'];
const pending = new Set();
const failures = [];
const result = {browser:browser.version(), target:base.origin, minutes, inputMode, samples, failures, cycles:0, reentries:0, drags:0, snapshots:[]};
page.on('request', request=>{ if (request.url().startsWith(base.origin+'/api/')) pending.add(request); });
for (const event of ['requestfinished','requestfailed']) page.on(event,request=>pending.delete(request));
page.on('pageerror',error=>failures.push(error.message));
const graph = page.locator('.lab-canvas[data-lab-drawn]');
const type = page.locator('[data-research-type]');
const controls = page.locator('.graph-tools');
const readiness = name => page.waitForFunction(scene=>document.body.dataset.scene===scene && !document.body.hasAttribute('data-scene-transition'), name);
const changeScene = async name => {
  await page.locator(`.workspace-rail [data-section=${name}]`).click();
  await readiness(name);
};
const metrics = async () => Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
const write = () => writeFile(join(out,'samples.json'),JSON.stringify(result,null,2));
async function settle() {
  let idleSince;
  const deadline=performance.now()+8000;
  while (performance.now()<deadline) {
    if (pending.size) idleSince=undefined;
    else idleSince??=performance.now();
    if (idleSince!==undefined && performance.now()-idleSince>=500) return;
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw Error('Fixture did not become idle');
}
async function snapshot(name) {
  const file=join(out,`heap-${name}.heapsnapshot`);
  const stream=createWriteStream(file);
  const add=({chunk})=>stream.write(chunk);
  session.on('HeapProfiler.addHeapSnapshotChunk',add);
  try { await session.send('HeapProfiler.takeHeapSnapshot'); }
  finally { session.off('HeapProfiler.addHeapSnapshotChunk',add); stream.end(); await finished(stream); }
  result.snapshots.push(file);
}
async function setQuery(query, value) {
  if(inputMode==='native') {
    if(value) await query.fill(value);
    else await query.clear();
    return;
  }
  await query.evaluate((input,text)=>{
    input.value=text;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
}
async function exercise() {
  const cycle=result.cycles;
  if (cycle%4===0) {
    await changeScene('workspace');
    await changeScene('research');
    result.reentries++;
  }
  await type.selectOption(types[cycle%4]);
  await graph.waitFor();
  await controls.locator('[data-graph-command=zoom-in]').click();
  await controls.locator('[data-graph-command=zoom-out]').click();
  const pan=controls.locator('[data-graph-command=pan]');
  if (await pan.getAttribute('aria-pressed')==='false') await pan.click();
  await graph.scrollIntoViewIfNeeded();
  const point=await graph.evaluate(el=>{
    const {left,top,width,height}=el.getBoundingClientRect();
    for (const x of [8,16,25]) for (const y of [12,20,28]) {
      const hit=document.elementFromPoint(left+x,top+y);
      if (x<width && y<height && el.contains(hit) && !hit.closest('[data-graph-node],[data-graph-edge]')) return {x:left+x,y:top+y};
    }
    return null;
  });
  assert.ok(point,'Graph has a visible background for dragging');
  const world=graph.locator('.graph-world');
  const previous=await world.evaluate(el=>el.style.transform);
  await page.mouse.move(point.x,point.y);
  await page.mouse.down();
  try { await page.mouse.move(point.x+28,point.y+24,{steps:4}); }
  finally { await page.mouse.up(); }
  await page.waitForFunction(before=>document.querySelector('.graph-world')?.style.transform!==before,previous,{timeout:5000});
  result.drags++;
  await controls.locator('[data-graph-command=fit]').click();
  if (cycle%12===11) {
    const query=page.locator('.research-filters input[name=query]');
    await setQuery(query,'phase0646-no-match');
    await graph.waitFor({state:'detached'});
    await setQuery(query,'');
    await graph.waitFor();
    await page.locator('[data-lab-mode=list]').click();
    await page.locator('.lab-research-list').waitFor();
    await page.locator('[data-lab-mode=flow]').click();
    await graph.waitFor();
  }
  result.cycles++;
}
try {
  const response=await page.goto(base.href+'#research');
  result.commit=response.headers()['x-radar-review-commit'];
  if (process.env.RADAR_SOAK_COMMIT) assert.equal(result.commit,process.env.RADAR_SOAK_COMMIT);
  await readiness('research');
  await graph.waitFor();
  await session.send('Performance.enable');
  await session.send('HeapProfiler.enable');
  await page.evaluate(()=>{
    const gaps=[];
    let previous;
    window.radarSoakFrames=gaps;
    const frame=time=>{
      if (previous!==undefined) gaps.push(time-previous);
      previous=time;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  const started=performance.now();
  let previousTime=started;
  let previousMetrics=await metrics();
  async function record(label,saveHeap=false) {
    await type.selectOption('flow');
    await graph.waitFor();
    await settle();
    const now=performance.now();
    const before=await metrics();
    const frames=await page.evaluate(()=>window.radarSoakFrames.splice(0));
    frames.sort((a,b)=>a-b);
    await session.send('HeapProfiler.collectGarbage');
    const dom=await session.send('Memory.getDOMCounters');
    const connectedElements=await page.evaluate(()=>document.querySelectorAll('*').length);
    const after=await metrics();
    const sample={label, elapsedSeconds:(now-started)/1000, cycles:result.cycles, drags:result.drags, reentries:result.reentries,
      heapMiB:after.JSHeapUsedSize/1048576, documents:dom.documents, nodes:dom.nodes, connectedElements, listeners:dom.jsEventListeners,
      taskPercent:100000*(before.TaskDuration-previousMetrics.TaskDuration)/(now-previousTime),
      p95Ms:frames[Math.floor(frames.length*.95)]??null, frameCount:frames.length};
    samples.push(sample);
    if (saveHeap) await snapshot(label);
    await page.evaluate(()=>window.radarSoakFrames.splice(0));
    previousTime=performance.now();
    previousMetrics=await metrics();
    await write();
    console.log(JSON.stringify(sample));
  }
  await record('initial',true);
  const targetSeconds=minutes*60;
  const checkpoints=[...new Set([Math.min(20,targetSeconds), ...Array.from({length:Math.floor(targetSeconds/60)},(_,i)=>(i+1)*60), targetSeconds])].sort((a,b)=>a-b);
  for (const seconds of checkpoints) {
    while (performance.now()-started<seconds*1000) await exercise();
    await record(`seconds-${seconds}`,seconds===20 || seconds===600 || seconds===targetSeconds);
  }
  assert.equal(failures.length,0);
  result.passed=true;
} catch (error) {
  result.error=error.stack;
  throw error;
} finally {
  await write();
  await browser.close();
}
