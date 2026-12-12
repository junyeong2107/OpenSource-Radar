import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const target=process.env.RADAR_REVIEW_URL??'http://127.0.0.1:8849';
const baseline=process.env.RADAR_REVIEW_BASELINE;
const output=process.env.RADAR_REVIEW_DIR??'dist/design-review';
await mkdir(output,{recursive:true});
const channel=process.env.RADAR_REVIEW_CHANNEL;
let launchOptions={channel:channel||undefined};
if(channel==='ci-chromium'){
  const {default:shell}=await import('@sparticuz/chromium');
  launchOptions={executablePath:await shell.executablePath()};
}
const browser=await chromium.launch(launchOptions);
const scenes=['discovery','research','workspace'];

async function capture(base, label){
  const sizes={desktop:{width:1440,height:900},tablet:{width:768,height:850},mobile:{width:390,height:844}};
  const results={};
  for(const [name,viewport] of Object.entries(sizes)){
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    try {
      const search=[];
      const scenesResult={};
      for(const scene of scenes){
        const page=await context.newPage();
        await page.goto(base+'/#'+scene);
        await page.waitForFunction(scene=>document.body.dataset.scene===scene&&!document.body.hasAttribute('data-scene-transition'),scene);
        if(scene==='research'){
          const graph=page.locator('[data-lab-drawn]');
          await graph.waitFor();
          const target=page.locator('[data-lab-target]');
          const label=await target.locator('option').evaluateAll(options=>options.map(option=>option.textContent).sort()[0]);
          await target.selectOption({label});
          await graph.waitFor();
        }
        await page.evaluate(()=>document.fonts.ready);
        search.push(await page.locator(':is(.front-toolbar, .topbar) .workspace-search').boundingBox());
        if(scene!=='workspace'){
          const heading=await page.locator('.lab-heading h2').boundingBox();
          const links=await page.locator('.lab-heading nav').boundingBox();
          const tools=await page.locator('.lab-toolbar').first().boundingBox();
          if(label!=='before'){
            assert.ok(links.y>=heading.y+heading.height && Math.abs(links.x-heading.x)<=2,`${name} ${scene} links below heading`);
            assert.ok(tools.y>=links.y+links.height,`${name} ${scene} results after related links`);
          }
        }
        scenesResult[scene]=await page.evaluate(()=>{
          const content=document.querySelector('.front-content');
          const brand=document.querySelector('.workspace-rail .rail-brand');
          const text=document.createRange();
          text.selectNodeContents(brand.querySelector('span')??brand);
          const lines=[...text.getClientRects()].filter(rect=>rect.width&&rect.height)
            .map(rect=>Math.round(rect.bottom));
          const oldControls=document.querySelectorAll('.scene-jump,.scene-rail-jump').length;
          return {contentBottom:content.getBoundingClientRect().bottom,viewportHeight:innerHeight,oldControls,brandTextLines:new Set(lines).size};
        });
        await page.screenshot({path:join(output,`${label}-${name}-${scene}.png`)});
        if(scene==='research'&&name!=='tablet'){
          scenesResult.research.flow=await page.locator('.graph-world').evaluate(world=>({
            chapters:[...world.querySelectorAll('.graph-chapter')].map(chapter=>chapter.textContent.trim()),
            shortLabels:[...world.querySelectorAll('.graph-wire-label text')].filter(label=>label.textContent.includes('…')).length,
            firstLabel:world.querySelector('.graph-wire-label text').textContent,
          }));
          if(name==='mobile'){
            await page.locator('#research').evaluate(scene=>{
              const graph=scene.querySelector('.graph-viewport');
              scene.scrollTop+=graph.getBoundingClientRect().top-scene.getBoundingClientRect().top-8;
            });
            await page.screenshot({path:join(output,`${label}-mobile-flow.png`)});
            if(label!=='before'){
              await page.locator('.workspace-rail [data-section=workspace]').click();
              await page.waitForFunction(()=>document.body.dataset.scene==='workspace');
              const nextSearch=await page.locator(':is(.front-toolbar, .topbar) .workspace-search').boundingBox();
              assert.ok(Math.abs(nextSearch.y-search[0].y)<=2,'mobile toolbar should stay in place after scrolling the graph and moving scenes');
            }
          }
        }
        await page.close();
      }
      const page=await context.newPage();
      await page.goto(base+'/reports');
      await page.locator('#content .page-head').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      const getControls=async()=>({
        search:await page.locator('.quick-search').boundingBox(),
        menu:await page.locator('.section-menu summary').boundingBox(),
        theme:await page.locator('#theme').boundingBox(),
      });
      const archive=await getControls();
      await page.locator('.section-menu summary').click();
      await page.screenshot({path:join(output,`${label}-${name}-reports.png`)});
      if(label!=='before'){
        assert.ok(Math.abs(archive.menu.y-archive.search.y)<=2 && Math.abs(archive.menu.height-archive.search.height)<=2,`${name} search and research menu align`);
        const gap=archive.menu.x-archive.search.x-archive.search.width;
        assert.ok(gap>=0&&gap<=12,`${name} search and research menu are adjacent`);
        assert.ok(archive.theme.x>=archive.menu.x,`${name} theme stays on the right`);
        const related=page.locator('#navigation a[href="/technical"]');
        await related.click();
        await page.waitForURL('**/technical');
        await page.locator('#content .page-head').waitFor();
        assert.deepEqual(await getControls(),archive,`${name} shared toolbar stays in place on related pages`);
        await page.locator('.section-menu summary').click();
        assert.equal(await related.getAttribute('aria-current'),'page');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.section-menu').getAttribute('open'),null);
        const reportLink=page.locator('.workspace-rail a[href="/reports"]');
        await reportLink.click();
        await page.locator('#content a[href^="/reports/"]').first().click();
        await page.waitForURL('**/reports/*');
        assert.deepEqual(await getControls(),archive,`${name} shared toolbar stays in place on report detail`);
        assert.equal(await page.locator('#navigation a[href="/reports"]').getAttribute('aria-current'),'page');
        for(const path of ['/ideas','/applications','/combinations','/monetization','/new','/trending','/underrated','/search']){
          await page.goto(base+path);
          await page.locator('#content .page-head').waitFor();
          assert.deepEqual(await getControls(),archive,`${name} shared toolbar stays in place on ${path}`);
        }
        await page.locator('#content a[href^="/projects/"]').first().click();
        await page.waitForURL('**/projects/*');
        await page.locator('#content .page-head').waitFor();
        assert.deepEqual(await getControls(),archive,`${name} shared toolbar stays in place on project detail`);
      }
      results[name]={search,archive,scenes:scenesResult};
    } finally {await context.close();}
  }
  return results;
}

try {
  const before=baseline?await capture(baseline,'before'):undefined;
  const after=await capture(target,before?'after':'current');
  await writeFile(join(output,'design-results.json'),JSON.stringify({before,after},null,2));
  for(const [profile,result] of Object.entries(after)){
    for(const search of result.search.slice(1)){
      for(const metric of ['x','y','width','height'])
        assert.ok(Math.abs(search[metric]-result.search[0][metric])<=2,`${profile} unified search ${metric}`);
    }
    for(const scene of Object.values(result.scenes)){
      assert.equal(scene.oldControls,0,`${profile} should use only the existing sidebar`);
      if(profile==='mobile')assert.ok(Math.abs(scene.contentBottom-scene.viewportHeight)<=2,'mobile workspace should occupy the viewport freed by the removed dock');
      else if(profile==='desktop')assert.equal(scene.brandTextLines,1,'desktop brand should stay on one line');
    }
    if(profile!=='tablet'){
      assert.equal(result.scenes.research.flow.chapters.length,3,'flow graph should title all three chapters');
      if(before)assert.ok(result.scenes.research.flow.shortLabels<=before[profile].scenes.research.flow.shortLabels,'graph should preserve full edge labels');
    }
  }
} finally {await browser.close();}
