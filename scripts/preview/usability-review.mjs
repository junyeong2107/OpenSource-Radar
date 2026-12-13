import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function verifyUsability(page, base, captureDir) {
  async function capture(name) {
    if (!captureDir) return;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path:join(captureDir,`usability-${name}.png`)});
  }
  const heading = name => page.getByRole('heading',{name,exact:true});

  await page.goto(base+'/#discovery');
  const guide = page.locator('.lab-classification-guide');
  await page.locator('[data-lab-view=priority]').click();
  await guide.getByText('최우선 검토로 지정된 프로젝트',{exact:false}).waitFor();
  await page.locator('.lab-status').getByText('추천·유망 · 2개').waitFor();
  await page.locator('[data-lab-view=underrated]').click();
  await guide.getByText('최근 갱신순',{exact:false}).waitFor();
  await page.locator('.lab-status').getByText('저평가 · 3개').waitFor();
  await capture('discovery');
  await page.locator('.lab-evaluation-link').first().click();
  await page.getByText('저평가 지정',{exact:true}).waitFor();
  await page.locator('#content dt').getByText('평가 근거',{exact:true}).waitFor();

  await page.goto(base+'/#workspace');
  const archive=page.locator('[data-archive-status]');
  const archiveForm=page.locator('.archive-search');
  await archive.getByText('아이디어 3건',{exact:false}).waitFor();
  const status=archiveForm.locator('[name=status]');
  await status.selectOption('hold');
  await archive.getByText('아이디어 상태 보류',{exact:false}).waitFor();
  await page.locator('[data-archive-tab=active]').click();
  await archive.getByText('검토 중·개발 후보·개발 중',{exact:false}).waitFor();
  assert.equal(await status.inputValue(),'');
  assert.deepEqual(await status.locator('option').evaluateAll(options=>options.map(option=>option.value)),['','review','candidate','building']);
  await status.selectOption('building');
  await archive.getByText('아이디어 상태 개발 중',{exact:false}).waitFor();
  await page.locator('[data-archive-tab=reports]').click();
  assert.equal(await status.isDisabled(),true);
  assert.equal(await status.locator('option:checked').innerText(),'상태 미적용');
  await archiveForm.locator('[name=q]').fill('스키마');
  await archive.getByText('보고서 1건',{exact:false}).waitFor();
  await archive.getByText('검색어 ‘스키마’',{exact:false}).waitFor();
  await capture('workspace');
  await page.locator('[data-archive-tab=ideas]').click();
  assert.equal(await status.inputValue(),'building');

  await page.goto(base+'/reports?type=daily&reportFrom=2026-12-06&reportTo=2026-12-07&q='+encodeURIComponent('스키마'));
  await page.locator('[data-action=export-reports]').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('2026-12-06 ~ 2026-12-07',{exact:true}).waitFor();
  await dialog.getByText('일간',{exact:true}).waitFor();
  await dialog.getByText('스키마',{exact:true}).waitFor();
  await dialog.getByText('1건',{exact:true}).waitFor();
  await capture('reports');
  const finished=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'CSV',exact:true}).click();
  const csv=await readFile(await (await finished).path(),'utf8');
  assert.match(csv,/radar-local-report-2/);
  assert.doesNotMatch(csv,/radar-local-report-[13]/);
  await dialog.getByRole('button',{name:'닫기',exact:true}).click();
  await page.locator('[data-action=report-type][data-value=weekly]').click();
  await page.getByText('등록된 자료가 없습니다.',{exact:true}).waitFor();
  await page.locator('[data-action=export-reports]').click();
  await dialog.getByText('0건 · 내보낼 자료 없음',{exact:true}).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'CSV',exact:true}).isDisabled(),true);

  await page.goto(base+'/ideas');
  const type=page.getByLabel('연구 유형');
  assert.equal(await type.locator('option:checked').innerText(),'전체 유형');
  assert.equal(await page.getByRole('button',{name:'전체 상태',exact:true}).getAttribute('aria-pressed'),'true');
  await type.selectOption('combination');
  await page.locator('form[data-form=idea-filter]').getByRole('button',{name:'검색',exact:true}).click();
  await page.locator('.idea-applied').getByText('유형 · 결합 / 상태 · 전체 상태',{exact:true}).waitFor();
  await page.getByRole('button',{name:'검토 대기',exact:true}).click();
  await page.locator('.idea-applied').getByText('유형 · 결합 / 상태 · 검토 대기',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'검토 대기',exact:true}).getAttribute('aria-pressed'),'true');
  await capture('ideas');

  await page.goto(base+'/search?q=event-stream&language=TypeScript');
  const conditions=page.getByRole('group',{name:'적용된 검색 조건'});
  await conditions.getByRole('button',{name:'검색어 · event-stream 해제'}).waitFor();
  const form=page.locator('form[data-form=filters]');
  assert.equal(await form.isVisible(),false);
  await page.getByText('조건 선택',{exact:true}).click();
  assert.equal(await form.isVisible(),true);
  await page.getByText('조건 선택',{exact:true}).click();
  await heading('프로젝트 1개').waitFor();
  await capture('search');
  await conditions.getByRole('button',{name:'언어 · TypeScript 해제'}).click();
  await page.waitForURL(url=>url.searchParams.get('q')==='event-stream'&&!url.searchParams.has('language'));
  await conditions.getByRole('button',{name:'언어 · TypeScript 해제'}).waitFor({state:'detached'});
  await conditions.getByRole('button',{name:'전체 초기화'}).click();
  await page.waitForURL(url=>url.pathname==='/search'&&!url.search);
  await heading('프로젝트 6개').waitFor();
  assert.equal(await conditions.count(),0);
  return {discovery:true,archive:true,reportExport:true,ideas:true,search:true};
}
