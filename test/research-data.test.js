import test from "node:test";
import assert from "node:assert/strict";
import {buildGraph, GRAPH_TYPES, loadResearch, loadResearchDetails, matchesRelation, relationEndpoints} from "../public/phase64-research-data.js";

const first = {id:"a",repo:"test-qa/source",category:"데이터",coreTechnologies:"SQLite",verification:"실험 기록",developmentPlan:"후속 제안"};
const second = {id:"b",repo:"test-qa/target",coreTechnologies:"SQLite",applications:"임베디드 인덱스"};
const projects = new Map([[first.id,first],[second.id,second]]);
const directed = {from:"a",to:"b",sourceId:"b",targetId:"a",directionKnown:true,title:"검색 연구",body:"등록한 비교 제안"};
const undocumented = {from:"a",to:"b",directionKnown:false,title:"기록 없는 방향"};

test("연구 다이어그램은 유형별 위치와 근거를 구분하고 저장 방향만 표시한다", () => {
  assert.deepEqual(relationEndpoints(directed),["b","a"]);
  assert.deepEqual(relationEndpoints({...directed,targetId:"other"}),["a","b"]);
  const layouts = new Set();
  for (const type of Object.keys(GRAPH_TYPES)) {
    const model = buildGraph(type,directed,projects);
    layouts.add(model.nodes.map(node => node.id).join(","));
    assert.equal(new Set(model.nodes.map(node=>`${node.column},${node.row}`)).size,model.nodes.length);
    const ids = new Set(model.nodes.map(node=>node.id));
    assert.ok(model.edges.every(edge=>ids.has(edge.from) && ids.has(edge.to)));
    assert.ok(buildGraph(type,undocumented,projects).edges.every(edge=>!edge.directed));
  }
  assert.equal(layouts.size,4);
  const graph = buildGraph("relationships",directed,projects);
  assert.ok(graph.edges.some(edge=>edge.directed));
  assert.ok(graph.nodes.some(node=>node.id==="common" && node.detail.includes("SQLite")));
  assert.equal(buildGraph("combination",directed,projects).nodes.find(node=>node.id==="relation").status,"proposed");
  assert.equal(matchesRelation(directed,projects,{query:"ＳＱＬｉｔｅ",category:"데이터",kind:"application",evidence:"recorded"}),true);
  assert.equal(matchesRelation(directed,projects,{kind:"dependency"}),false);
});

test("전체 연구 목록의 다음 페이지를 수집하고 연결된 보고서와 아이디어만 반환한다", async () => {
  const fetcher = async path => {
    const url = new URL(path,"https://radar.test");
    if (url.pathname === "/api/relations") {
      const firstPage = url.searchParams.get("relationPage") === "1";
      return Response.json({page:firstPage?1:2,hasNext:firstPage,items:[firstPage?directed:undocumented],projects:[first,second]});
    }
    if (url.pathname === "/api/projects") return Response.json({items:[first,second],hasNext:false});
    if (url.pathname === "/api/ideas") return Response.json({items:[{id:"yes",projectIds:["b"]},{id:"no",projectIds:["c"]}],hasNext:false});
    const id = url.pathname.split("/").at(-1);
    return Response.json({project:projects.get(id), reports:[{id:"linked"}],pages:{reports:{hasNext:false}}});
  };
  const result = await loadResearch({fetcher});
  assert.equal(result.complete,true);
  assert.equal(result.relations.length,2);
  const details = await loadResearchDetails(directed,{fetcher});
  assert.deepEqual(details.reports.map(report=>report.id),["linked"]);
  assert.deepEqual(details.ideas.map(idea=>idea.id),["yes"]);
  assert.deepEqual(details.warnings,[]);
});
