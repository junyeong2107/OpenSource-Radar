import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';
import worker from '../../dist/server/index.js';
import {fixture} from '../local-fixture.mjs';

// Test adapter only. Serve the real built Worker against two ephemeral SQLite databases.
const ownerEmail='radar-audit@example.test';
const output=process.env.RADAR_AUDIT_DIR??'dist/review-0646-functions';
const schema=await readFile(new URL('../../drizzle/0000_radar.sql',import.meta.url),'utf8');
await mkdir(output,{recursive:true});
const results={browser:'',cases:[],browserErrors:[]};
const ports=[];

async function startFixture() {
  const database=new DatabaseSync(':memory:',{enableForeignKeyConstraints:true});
  database.exec(schema);
  function prepare(sql,args=[]) {
    function run() {
      const statement=database.prepare(sql);
      const parameters=sql.includes('?1')?[{'1':args[0]}]:args;
      return statement.columns().length?{results:statement.all(...parameters)}:{results:[],...statement.run(...parameters)};
    }
    return {bind:(...values)=>prepare(sql,values),all:async()=>run(),first:async()=>run().results[0]??null,run};
  }
  const DB={prepare,async batch(statements) {
    database.exec('BEGIN IMMEDIATE');
    try {
      const result=statements.map(statement=>statement.run());
      database.exec('COMMIT');
      return result;
    } catch(error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }};
  const server=createServer(async (incoming,outgoing)=>{
    try {
      const origin=`http://127.0.0.1:${server.address().port}`;
      assert.equal(incoming.headers.host,new URL(origin).host);
      const url=new URL(incoming.url,origin);
      assert.equal(url.origin,origin);
      if (url.pathname==='/audit-report.pdf') {
        outgoing.writeHead(200,{'content-type':'application/pdf'});
        outgoing.end(await readFile(join(output,'report.pdf')));
        return;
      }
      const headers=new Headers(incoming.headers);
      headers.delete('oai-authenticated-user-email');
      headers.delete('oai-authenticated-user-id');
      const session=headers.get('cookie')?.match(/(?:^|;\s*)radar_audit_session=(owner|visitor)(?:;|$)/)?.[1];
      headers.delete('cookie');
      if (session==='owner'||session==='visitor') {
        headers.set('oai-authenticated-user-email',session==='owner'?ownerEmail:'radar-visitor@example.test');
        headers.set('oai-authenticated-user-id',session);
      }
      const payload=[];
      for await (const chunk of incoming) payload.push(chunk);
      const request=new Request(url,{headers,method:incoming.method,body:payload.length?Buffer.concat(payload):undefined});
      const reply=await worker.fetch(request,{DB,RADAR_OWNER_EMAIL:ownerEmail});
      outgoing.writeHead(reply.status,Object.fromEntries(reply.headers));
      outgoing.end(Buffer.from(await reply.arrayBuffer()));
    } catch(error) {
      console.error(error);
      outgoing.writeHead(500).end();
    }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  ports.push(async()=>{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    database.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

const executablePath=process.env.RADAR_AUDIT_EXECUTABLE;
const browser=await chromium.launch({...(executablePath?{executablePath}:{channel:process.env.RADAR_AUDIT_CHANNEL??'chrome'}),downloadsPath:resolve(output)});
results.browser=await browser.version();
const origin=await startFixture();
const emptyOrigin=await startFixture();
const recordVideo=process.env.RADAR_AUDIT_VIDEO!=='0';
const owner=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,
  ...(recordVideo?{recordVideo:{dir:output,size:{width:1280,height:800}}}:{})});
const visitor=await browser.newContext();
const anonymous=await browser.newContext();
await owner.addCookies([{name:'radar_audit_session',value:'owner',url:origin}]);
await visitor.addCookies([{name:'radar_audit_session',value:'visitor',url:origin}]);
const page=await owner.newPage();
page.setDefaultTimeout(6000);
page.on('pageerror',error=>results.browserErrors.push(error.message));
page.on('dialog',dialog=>dialog.dismiss());
const bodyOf=async (form,values)=>{
  for (const [name,value] of Object.entries(values)) {
    const field=form.locator(`[name="${name}"]`);
    if (typeof value==='boolean') await field.setChecked(value);
    else if (await field.evaluate(element=>element.tagName==='SELECT')) await field.selectOption(value);
    else await field.fill(value);
  }
};
const action=(name,scope=page)=>scope.locator(`[data-action="${name}"]`);
const click=(name,scope=page)=>action(name,scope).first().click();
const dialog=page.locator('dialog');
const navigate=async (path,title)=>{
  const response=await page.goto(origin+path);
  if (response) assert.equal(response.status(),200);
  await page.getByRole('heading',{name:title,exact:true}).first().waitFor();
};
const saveForm=async (kind,fields)=>{
  const form=dialog.locator(`[data-form="${kind}"]`);
  await bodyOf(form,fields);
  const response=page.waitForResponse(reply=>reply.url().endsWith('/api/write')&&reply.request().method()==='POST');
  await form.getByRole('button',{name:'저장',exact:true}).click();
  const reply=await response;
  assert.equal(reply.status(),200,await reply.text());
  await dialog.waitFor({state:'hidden'});
};
const download=async (trigger,filename)=>{
  const pending=page.waitForEvent('download');
  await trigger();
  const file=await pending;
  const path=join(output,filename);
  await file.saveAs(path);
  return path;
};
async function audit(name,check) {
  try {
    const details=await check();
    results.cases.push({name,passed:true,details});
    console.log(`PASS ${name}`);
  } catch(error) {
    results.cases.push({name,passed:false,error:error.message});
    console.error(`FAIL ${name}\n${error.stack}`);
    if (await dialog.isVisible()) await page.keyboard.press('Escape');
  }
}

const ago=hours=>new Date(Date.now()-hours*3600000).toISOString();
const repoAt=index=>fixture.projects[index].repo;
const pdfBody='한글 출력 검증용 PDF 본문';
let projectPath;
const update=fixture.projects.map((project,index)=>({
  ...project,firstPublicAt:ago(4+index),discoveredAt:ago(2),observedAt:ago(27),
  ...(index===0?{score:undefined,evaluationItems:{technical:{status:'verified',score:12,reason:'합성 평가 근거'}}}:{}),
}));
try {
  const data={...fixture,projects:update,
    runs:[...fixture.runs,{id:'qa-run-missed',status:'missed',at:ago(2),trigger:'scheduled',publication:'failed',
      schedulerRunId:'qa-scheduler',scheduledFor:ago(3),gapStart:ago(4),gapEnd:ago(2),message:'합성 예약 누락'}]};
  const seed=await owner.request.post(origin+'/api/write',{data});
  assert.equal(seed.status(),200,await seed.text());
  const metrics=await owner.request.post(origin+'/api/write',{data:{schemaVersion:1,requestId:'qa-audit-metrics',
    projects:[{repo:repoAt(0),stars:94,forks:12,observedAt:ago(1)}, {repo:repoAt(1),stars:81,forks:11,observedAt:ago(1)}]}});
  assert.equal(metrics.status(),200,await metrics.text());

  await audit('해안 조립·출항과 장면 이동',async()=>{
    await navigate('/#intro','Reassemble The Project.');
    const start=page.locator('[data-intro-start]');
    const play=page.locator('#phase64-play');
    await play.waitFor({state:'hidden'});
    await start.click();
    for (let index=0;index<4;index++) {
      await page.locator(`[data-intro-piece="${index}"]`).press('Enter');
      await page.locator('[data-intro-fit]').click();
      await page.locator('.phase64-dots i.is-fitted').nth(index).waitFor({state:'attached'});
    }
    await page.getByText('조립 완료 · 배가 출항합니다.',{exact:true}).waitFor();
    await page.locator('.phase64-actions a').click();
    await page.locator('body[data-scene="discovery"]:not([data-scene-transition])').waitFor();
    await page.locator('.workspace-rail .rail-brand').click();
    await page.locator('body[data-scene="intro"]:not([data-scene-transition])').waitFor();
    await start.click();
    assert.equal(await page.locator('.phase64-dots i.is-fitted').count(),0);
    return '조립 선택·완성·출항 상태, 탐색 진입, 이전 장면과 조립 다시 시작';
  });

  await audit('탐색 장면 분류와 세부 탐색 메뉴',async()=>{
    await navigate('/#discovery','오픈소스 탐색');
    const ordered=['최근 업데이트','신규','추천·유망','급상승','저평가','관심 프로젝트'];
    for (const [index,[view,count]] of [['latest',6],['new',6],['priority',2],['trending',6],['underrated',3],['watchlist',2]].entries()) {
      const button=page.locator(`[data-lab-view="${view}"]`);
      if (view!=='latest') await button.click();
      await page.locator('.lab-status').filter({hasText:`${ordered[index]} · ${count}개`}).waitFor();
      assert.equal(await page.locator('.lab-table tbody tr').count(),count,view);
    }
    await page.locator('[data-lab-layout="cards"]').click();
    await page.locator('.lab-project-cards').waitFor();
    await page.locator('[data-lab-layout="table"]').click();
    await page.locator('.lab-table').waitFor();
    await page.locator('[data-lab-view="priority"]').click();
    await page.locator('[data-lab-all]').click();
    await page.getByRole('heading',{name:'통합 검색',exact:true}).waitFor();
    await page.getByText('조건 선택',{exact:true}).click();
    const priority=page.locator('[data-form="filters"]');
    await priority.locator('[name="language"]').fill('TypeScript');
    await priority.getByRole('button',{name:'필터 적용'}).click();
    await page.waitForURL(/language=TypeScript/);
    await page.getByRole('heading',{name:'프로젝트 1개',exact:true}).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('priority'),'1','추가 필터가 추천·유망 분류를 유지해야 한다.');
    assert.equal(await page.locator('main tbody tr').count(),1);
    await page.getByRole('button',{name:'언어 · TypeScript 해제'}).click();
    await page.getByRole('heading',{name:'프로젝트 2개',exact:true}).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('priority'),'1','언어를 해제해도 추천·유망 분류를 유지해야 한다.');
    await navigate('/#discovery','오픈소스 탐색');
    await page.locator('[data-lab-view="latest"]').click();
    await page.locator('.lab-search [name="q"]').fill('schema-notebook');
    await page.locator('.lab-search button').click();
    await page.locator('.lab-table tbody tr a').filter({hasText:repoAt(2)}).first().waitFor();
    assert.equal(await page.locator('.lab-table tbody tr').count(),1);
    await page.locator('[data-lab-all]').click();
    await page.getByRole('heading',{name:'통합 검색',exact:true}).waitFor();
    await page.locator('.section-menu summary').click();
    for (const [path,title] of [
      ['/new','신규 오픈소스'],['/trending','인기 급상승 오픈소스'],['/underrated','저평가 오픈소스'],
      ['/technical','기술 심층 분석'],['/applications','오픈소스 응용 연구'],['/combinations','오픈소스 결합 연구'],
      ['/monetization','수익화 연구'],
    ]) {
      if (!(await page.locator('.section-menu').getAttribute('open'))) {
        if (!(await page.locator('.section-menu summary').evaluate(el=>el.parentElement.open))) await page.locator('.section-menu summary').click();
      }
      await page.locator(`#navigation a[href="${path}"]`).click();
      await page.getByRole('heading',{name:title,exact:true}).waitFor();
      assert.ok(await page.locator('main tbody tr').count(),path);
    }
    return '최근·신규·추천·급상승·저평가·관심 및 세부 메뉴 일곱 곳';
  });

  await audit('공개 통합 대시보드와 모바일·태블릿',async()=>{
    const guest=await anonymous.newPage();
    try {
      for (const width of [390,768]) {
        await guest.setViewportSize({width,height:900});
        await guest.goto(origin+'/overview');
        await guest.getByRole('heading',{name:'통합 대시보드',exact:true}).waitFor();
        assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth),width);
        const ticks=await guest.locator('.overview-discovery svg text[text-anchor="end"]').allTextContents();
        assert.ok(ticks.length>=2&&ticks.every(tick=>/^\d[\d,]*$/.test(tick)));
        const chartPanel=guest.locator('.overview-discovery .panel');
        assert.ok(await chartPanel.evaluate(el=>el.clientHeight-el.querySelector('.chart-scroll').clientHeight<210));
        assert.equal(await guest.locator('a[href="/database"]:visible').count(),0);
        await guest.getByRole('link',{name:'전체 보고서'}).click();
        await guest.waitForURL(origin+'/reports');
        await guest.goBack();
        await guest.getByRole('heading',{name:'통합 대시보드',exact:true}).waitFor();
        await guest.reload();
        await guest.getByRole('heading',{name:'통합 대시보드',exact:true}).waitFor();
      }
    } finally {await guest.close();}
    return '390px·768px 가로 넘침, 정수 눈금, 공용 메뉴, 뒤로 가기·새로고침';
  });

  await audit('통합 검색·필터·정렬·비교',async()=>{
    await navigate('/search','통합 검색');
    await page.keyboard.press('Control+k');
    assert.equal(await page.locator('#quick').evaluate(el=>el===document.activeElement),true);
    await page.locator('#quick').fill('스키마');
    await page.locator('#quick').press('Enter');
    await page.getByRole('heading',{name:'일치하는 보고서'}).waitFor();
    await page.getByRole('heading',{name:'관련 연구 아이디어'}).waitFor();
    await page.getByText('조건 선택',{exact:true}).click();
    const filter=page.locator('[data-form="filters"]');
    await filter.locator('[name="q"]').clear();
    await filter.locator('[name="language"]').fill('TypeScript');
    await filter.getByRole('button',{name:'필터 적용'}).click();
    await page.getByRole('heading',{name:'프로젝트 2개'}).waitFor();
    await click('export-project-list');
    const exported=await download(()=>page.locator('[data-value="csv"]').click(),'project-list.csv');
    const listCsv=await readFile(exported,'utf8');
    assert.ok(listCsv.includes(repoAt(0))&&listCsv.includes(repoAt(2)));
    assert.ok(!listCsv.includes(repoAt(1)));
    await click('close',dialog);
    await action('sort').filter({hasText:'Star'}).first().click();
    await page.locator('th[aria-sort="ascending"]').waitFor();
    const choices=page.locator('main [data-compare]');
    await choices.nth(0).check();
    await choices.nth(1).check();
    await click('compare');
    await dialog.getByRole('heading',{name:'프로젝트 비교'}).waitFor();
    for (const index of [0,2]) assert.ok((await dialog.innerText()).includes(repoAt(index)));
    await click('close',dialog);
    await page.locator(`main a[href^="/projects/"]`).filter({hasText:repoAt(0)}).first().click();
    await page.getByRole('heading',{name:repoAt(0),exact:true}).waitFor();
    projectPath=new URL(page.url()).pathname;
    return '한글 검색, 검색 범위, TypeScript 필터, Star 정렬, 프로젝트 두 건 비교';
  });

  await audit('소유자 사이드바 검색·관심 목록 휠 이동',async()=>{
    await navigate('/search','통합 검색');
    const rail=page.locator('.workspace-rail');
    assert.equal(await rail.locator('[data-workspace-page=watchlist]').isVisible(),true);
    await rail.hover({position:{x:70,y:114}});
    await page.waitForTimeout(260);
    await page.mouse.wheel(0,130);
    await page.waitForURL(origin+'/watchlist');
    await page.getByRole('heading',{name:'관심 프로젝트',exact:true}).waitFor();
    assert.equal(await rail.locator('[aria-current="page"]').getAttribute('href'),'/watchlist');
    await page.waitForTimeout(600);
    await page.mouse.wheel(0,130);
    await page.waitForTimeout(300);
    assert.equal(new URL(page.url()).pathname,'/watchlist','Owner utilities are adjacent sidebar controls, not research menu steps');
    await page.waitForTimeout(260);
    await page.mouse.wheel(0,-130);
    await page.waitForURL(origin+'/search');
    await page.getByRole('heading',{name:'통합 검색',exact:true}).waitFor();
    assert.equal(await rail.locator('[aria-current="page"]').getAttribute('href'),'/search');
    return '소유자에게 표시되는 관심 목록의 정·역방향 휠 이동과 마지막 메뉴 경계';
  });

  await audit('프로젝트 분석·평가·성장·변경 기록 및 관심 토글',async()=>{
    if (!projectPath) {
      const data=await (await owner.request.get(origin+`/api/projects?repo=${encodeURIComponent(repoAt(0))}`)).json();
      projectPath='/projects/'+encodeURIComponent(data.items[0].id);
    }
    await navigate(projectPath,repoAt(0));
    for (const title of ['기술 심층 분석','응용·결합·수익화 연구','분석 변경 이력','평가 이력','항목별 평가','Star · Fork 변화']) {
      await page.getByRole('heading',{name:title,exact:true}).waitFor();
    }
    await page.getByText('합성 평가 근거',{exact:true}).last().waitFor();
    const baseline=(await (await owner.request.get(origin+'/api'+projectPath)).json()).project;
    await click('edit-evaluation');
    const evaluation=dialog.locator('[data-form="evaluation"]');
    assert.equal(await evaluation.locator('[name="technical-score"]').inputValue(),'12');
    assert.equal(await evaluation.locator('[name="growth-score"]').isDisabled(),true);
    await evaluation.locator('[name="growth-status"]').selectOption('estimated');
    await evaluation.locator('[name="growth-score"]').fill('16');
    assert.equal(await evaluation.locator('[name="growth-score"]').evaluate(input=>input.validity.rangeOverflow),true);
    await evaluation.locator('[name="growth-score"]').fill('8');
    assert.equal(await evaluation.locator('[name="growth-reason"]').evaluate(input=>input.validity.valueMissing),true);
    await evaluation.locator('[name="growth-reason"]').fill('성장 추정 근거');
    await page.screenshot({path:join(output,'evaluation-editor.png')});
    await saveForm('evaluation',{'growth-reason':'성장 추정 근거'});
    const currentEvaluation=page.locator('section').filter({has:page.getByRole('heading',{name:'항목별 평가',exact:true})});
    await currentEvaluation.getByText('성장 추정 근거',{exact:true}).waitFor();
    const updated=await (await owner.request.get(origin+'/api'+projectPath)).json();
    assert.equal(updated.project.score,null,'An estimated item must not generate a verified total');
    assert.deepEqual(updated.project.evaluation.items.technical,baseline.evaluation.items.technical);
    assert.deepEqual(updated.project.evaluation.items.growth,{status:'estimated',score:8,reason:'성장 추정 근거'});
    assert.equal(updated.project.summary,baseline.summary);
    assert.ok(updated.evaluations.some(revision=>revision.data.evaluation?.items.growth.score===8));
    const visitorProject=await visitor.newPage();
    try {
      await visitorProject.goto(origin+projectPath);
      await visitorProject.getByRole('heading',{name:repoAt(0),exact:true}).waitFor();
      assert.equal(await visitorProject.locator('[data-action="edit-evaluation"]').count(),0);
    } finally {await visitorProject.close();}
    await page.locator('details summary').filter({hasText:'측정 기록'}).click();
    assert.equal(await page.locator('details[open] tbody tr').count(),2);
    const original=await action('toggle-watch').innerText();
    await click('toggle-watch');
    await page.waitForFunction(label=>document.querySelector('[data-action="toggle-watch"]')?.textContent!==label,original);
    await page.locator('.workspace-rail a[href="/watchlist"]').click();
    await page.getByRole('heading',{name:'관심 프로젝트',exact:true}).waitFor();
    assert.equal(await page.locator('main tbody tr').count(),1);
    await page.goBack();
    await page.getByRole('heading',{name:repoAt(0),exact:true}).waitFor();
    assert.equal(await action('toggle-watch').innerText(),'관심 등록');
    await click('export-project');
    const path=await download(()=>page.locator('[data-value="csv"]').click(),'project-detail.csv');
    assert.ok((await readFile(path,'utf8')).includes('Star·Fork 기록'));
    await click('close',dialog);
    return '합성 평가 근거, 2개 관측값, 변경 이력, 해제와 뒤로 가기';
  });

  await audit('연결 연구 네 유형·보드·목록·조작',async()=>{
    await navigate('/#research','연결 연구');
    const graph=page.locator('.lab-canvas[data-lab-drawn]');
    await graph.waitFor();
    const type=page.locator('[data-research-type]');
    const signatures=new Set();
    for (const view of ['flow','relationships','combination','application']) {
      await type.selectOption(view);
      await graph.waitFor();
      signatures.add((await graph.getByRole('button').allTextContents()).join('|'));
      assert.ok(await graph.locator('.lab-wire-base').count());
    }
    assert.equal(signatures.size,4);
    const locator=graph.locator('[data-graph-node]').first();
    await locator.press('Enter');
    await page.getByText('선택한 노드',{exact:true}).waitFor();
    await page.locator('[data-graph-command="zoom-in"]').click();
    await page.locator('[data-graph-command="fit"]').click();
    for (const view of ['board','list','flow']) await page.locator(`[data-lab-mode="${view}"]`).click();
    await graph.waitFor();
    return '서로 다른 네 구조, 연결선 렌더링, 노드 선택, 확대, 맞춤, 기존 보기 유지';
  });

  await audit('보관함·보고서 검색·상세·CSV·Excel·PDF',async()=>{
    await navigate('/#workspace','연구 보관함');
    await page.locator('.phase-file').first().waitFor();
    await page.locator('[data-archive-tab="ideas"]').click();
    await page.locator('.archive-result').first().waitFor();
    assert.equal(await page.locator('[data-archive-group="reports"]').isVisible(),false);
    await page.locator('[data-archive-tab="reports"]').click();
    const search=page.locator('.archive-search [name="q"]');
    await search.fill('스키마');
    await page.locator('[data-archive-status]').getByText('보고서 1건 중 1건 표시',{exact:false}).waitFor();
    await page.locator('.phase-file:visible').click();
    await page.getByRole('heading',{name:'상세 보고서',exact:true}).waitFor();
    const openList=page.getByRole('link',{name:'보고서 보관함',exact:true});
    await openList.click();
    await page.getByRole('heading',{name:'보고서 보관함',exact:true}).waitFor();
    await page.locator('[data-action="report-type"][data-value="weekly"]').click();
    await page.getByText('등록된 자료가 없습니다.',{exact:true}).waitFor();
    await page.locator('[data-action="report-type"][data-value=""]').click();
    await page.locator('main a[href^="/reports/"]:visible').first().waitFor();
    await click('export-reports');
    const grouped=await download(()=>page.locator('[data-value="xlsx"]').click(),'reports.xlsx');
    assert.ok((await readFile(grouped)).includes(Buffer.from(fixture.reports[1].title)));
    await click('close',dialog);
    await click('new-report');
    await saveForm('report',{id:'qa-pdf-report',title:'한글 출력 검증 보고서',body:pdfBody,summary:'합성 PDF 검증',
      projects:repoAt(0)});
    await page.getByRole('heading',{name:'한글 출력 검증 보고서',exact:true}).waitFor();
    await click('export-report');
    const csv=await download(()=>page.locator('[data-value="csv"]').click(),'report.csv');
    assert.ok((await readFile(csv,'utf8')).includes(pdfBody));
    const xlsx=await download(()=>page.locator('[data-value="xlsx"]').click(),'report.xlsx');
    const workbook=await readFile(xlsx);
    assert.equal(workbook.readUInt32LE(),0x04034b50);
    assert.ok(workbook.includes(Buffer.from('xl/worksheets/sheet1.xml')));
    assert.ok(workbook.includes(Buffer.from(pdfBody)));
    // Capture the site's real printable DOM with Chrome's PDF engine and reopen it in Chrome's PDF viewer.
    await page.evaluate(()=>{window.print=()=>{document.documentElement.dataset.auditPrint='started';};});
    await page.locator('[data-value="pdf"]').click();
    await page.waitForFunction(()=>document.documentElement.dataset.auditPrint==='started');
    assert.ok((await page.locator('.print-only').textContent()).includes(pdfBody));
    await page.evaluate(()=>document.fonts.ready);
    await page.emulateMedia({media:'print'});
    let bytes;
    try {
      const printed=await page.locator('body').evaluate(body=>({
        background:getComputedStyle(body).backgroundColor,
        content:getComputedStyle(body.querySelector('.print-only')).color,
        workspace:getComputedStyle(body.querySelector('.layout')).display,
      }));
      assert.deepEqual(printed,{background:'rgb(255, 255, 255)',content:'rgb(0, 0, 0)',workspace:'none'},
        '인쇄에만 필요한 내용과 배경-글자 대비를 보장해야 한다.');
      bytes=await page.pdf({path:join(output,'report.pdf'),format:'A4',printBackground:true});
    } finally {await page.emulateMedia({media:'screen'});}
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    assert.match(bytes.toString('latin1'),/\/Type\s*\/Page\b/);
    if (executablePath) {
      const response=await owner.request.get(origin+'/audit-report.pdf');
      assert.equal(response.status(),200);
      assert.equal(response.headers()['content-type'],'application/pdf');
      assert.deepEqual(await response.body(),bytes);
      return 'CSV·XLSX 한글 본문, 인쇄 DOM에서 PDF 저장과 재다운로드 바이트 일치';
    }
    const read=await owner.newPage();
    try {
      const response=await read.goto(origin+'/audit-report.pdf');
      assert.equal(response.status(),200);
      assert.equal(response.headers()['content-type'],'application/pdf');
      const viewer=await read.evaluate(()=>({
        location:location.href,
        type:document.contentType,
        plugins:[...document.querySelectorAll('embed,iframe,pdf-viewer')].map(el=>el.outerHTML),
      }));
      assert.ok(viewer.type==='application/pdf'||viewer.plugins.some(markup=>/pdf|mhjfbmdgcfjbbpaeojofohoefgiehjai/i.test(markup)),
        JSON.stringify(viewer));
      // PDFium paints outside the document DOM. Give the native viewer time to rasterize the first page.
      await read.waitForTimeout(1000);
      await read.screenshot({path:join(output,'pdf-open.png')});
    } finally { await read.close(); }
    return '실제 CSV·XLSX 바이트의 한글 본문, 인쇄용 DOM에서 PDF 저장 및 Chrome PDF 문서 열기';
  });

  await audit('아이디어 칸반·목록·검색·수정·이력',async()=>{
    await navigate('/ideas','개발 아이디어 보관함');
    const board=page.locator('.idea-board');
    await board.waitFor();
    assert.equal(await board.locator('.idea-lane').count(),6);
    const form=page.locator('[data-form="idea-filter"]');
    await form.locator('[name="type"]').selectOption('combination');
    await form.getByRole('button',{name:'검색'}).click();
    await board.getByRole('heading',{name:'이벤트와 추적 수집기 연동'}).waitFor();
    await board.locator('.idea-card').nth(1).waitFor({state:'detached'});
    assert.equal(await board.locator('.idea-card').count(),1);
    await page.locator('[data-action="idea-layout"][data-value="list"]').click();
    const list=page.locator('.idea-list');
    await list.waitFor();
    await click('edit-idea',list);
    await saveForm('idea',{title:'합성 아이디어 상태 전환',status:'candidate'});
    await list.getByRole('heading',{name:'합성 아이디어 상태 전환'}).waitFor();
    await click('idea-history',list);
    await dialog.getByRole('heading',{name:'아이디어 변경 이력'}).waitFor();
    assert.ok(await dialog.locator('details').count()>=2);
    await click('close',dialog);
    await click('new-idea');
    await saveForm('idea',{title:'합성 새 아이디어',type:'development',body:'등록 시나리오'});
    await click('idea-clear');
    await list.getByRole('heading',{name:'합성 새 아이디어',exact:true}).waitFor();
    return '칸반 여섯 상태, 분류 검색, 목록 전환, 수정 기록 및 신규 등록';
  });

  await audit('관리자 대시보드·등록 수정·오류·테마',async()=>{
    await navigate('/dashboard','통합 대시보드');
    const metrics=page.locator('.metrics .metric');
    assert.equal(await metrics.count(),7);
    await page.locator('[data-action="chart-days"][data-value="30"]').click();
    await page.waitForFunction(()=>document.querySelector('[data-action="chart-days"][data-value="30"]')?.getAttribute('aria-pressed')==='true');
    await click('create');
    await click('new-project',dialog);
    const form=dialog.locator('[data-form="project"]');
    const rejected=page.waitForResponse(reply=>reply.url().endsWith('/api/write')&&reply.request().method()==='POST');
    await bodyOf(form,{repo:'invalid repo'});
    await form.getByRole('button',{name:'저장'}).click();
    assert.equal((await rejected).status(),400);
    await form.locator('[data-error]').filter({hasText:/저장소/}).waitFor();
    await saveForm('project',{repo:'radar-local-fixtures/qa-audit-project',summary:'합성 신규 등록',watched:true});
    await page.getByRole('heading',{name:'radar-local-fixtures/qa-audit-project',exact:true}).waitFor();
    await click('edit-project');
    const detailUrl=page.url();
    const historyLength=await page.evaluate(()=>window.history.length);
    const detailApi=new URL('/api'+new URL(detailUrl).pathname,detailUrl).href;
    const [updated]=await Promise.all([
      page.waitForResponse(reply=>reply.url()===detailApi&&reply.request().method()==='GET'),
      saveForm('project',{summary:'합성 수정 확인'}),
    ]);
    assert.equal((await updated.json()).project.summary,'합성 수정 확인');
    await page.locator('#content .page-head').getByText('합성 수정 확인',{exact:true}).waitFor();
    assert.equal(page.url(),detailUrl);
    assert.equal(await page.evaluate(()=>window.history.length),historyLength);
    await click('new-relation');
    await saveForm('relation',{to:repoAt(0),title:'합성 결합 등록',body:'합성 데이터 전달'});
    await page.getByText('합성 결합 등록',{exact:true}).first().waitFor();
    const theme=await page.locator('html').getAttribute('data-theme');
    await page.locator('#theme').click();
    await page.waitForFunction(previous=>document.documentElement.dataset.theme!==previous,theme);
    await page.reload();
    assert.notEqual(await page.locator('html').getAttribute('data-theme'),theme);
    return '운영자 집계·월간 차트, 잘못된 입력 표시, 프로젝트 등록·수정·결합 및 테마 유지';
  });

  await audit('소유자 DB 관리·테이블 집계·백업 다운로드',async()=>{
    await navigate('/operations','자동화 운영 현황');
    await page.locator('.workspace-rail').getByRole('link',{name:'DB 관리'}).click();
    await page.getByRole('heading',{name:'DB 관리',exact:true}).waitFor();
    await page.getByRole('heading',{name:'백업 대상 테이블'}).waitFor();
    assert.equal(await page.locator('main tbody tr').count(),13);
    assert.equal(await page.getByRole('button',{name:'복구',exact:true}).count(),0);
    await page.screenshot({path:join(output,'owner-database.png')});
    const path=await download(()=>page.getByRole('link',{name:'전체 백업 다운로드'}).click(),'opensource-radar-backup-synthetic.json');
    const data=JSON.parse(await readFile(path,'utf8'));
    assert.equal(data.format,'opensource-radar-backup');
    assert.equal(Object.keys(data.tables).length,13);
    assert.equal((await visitor.request.get(origin+'/database')).status(),403);
    assert.equal((await visitor.request.get(origin+'/api/database')).status(),403);
    assert.equal((await anonymous.request.get(origin+'/api/database')).status(),403);
    return '소유자 화면, 13개 테이블, 전체 백업 다운로드 및 비소유자 차단';
  });

  await audit('자동화 현황·합성 백업·빈 DB 복구',async()=>{
    await navigate('/operations','자동화 운영 현황');
    await page.getByText('합성 예약 누락',{exact:true}).first().waitFor();
    await page.getByText('예약 실행 ID qa-scheduler',{exact:true}).first().waitFor();
    await page.getByText(/8,000,000바이트/).first().waitFor();
    await click('restore');
    const largeFileForm=dialog.locator('[data-form="restore"]');
    await largeFileForm.locator('[name="backup"]').setInputFiles({
      name:'oversize.json',mimeType:'application/json',buffer:Buffer.alloc(8000001,32),
    });
    let sentOversize=false;
    const countOversize=request=>{if(request.url().endsWith('/api/restore'))sentOversize=true;};
    page.on('request',countOversize);
    try {
      await largeFileForm.getByRole('button',{name:'저장',exact:true}).click();
      await largeFileForm.locator('[data-error]').filter({hasText:'8,000,000바이트'}).waitFor();
      assert.equal(sentOversize,false);
      await page.screenshot({path:join(output,'backup-limit.png')});
    } finally {page.off('request',countOversize);}
    await click('close',dialog);
    const backupPath=await download(()=>page.getByRole('link',{name:'데이터 백업'}).click(),'synthetic-backup.json');
    const backup=JSON.parse(await readFile(backupPath,'utf8'));
    assert.equal(backup.format,'opensource-radar-backup');
    assert.equal(backup.tables.projects.length,7);
    async function restoreAt(base) {
      await page.goto(base+'/operations');
      await click('restore');
      const form=dialog.locator('[data-form="restore"]');
      await form.locator('[name="backup"]').setInputFiles(backupPath);
      const pending=page.waitForResponse(reply=>reply.url().endsWith('/api/restore')&&reply.request().method()==='POST');
      await form.getByRole('button',{name:'저장',exact:true}).click();
      return pending;
    }
    assert.equal((await restoreAt(origin)).status(),409);
    await dialog.locator('[data-error]').filter({hasText:'초기 저장소'}).waitFor();
    assert.equal((await restoreAt(emptyOrigin)).status(),200);
    await dialog.waitFor({state:'hidden'});
    await page.getByText('합성 예약 누락',{exact:true}).first().waitFor();
    const restored=await (await owner.request.get(emptyOrigin+'/api/backup')).json();
    assert.equal(restored.checksum,backup.checksum);
    const integration=page.waitForEvent('popup');
    await page.getByRole('link',{name:'연동 안내'}).click();
    const guide=await integration;
    try {await guide.locator('body').getByText(/radar_write/).first().waitFor();} finally {await guide.close();}
    return '합성 실행·게시 식별, 다운로드, 비어 있지 않은 DB 복구 거부, 빈 DB 복구와 체크섬 일치';
  });

  await audit('익명·비소유자 차단과 로컬 MCP 계약',async()=>{
    const denied=['/api/backup','/api/dashboard','/api/runs','/api/state','/api/status','/integration.md','/api/projects?view=watchlist'];
    for (const path of denied) assert.equal((await visitor.request.get(origin+path)).status(),403,path);
    for (const path of ['/api/write','/api/restore']) assert.equal((await visitor.request.post(origin+path,{data:{}})).status(),403,path);
    for (const path of ['/dashboard','/operations','/watchlist']) {
      assert.equal((await visitor.request.get(origin+path)).status(),403,path);
      const guest=await anonymous.request.get(origin+path,{maxRedirects:0});
      assert.equal(guest.status(),302);
      assert.match(guest.headers().location,/^\/signin-with-chatgpt/);
    }
    const guestPage=await anonymous.newPage();
    try {
      await guestPage.goto(origin+projectPath);
      await guestPage.getByRole('heading',{name:repoAt(0),exact:true}).waitFor();
      assert.equal(await guestPage.locator('[data-action="edit-project"]').count(),0);
      assert.equal(await guestPage.locator('[data-action="toggle-watch"]').count(),0);
    } finally {await guestPage.close();}
    async function mcp(context,method,params={}) {
      const response=await context.request.post(origin+'/mcp',{data:{jsonrpc:'2.0',id:1,method,params}});
      assert.equal(response.status(),200);
      return (await response.json()).result;
    }
    assert.deepEqual((await mcp(owner,'tools/list')).tools.map(tool=>tool.name),['radar_status','radar_write','radar_read']);
    const call=(context,name,args={})=>mcp(context,'tools/call',{name,arguments:args});
    assert.equal((await call(visitor,'radar_status')).isError,true);
    const first=JSON.parse((await call(owner,'radar_status')).content[0].text);
    const details={schemaVersion:1,requestId:'qa-mcp-repeat',runs:[{id:'qa-mcp-error',status:'error',at:ago(1),message:'MCP 재시도 검증'}]};
    const before=await call(owner,'radar_write',details);
    assert.equal(before.isError,false);
    const after=await call(owner,'radar_write',details);
    assert.equal(after.isError,false);
    const rows=await (await owner.request.get(origin+'/api/runs')).json();
    assert.equal(rows.runs.items.filter(run=>run.id==='qa-mcp-error').length,1);
    assert.equal(first.projects,7);
    const receiptArgs={resource:'receipt',requestId:details.requestId,runIds:['qa-mcp-error'],reportIds:[]};
    const receipt=await call(owner,'radar_read',receiptArgs);
    assert.equal(receipt.isError,false);
    const saved=JSON.parse(receipt.content[0].text);
    assert.ok(saved.committedAt);
    assert.equal(saved.runs[0].found,true);
    assert.equal((await call(visitor,'radar_read',receiptArgs)).isError,true);

    return '브라우저 익명/권한과 REST 차단, MCP 목록·조회·동일 요청 중복 방지';
  });

  await audit('검색 응답 역전, 탐색 취소와 장면 이탈',async()=>{
    await navigate('/search','통합 검색');
    const match=url=>url.pathname==='/api/projects'&&url.searchParams.get('q')==='phase75-first';
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    await page.route(match,async route=>{
      await gate;
      await route.continue();
    },{times:1});
    async function search(term) {
      await page.locator('#quick').fill(term);
      await page.locator('#quick').press('Enter');
    }
    try {
      const intercepted=page.waitForRequest(request=>match(new URL(request.url())));
      await search('phase75-first');
      await intercepted;
      await search(repoAt(0));
      await page.locator('#content tbody').getByText(repoAt(0),{exact:true}).waitFor();
      const stale=page.waitForResponse(reply=>match(new URL(reply.url())));
      release();
      await (await stale).finished();
      assert.equal(await page.locator('#quick').inputValue(),repoAt(0));
      await page.locator('#content tbody').getByText(repoAt(0),{exact:true}).waitFor();
    } finally {release();await page.unroute(match);}

    await page.goto(origin+'/#discovery');
    await page.locator('.lab-table').waitFor();
    const blocked=url=>url.pathname==='/api/projects'&&url.searchParams.get('q')==='phase75-first';
    let finish;
    const hold=new Promise(resolve=>{finish=resolve;});
    const failRequest=page.waitForEvent('requestfailed',{predicate:r=>blocked(new URL(r.url()))}).catch(error=>error);
    await page.route(blocked,async route=>{
      await hold;
      await route.abort().catch(()=>{});
    },{times:1});
    try {
      const input=page.locator('.lab-search [name="q"]');
      const pending=page.waitForRequest(request=>blocked(new URL(request.url())));
      await input.fill('phase75-first');
      await input.press('Enter');
      await pending;
      await input.fill(repoAt(0));
      await input.press('Enter');
      await page.locator('.lab-table tbody').getByText(repoAt(0),{exact:true}).waitFor();
      const cancelled=await failRequest;
      assert.ok(!(cancelled instanceof Error));
      assert.match(cancelled.failure().errorText,/ERR_ABORTED/);
    } finally {finish();await page.unroute(blocked);}

    await page.goto(origin+'/');
    await page.locator('[data-intro-start]').click();
    await page.locator('[data-intro-piece="0"]').press('Enter');
    await page.locator('[data-intro-fit]').click();
    await page.locator('.phase64-dots .is-fitted').first().waitFor();
    await page.locator('.phase64-actions a').click();
    await page.locator('#intro').waitFor({state:'hidden'});
    await page.locator('.workspace-rail .rail-brand').click();
    await page.locator('#intro canvas').waitFor();
    assert.equal(await page.locator('.phase64-dots .is-fitted').count(),1);
    assert.equal(await page.locator('#intro canvas').count(),1);
    return '이전 응답 무시, 탐색 검색 요청 취소, 인트로 이탈 후 조립 상태 보존';
  });

  await audit('연구 둘째 페이지 장애와 부분 자료 복구',async()=>{
    const relations=url=>url.pathname==='/api/relations'&&url.searchParams.get('view')==='research';
    const inject=async route=>{
      const url=new URL(route.request().url());
      if(url.searchParams.get('relationPage')==='2') return route.fulfill({status:503,json:{error:'격리 검수'}});
      const response=await route.fetch();
      return route.fulfill({response,json:{...await response.json(),hasNext:true}});
    };
    await page.route(relations,inject);
    try {
      await page.goto(origin+'/#research');
      await page.locator('[data-research-partial-retry]').waitFor();
      await page.locator('.lab-canvas[data-lab-drawn]').waitFor();
    } finally {await page.unroute(relations,inject);}
    await page.locator('[data-research-partial-retry]').click();
    await page.locator('[data-research-partial-retry]').waitFor({state:'hidden'});
    await page.waitForFunction(()=>!document.querySelector('#research .lab-status')?.textContent.includes('일부 자료'));
    return '후속 페이지 오류 시 첫 관계 유지, 재시도 복구';
  });

  await audit('없는 프로젝트와 일시 오류 재시도',async()=>{
    await navigate('/projects/radar-audit-missing','자료를 불러올 수 없습니다.');
    await page.getByRole('heading',{name:'요청 결과',exact:true}).waitFor();
    await click('reload');
    await page.getByRole('heading',{name:'자료를 불러올 수 없습니다.',exact:true}).waitFor();
    const route=new URL(origin+'/api/projects');
    await page.route(url=>url.pathname===route.pathname&&url.origin===route.origin,
      intercepted=>intercepted.fulfill({status:503,json:{error:'합성 일시 오류'}}),{times:1});
    await navigate('/search','자료를 불러올 수 없습니다.');
    await page.getByText('합성 일시 오류',{exact:true}).waitFor();
    await click('reload');
    await page.getByRole('heading',{name:'통합 검색',exact:true}).waitFor();
    assert.ok(await page.locator('main tbody tr').count());
    return '없는 상세의 오류 메시지, 테스트용 503 표시와 재시도 후 데이터 렌더링';
  });
} finally {
  const video=page.video();
  await writeFile(join(output,'results.json'),JSON.stringify(results,null,2));
  await Promise.all([owner.close(),visitor.close(),anonymous.close()]);
  if (video) {
    await video.saveAs(join(output,'functional-interactions.webm'));
    await video.delete();
  }
  await browser.close();
  for (const close of ports) await close();
}
assert.ok(results.cases.every(result=>result.passed)&&!results.browserErrors.length,'Audit failures are recorded in results.json');
