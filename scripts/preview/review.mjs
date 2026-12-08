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
  launchOptions = {executablePath:await shell.executablePath(), args:shell.args};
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

async function measure(context) {
  const page = await context.newPage();
  await page.goto(base + '/#research');
  await show(page, 'research', scenes[2][1]);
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
  await page.close();
  return {...sample, fps:sample.frames/sample.seconds, mainThreadPercent:100*(after.TaskDuration-before.TaskDuration)/sample.seconds, jsHeapMiB:after.JSHeapUsedSize/1048576};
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
        if (name==='research') {
          await page.locator('.lab-wires').waitFor();
          assert.ok(await page.locator('.lab-wire-base').first().evaluate(path=>path.getTotalLength())>15);
          await page.waitForFunction(()=>[...document.querySelectorAll('.lab-wire-pulse')].some(node=>getComputedStyle(node).animationName!=='none'));
          await page.locator('[data-lab-stage][aria-pressed="false"]').first().click();
        }
      }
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
  try { results.performance = await measure(performanceContext); }
  finally { await performanceContext.close(); }
  results.passed = true;
} finally {
  await browser.close();
  await writeFile(join(output,'results.json'),JSON.stringify(results,null,2));
}
