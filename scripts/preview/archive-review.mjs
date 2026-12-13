import assert from "node:assert/strict";
import {archiveRepo,archiveTerm,archiveReportTerm,archiveIdeaTerm,archiveSize} from "./archive-fixture.mjs";

export async function verifyArchive(page, base, {large=false}={}) {
  const requests=[];
  const record=request=>{
    const url=new URL(request.url());
    if(url.searchParams.get("view")==="archive") requests.push(url);
  };
  page.on("request",record);
  const workspace=page.locator("#workspace");
  const counter=workspace.locator("[data-archive-status]");
  const query=workspace.locator(".archive-search [name=q]");
  const filters=workspace.locator(".archive-search");
  const picker=filters.locator(".archive-project-picker");
  const pager=workspace.getByRole("navigation",{name:"연구 자료 페이지"});
  const count=text=>counter.getByText(text,{exact:false}).waitFor();
  const tab=name=>workspace.locator(`[data-archive-tab="${name}"]`).click();
  const cards=workspace.locator(".phase-file:visible");
  const reportIds=()=>cards.evaluateAll(items=>items.map(item=>item.getAttribute("href")));
  const ideaTitles=()=>workspace.locator(".archive-result:visible h4").allTextContents();
  const search=async (text,summary)=>{await query.fill(text);await count(summary);};
  async function selectProject(text,repo) {
    await picker.locator("summary").click();
    await picker.locator("[data-project-query]").fill(text);
    await picker.getByRole("button",{name:repo,exact:true}).click();
  }
  try {
    await page.goto(base+"/#workspace");
    await count(`보고서 ${large?archiveSize+3:3}건 중 3건 표시`);
    await count(`아이디어 ${large?archiveSize+3:3}건 중 3건 표시`);
    assert.equal(requests.some(url=>url.pathname==="/api/projects"),false,"The picker waits until opened");
    await tab("reports");
    if (!large) {
      const endpoint=base+"/api/reports?view=archive&limit=1";
      const firstPage=await (await page.request.get(endpoint)).json();
      const secondPage=await (await page.request.get(endpoint+"&page=2&"+new URLSearchParams({
        snapshot:firstPage.snapshot,cursor:firstPage.nextCursor,
      }))).json();
      assert.equal(secondPage.total,firstPage.total);
      assert.notEqual(secondPage.items[0].id,firstPage.items[0].id);
      await search("후속 검증 항목","보고서 3건 중 3건 표시");
      await selectProject("time-series","radar-local-fixtures/time-series");
      await count("보고서 1건 중 1건 표시");
      assert.deepEqual(await reportIds(),["/reports/radar-local-report-2"]);
      await cards.first().click();
      await page.getByRole("heading",{name:"상세 보고서",exact:true}).waitFor();
      await page.goBack();
      await count("보고서 1건 중 1건 표시");
      assert.equal(await query.inputValue(),"후속 검증 항목");
      assert.match(await picker.locator("summary").innerText(),/time-series/);
      return;
    }

    await search(archiveTerm,`보고서 ${archiveSize}건 중 12건 표시`);
    const first=await reportIds();
    await pager.getByRole("button",{name:"다음"}).click();
    await pager.getByText("2 / 3쪽").waitFor();
    const second=await reportIds();
    const link=cards.nth(7);
    await link.scrollIntoViewIfNeeded();
    const before=await workspace.evaluate(element=>element.scrollTop);
    await link.click();
    await page.getByRole("heading",{name:"상세 보고서",exact:true}).waitFor();
    await page.locator('.workspace-rail [data-section="workspace"]').click();
    await count("최근 자료 요약");
    assert.equal(await query.inputValue(),"");
    await page.goBack();
    await page.getByRole("heading",{name:"상세 보고서",exact:true}).waitFor();
    await page.goBack();
    await pager.getByText("2 / 3쪽").waitFor();
    await page.locator('body:not([data-scene-transition])').waitFor();
    assert.equal(await query.inputValue(),archiveTerm);
    assert.deepEqual(await reportIds(),second);
    assert.ok(Math.abs(await workspace.evaluate(element=>element.scrollTop)-before)<3,"Scroll position restored after the report");
    await pager.getByRole("button",{name:"다음"}).click();
    await pager.getByText("3 / 3쪽").waitFor();
    await count(`보고서 ${archiveSize}건 중 5건 표시`);
    assert.equal(new Set([...first,...second,...await reportIds()]).size,archiveSize);

    await search(archiveReportTerm,"보고서 1건 중 1건 표시");
    assert.deepEqual(await reportIds(),["/reports/archive-report-27"]);
    await picker.locator("summary").click();
    const projectPager=picker.locator("[data-project-pagination]");
    await projectPager.getByRole("button",{name:"다음 프로젝트"}).click();
    await picker.getByRole("button",{name:archiveRepo,exact:true}).click();
    await filters.locator("[name=period]").selectOption("30");
    await count("보고서 1건 중 1건 표시");
    await filters.locator("[name=period]").selectOption("7");
    await count("보고서 0건 중 0건 표시");
    await filters.locator("[name=period]").selectOption("30");
    await count("보고서 1건 중 1건 표시");

    let started, release, finished;
    const inFlight=new Promise(resolve=>{started=resolve;});
    const delay=new Promise(resolve=>{release=resolve;});
    const delivered=new Promise(resolve=>{finished=resolve;});
    await page.route(url=>url.pathname==="/api/reports"&&url.searchParams.get("q")===archiveTerm,async route=>{
      started();
      await delay;
      await route.continue().catch(()=>{});
      finished();
    },{times:1});
    try {
      await query.fill(archiveTerm);
      await inFlight;
      await search("없는검수검색어","보고서 0건 중 0건 표시");
    } finally {release();}
    await delivered;
    assert.equal(await cards.count(),0);
    await page.route(url=>url.pathname==="/api/reports"&&url.searchParams.get("q")===archiveReportTerm,
      route=>route.fulfill({status:503,body:"Isolated unavailable response"}),{times:1});
    await search(archiveReportTerm,"보고서 조회 실패");
    await workspace.getByRole("button",{name:"다시 시도",exact:true}).click();
    await count("보고서 1건 중 1건 표시");

    await tab("ideas");
    await search(archiveIdeaTerm,"아이디어 1건 중 1건 표시");
    await filters.locator("[name=status]").selectOption("hold");
    await count("아이디어 상태 보류");
    await count("아이디어 1건 중 1건 표시");
    await tab("active");
    await count("아이디어 0건 중 0건 표시");
    assert.equal(await filters.locator("[name=status]").inputValue(),"");
    await search(archiveTerm,"아이디어 5건 중 5건 표시");
    await tab("ideas");
    await selectProject("z-archive-older",archiveRepo);
    await picker.locator("summary").click();
    await picker.getByRole("button",{name:"전체 프로젝트",exact:true}).click();
    await filters.locator("[name=period]").selectOption("");
    await count(`아이디어 ${archiveSize}건 중 12건 표시`);
    const titles=await ideaTitles();
    await pager.getByRole("button",{name:"다음"}).click();
    await pager.getByText("2 / 3쪽").waitFor();
    const secondIdeas=await ideaTitles();
    await pager.getByRole("button",{name:"다음"}).click();
    await count(`아이디어 ${archiveSize}건 중 5건 표시`);
    assert.equal(new Set([...titles,...secondIdeas,...await ideaTitles()]).size,archiveSize);
    await page.route(url=>url.pathname==="/api/ideas"&&url.searchParams.has("snapshot"),
      route=>route.fulfill({json:{stale:true}}),{times:1});
    await pager.getByRole("button",{name:"이전"}).click();
    await count("아이디어 검색 갱신 필요");
    assert.equal(await workspace.locator(".archive-result:visible").count(),0);
    await pager.getByRole("button",{name:"검색 갱신"}).click();
    await pager.getByText("1 / 3쪽").waitFor();
    assert.equal(await query.inputValue(),archiveTerm);
    assert.ok(requests.every(url=>Number(url.searchParams.get("limit"))<=12));
  } finally {page.off("request",record);}
}
