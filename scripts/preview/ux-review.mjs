import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const base = new URL(process.env.RADAR_REVIEW_URL ?? 'http://127.0.0.1:8872').origin;
const output = process.env.RADAR_REVIEW_DIR ?? 'dist/review-0649-ux';
const baseline = process.env.RADAR_UX_CAPTURE_ONLY==='1';
const browser = await chromium.launch({
  channel:process.env.RADAR_REVIEW_CHANNEL ?? 'chrome',
  ignoreDefaultArgs:['--disable-back-forward-cache'],
});
const cases = [
  ['desktop',{width:1440,height:780}],
  ['tablet',{width:768,height:750}],
  ['mobile',{width:390,height:730}],
];
const results = {};
await mkdir(output,{recursive:true});

async function capture(page, name) {
  await page.screenshot({path:join(output,`${name}.png`)});
}

async function waitForScene(page, name) {
  await page.waitForFunction(scene=>document.body.dataset.scene===scene &&
    !document.body.hasAttribute('data-scene-transition'),name);
}

try {
  for (const [profile,viewport] of cases) {
    const context = await browser.newContext({
      viewport, reducedMotion:profile==='desktop'?'no-preference':'reduce',
      ...(profile==='desktop'?{recordVideo:{dir:output,size:{width:1280,height:696}}}:{}),
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    try {
      if(profile==='desktop'&&!baseline) await page.route(url=>url.pathname==='/phase64-archive.css',async route=>{
        const response=await route.fetch();
        const body=await response.text();
        await route.fulfill({response, body:body+'\n#workspace #recent-documents .phase-file { min-height: 920px; }'});
      });
      if(profile==='desktop'&&!baseline) await page.route(url=>url.pathname==='/api/reports',async route=>{
        const response=await route.fetch();
        if(!response.ok())return route.fulfill({response});
        const body=await response.json();
        body.items=Array.from({length:6},()=>body.items).flat();
        await route.fulfill({response,json:body});
      });
      await page.goto(base);
      const start=page.locator('[data-intro-start]');
      await start.click();
      const dots=page.locator('.phase64-dots i');
      const readDots=()=>dots.evaluateAll(items=>items.map(el=>{
        const style=getComputedStyle(el);
        return {radius:style.borderRadius, fill:style.backgroundColor, glow:style.boxShadow};
      }));
      const empty=await readDots();
      await capture(page,`${profile}-assembly-empty`);
      assert.equal(empty.length,4);
      if(!baseline)assert.ok(empty.every(dot=>dot.radius==='50%'&&dot.fill==='rgba(0, 0, 0, 0)'&&dot.glow==='none'),
        'The four empty indicators should be hollow CSS circles');
      for(const [count,index] of [2,0,3,1].entries()){
        await page.locator(`[data-intro-piece="${index}"]`).press('Enter');
        await page.locator('[data-intro-fit]').click();
        await page.locator('.phase64-dots .is-fitted').nth(count).waitFor();
        const current=await readDots();
        if(!baseline){
          assert.notEqual(current[index].glow,'none');
          assert.notEqual(current[index].fill,'rgba(0, 0, 0, 0)');
        }
        if(index===2){
          if(!baseline)assert.equal(current.filter(dot=>dot.glow!=='none').length,1);
          await capture(page,`${profile}-assembly-partial`);
        }
      }
      assert.equal(await page.locator('.phase64-dots i.is-fitted').count(),4);
      assert.match(await page.locator('.phase64-panel [role=status]').textContent(),/조립 완료/);
      await capture(page,`${profile}-assembly-complete`);
      await start.click();
      assert.deepEqual(await readDots(),empty);
      await page.locator('.phase64-actions a').click();
      await waitForScene(page,'discovery');
      const rail=page.locator('.workspace-rail');
      const discovery=rail.locator('a[href="/#discovery"]');
      await discovery.press('Tab');
      assert.equal(await page.keyboard.press('Shift+Tab'),undefined);
      assert.equal(await discovery.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
      const research=rail.locator('a[href="/#research"]');
      if(profile==='desktop'){
        await research.hover();
        await page.mouse.wheel(0,140);
      } else await research.click();
      await waitForScene(page,'research');
      if(!baseline)assert.equal(await page.locator('#research').evaluate(el=>el===document.activeElement),false,
        'Pointer navigation should not focus the workspace content');
      await page.locator('#research .lab-heading').waitFor();
      await capture(page,`${profile}-workspace-focus`);
      await rail.locator('a[href="/reports"]').click();
      await page.waitForURL('**/reports',{waitUntil:'commit'});
      await page.locator('#content .page-head').waitFor();
      if(!baseline)assert.equal(await page.locator('#content').evaluate(el=>el===document.activeElement),false);
      await capture(page,`${profile}-archive-focus`);
      if(profile==='mobile'&&!baseline){
        await page.goBack({waitUntil:'commit'});
        await waitForScene(page,'research');
        await rail.locator('a[href="/ideas"]').click();
        await page.waitForURL('**/ideas',{waitUntil:'commit'});
        await page.locator('#content .page-head').waitFor();
        results.reducedMotionBack=true;
      }
      if(profile==='desktop'&&!baseline) {
        const content=page.locator('#content');
        async function wheel(from,to,delta){
          await page.locator(`.workspace-rail a[href="${from}"]`).hover();
          await page.waitForTimeout(280);
          await page.mouse.wheel(0,delta);
          await page.waitForURL(base+to,{waitUntil:'commit'});
          await page.waitForFunction(path=>document.querySelector('.workspace-rail [aria-current=page]')?.getAttribute('href')===path&&
            !document.querySelector('#content[aria-busy=true],[data-rail-enter]')&&
            !document.documentElement.matches(':active-view-transition'),to);
        }
        await content.evaluate(el=>{
          el.scrollTop=260;
          if(el.scrollTop<250)throw Error('Report fixture did not overflow');
        });
        await wheel('/reports','/ideas',140);
        assert.equal(await content.evaluate(el=>el===document.activeElement),false,'Wheel must not focus the archive content');
        await wheel('/ideas','/reports',-140);
        assert.equal(await content.evaluate(el=>el.scrollTop),260,'Archive menu retains its scroll position');
        await wheel('/reports','/#workspace',-140);
        const workspace=page.locator('#workspace');
        await page.locator('#recent-documents .phase-file').first().waitFor();
        await workspace.evaluate(el=>{
          el.scrollTop=240;
          if(el.scrollTop<230)throw Error('Workspace fixture did not overflow');
        });
        await wheel('/#workspace','/reports',140);
        await page.waitForFunction(()=>document.querySelector('#content').scrollTop===260);
        await wheel('/reports','/#workspace',-140);
        await page.waitForFunction(()=>document.querySelector('#workspace').scrollTop===240);
        results.scroll={archive:260,workspace:240,crossShell:true};
      }
      assert.deepEqual(errors,[]);
      results[profile]={assembly:true,pointerFocus:!baseline,keyboardFocus:true};
    } finally {
      const video=page.video();
      await context.close();
      if(video){
        await video.saveAs(join(output,'assembly-and-navigation.webm'));
        await video.delete();
      }
    }
  }
} finally {
  await browser.close();
  await writeFile(join(output,'ux-results.json'),JSON.stringify(results,null,2));
}
