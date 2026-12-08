import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const urls={before:process.env.RADAR_COMPARE_BEFORE,after:process.env.RADAR_COMPARE_AFTER};
const commits={before:process.env.RADAR_COMPARE_BEFORE_SHA,after:process.env.RADAR_COMPARE_AFTER_SHA};
const repeats=Number(process.env.RADAR_COMPARE_REPEATS??5);
assert.ok(Number.isInteger(repeats) && repeats>1);
const output=process.env.RADAR_COMPARE_DIR??'dist/review-compare';
const browser=await chromium.launch({channel:'chrome'});
const samples={before:[],after:[]};
const viewport={width:1440,height:900};
async function sample(key) {
  const context=await browser.newContext({viewport});
  try {
    const page=await context.newPage();
    const navigation=performance.now();
    const response=await page.goto(new URL('/#research',urls[key]).href,{waitUntil:'domcontentloaded'});
    assert.equal(response.headers()['x-radar-review-commit'],commits[key]);
    await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
    const startupMs=performance.now()-navigation;
    const session=await context.newCDPSession(page);
    await session.send('Performance.enable');
    const metrics=async()=>Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
    const before=await metrics();
    const recording=await page.evaluate(()=>new Promise(resolve=>{
      let first,previous;
      const intervals=[];
      function tick(now) {
        first??=now;
        if (previous!==undefined) intervals.push(now-previous);
        previous=now;
        if (now-first<2000) return requestAnimationFrame(tick);
        intervals.sort((a,b)=>a-b);
        const relation=performance.getEntriesByType('resource').find(resource=>new URL(resource.name).pathname==='/api/relations');
        resolve({seconds:(now-first)/1000, p95Ms:intervals[Math.floor(intervals.length*.95)],
          relationResponseMs:relation?.responseEnd??null,
          firstLayoutMs:performance.getEntriesByName('radar-research-graph-layout','mark')[0]?.startTime??null});
      }
      requestAnimationFrame(tick);
    }));
    const after=await metrics();
    return {...recording,startupMs,mainThreadPercent:100*(after.TaskDuration-before.TaskDuration)/recording.seconds,
      jsHeapMiB:after.JSHeapUsedSize/1048576};
  } finally { await context.close(); }
}
try {
  for (let pass=0;pass<repeats;pass++) {
    for (const key of pass%2?['after','before']:['before','after']) samples[key].push(await sample(key));
  }
  const spread=Object.fromEntries(Object.entries(samples).map(([key,entries])=>[key,
    Object.fromEntries(['startupMs','mainThreadPercent','jsHeapMiB','p95Ms'].map(metric=>{
      const values=entries.map(item=>item[metric]).sort((a,b)=>a-b);
      const center=Math.floor(values.length/2);
      return [metric,{min:values[0],median:(values[center]+values[Math.floor((values.length-1)/2)])/2,max:values.at(-1)}];
    }))
  ]));
  await mkdir(output,{recursive:true});
  await writeFile(join(output,'comparison.json'),JSON.stringify({browser:browser.version(),viewport,repeats,urls,commits,samples,spread},null,2));
  console.log(JSON.stringify(spread));
} finally { await browser.close(); }
