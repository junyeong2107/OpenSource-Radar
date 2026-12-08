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
        search.push(await page.locator('.front-toolbar form').boundingBox());
        scenesResult[scene]=await page.evaluate(()=>{
          const content=document.querySelector('.front-content');
          const dock=document.querySelector('.scene-jump');
          const brand=document.querySelector('.workspace-rail .rail-brand');
          const text=document.createRange();
          text.selectNodeContents(brand.querySelector('span')??brand);
          const lines=[...text.getClientRects()].filter(rect=>rect.width&&rect.height)
            .map(rect=>Math.round(rect.bottom));
          return {contentBottom:content.getBoundingClientRect().bottom,dockTop:dock.getBoundingClientRect().top,brandTextLines:new Set(lines).size};
        });
        if(scene==='research'&&name!=='tablet'){
          scenesResult.research.flow=await page.locator('.graph-world').evaluate(world=>({
            chapters:[...world.querySelectorAll('.graph-chapter')].map(chapter=>chapter.textContent.trim()),
            shortLabels:[...world.querySelectorAll('.graph-wire-label text')].filter(label=>label.textContent.includes('…')).length,
            firstLabel:world.querySelector('.graph-wire-label text').textContent,
          }));
          await page.screenshot({path:join(output,`${label}-${name}-research.png`)});
          if(name==='mobile'){
            await page.locator('#research').evaluate(scene=>{
              const graph=scene.querySelector('.graph-viewport');
              scene.scrollTop+=graph.getBoundingClientRect().top-scene.getBoundingClientRect().top-8;
            });
            await page.screenshot({path:join(output,`${label}-mobile-flow.png`)});
            if(label!=='before'){
              await page.locator('.scene-jump [data-scene-select=workspace]').click();
              await page.waitForFunction(()=>document.body.dataset.scene==='workspace');
              const nextSearch=await page.locator('.front-toolbar form').boundingBox();
              assert.ok(Math.abs(nextSearch.y-search[0].y)<=2,'mobile toolbar should stay in place after scrolling the graph and moving scenes');
            }
          }
        }
        if(scene==='workspace'&&name!=='tablet')await page.screenshot({path:join(output,`${label}-${name}-workspace.png`)});
        await page.close();
      }
      const page=await context.newPage();
      await page.goto(base+'/reports');
      await page.locator('#content .page-head').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      search.push(await page.locator('.quick-search').boundingBox());
      if(name!=='tablet')await page.screenshot({path:join(output,`${label}-${name}-reports.png`)});
      results[name]={search,scenes:scenesResult};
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
      if(profile==='mobile')assert.ok(scene.contentBottom<=scene.dockTop+1,'mobile dock should reserve its space');
      else if(profile==='desktop')assert.equal(scene.brandTextLines,1,'desktop brand should stay on one line');
    }
    if(profile!=='tablet'){
      assert.equal(result.scenes.research.flow.chapters.length,3,'flow graph should title all three chapters');
      if(before)assert.ok(result.scenes.research.flow.shortLabels<before[profile].scenes.research.flow.shortLabels,'graph should show more full edge labels');
    }
  }
} finally {await browser.close();}
