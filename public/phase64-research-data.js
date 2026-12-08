export const GRAPH_TYPES = {
  flow:"연구 흐름도", relationships:"기술 관계도", combination:"기술 결합도", application:"기술 응용 및 검증도",
};
export const RELATION_KINDS = {relation:"결합 기록", common:"동일 표기 기술", application:"응용 기록", plan:"개발 계획"};
export const EVIDENCE_STATES = {recorded:"검증 근거 기록 있음", unknown:"검증 근거 기록 없음"};
const followUpStatuses = {pending:"검토 대기", review:"검토 중", candidate:"개발 후보", building:"개발 중", hold:"보류", excluded:"제외"};
const comparisonFields = {coreTechnologies:"핵심 기술", algorithms:"알고리즘", modules:"모듈", language:"언어", license:"라이선스"};
const fitFields = {modules:"재사용 모듈", libraries:"라이브러리", codeStructure:"코드 구조", algorithms:"알고리즘"};
const constraintFields = {difficulty:"난이도 기록", security:"보안 기록", performance:"성능 기록", license:"라이선스", businessRisk:"리스크 기록"};
const applicationFields = {applications:"응용 분야", crossDomain:"교차 분야 적용", algorithmReuse:"알고리즘 재사용", featureExpansion:"기능 확장", optimization:"최적화", serviceImprovement:"서비스 개선", productRedesign:"제품 재설계", koreanMarket:"국내 적용 검토"};

const text = value => typeof value === "string" ? value.trim() : "";
const normalize = value => text(value).normalize("NFKC").toLowerCase();
const lines = values => values.filter(Boolean).join("\n\n");
const route = (type,id) => `/${type}/${encodeURIComponent(id)}`;
function markFirst(name) {
  const timeline=globalThis.performance;
  if (!timeline?.getEntriesByName(name,'mark').length) timeline?.mark(name);
}
const projectKinds = {
  common: ([a,b]) => Object.keys(comparisonFields).some(field => text(a[field]) && normalize(a[field]) === normalize(b[field])),
  application: projects => projects.some(project => Object.keys(applicationFields).some(field => text(project[field]))),
  plan: projects => projects.some(project => text(project.developmentPlan)),
};
const hasEvidence = projects => projects.some(project => text(project.verification));

export function relationKey(relation) {
  return JSON.stringify([relation.from, relation.to, relation.title]);
}

export function relationEndpoints(relation) {
  const members = [relation.from, relation.to];
  return relation.directionKnown && relation.sourceId !== relation.targetId &&
    members.includes(relation.sourceId) && members.includes(relation.targetId)
    ? [relation.sourceId, relation.targetId] : members;
}

function hasDirection(relation) {
  const [source,target] = relationEndpoints(relation);
  return relation.directionKnown === true && relation.sourceId === source && relation.targetId === target && source !== target;
}

function comparison(projects) {
  const common = [], different = [];
  const [a,b] = projects;
  for (const [field,label] of Object.entries(comparisonFields)) {
    const left = text(a[field]), right = text(b[field]);
    if (!left || !right) continue;
    if (normalize(left) === normalize(right)) common.push(`${label} · ${left}`);
    else different.push(`${label}\n${a.repo} · ${left}\n${b.repo} · ${right}`);
  }
  return {common,different};
}

function projectFields(projects, fields) {
  return lines(projects.map(project => {
    const values = Object.entries(fields).flatMap(([key,label]) => text(project[key]) ? [`${label} · ${text(project[key])}`] : []);
    return values.length ? `${project.repo}\n${values.join("\n")}` : "";
  }));
}

export function relationMetadata(relation, projects) {
  const repositories = relationEndpoints(relation).map(id => projects.get(id) ?? {id, repo:id});
  const kinds = ["relation"];
  for (const [kind,matches] of Object.entries(projectKinds)) if (matches(repositories)) kinds.push(kind);
  const evidence = hasEvidence(repositories) ? "recorded" : "unknown";
  return {repositories, kinds, evidence, categories:[...new Set(repositories.map(project => text(project.category)).filter(Boolean))]};
}

export function matchesRelation(relation, projects, {query="",category="",kind="",evidence=""}={}) {
  const term = normalize(query);
  if (!term && !category && (!kind || kind==="relation") && !evidence) return true;
  const repositories = relationEndpoints(relation).map(id => projects.get(id) ?? {id, repo:id});
  if (category && !repositories.some(project => text(project.category)===category)) return false;
  if (kind && kind!=="relation" && (!Object.hasOwn(projectKinds,kind) || !projectKinds[kind](repositories))) return false;
  if (evidence && evidence!==(hasEvidence(repositories)?"recorded":"unknown")) return false;
  if (!term) return true;
  const contains = value => normalize(value).includes(term);
  return contains(relation.title) || contains(relation.body) ||
    repositories.some(project => Object.values(project).some(contains));
}

async function json(fetcher, path, signal) {
  const response = await fetcher(path, {signal});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function paginate(fetcher, path, key, signal, receive) {
  const join = path.includes("?") ? "&" : "?";
  for (let page = 1; ; page++) {
    const result = await json(fetcher, `${path}${join}limit=50&${key}=${page}`, signal);
    await receive(result);
    if (!result.hasNext) break;
  }
}

export async function loadResearch({signal,onPage,fetcher=fetch}={}) {
  const byKey = new Map(), projects = new Map();
  const described = new Set();
  const snapshot = complete => ({relations:[...byKey.values()], projects, complete});
  const merge = project => {
    const previous = projects.get(project.id);
    if (!previous) projects.set(project.id,project);
    else if (Object.keys(project).some(key=>!Object.is(project[key],previous[key]))) {
      projects.set(project.id,{...previous,...project});
    }
  };
  await paginate(fetcher, "/api/relations?view=research", "relationPage", signal, async result => {
    if (result.page === 1) markFirst("radar-research-first-page");
    for (const project of result.projects) merge(project);
    for (const relation of result.items) byKey.set(relationKey(relation),relation);
    if (result.page === 1) onPage?.(snapshot(false));
    const ids = [...new Set(result.items.flatMap(relationEndpoints))].filter(id=>!described.has(id));
    const chunks = [];
    for(let start=0; start<ids.length; start+=50) chunks.push(ids.slice(start,start+50));
    await Promise.all(chunks.map(async chunk => {
      const params=new URLSearchParams([["limit","50"],...chunk.map(id=>["id",id])]);
      const matching=await json(fetcher,`/api/projects?${params}`,signal);
      for (const project of matching.items) merge(project);
      for (const id of chunk) described.add(id);
    }));
    if (result.hasNext && result.page % 5 === 0) onPage?.(snapshot(false));
  });
  markFirst("radar-research-catalog");
  return snapshot(true);
}

export async function loadResearchDetails(relation, {signal,fetcher=fetch}={}) {
  const members = new Set(relationEndpoints(relation));
  const projects = new Map(), reports = new Map(), ideas = new Map();
  const warnings = [];
  async function loadProject(id) {
    for (let page = 1; ; page++) {
      const data = await json(fetcher, `/api/projects/${encodeURIComponent(id)}?limit=50&reportsPage=${page}`, signal);
      projects.set(id, data.project);
      for (const report of data.reports) reports.set(report.id,report);
      if (!data.pages.reports.hasNext) break;
    }
  }
  async function loadIdeas() {
    await paginate(fetcher, "/api/ideas", "ideaPage", signal, result => {
      for (const idea of result.items) if (idea.projectIds?.some(id => members.has(id))) ideas.set(idea.id,idea);
    });
  }
  const results = await Promise.allSettled([...Array.from(members, id => loadProject(id)),loadIdeas()]);
  signal?.throwIfAborted();
  if (results.slice(0,-1).some(result => result.status === "rejected")) warnings.push("프로젝트 상세 또는 연결 보고서 일부를 불러오지 못했습니다.");
  if (results.at(-1).status === "rejected") warnings.push("후속 아이디어 일부를 불러오지 못했습니다.");
  markFirst("radar-research-details");
  return {projects,reports:[...reports.values()],ideas:[...ideas.values()],warnings};
}

function sourceLinks(project) {
  const links = [];
  if (/^[\w.-]+\/[\w.-]+$/.test(project.repo) && !project.repo.startsWith("radar-local-fixtures/")) {
    links.push({label:"GitHub 저장소",href:`https://github.com/${project.repo}`});
  }
  for (const source of project.sources ?? []) {
    try {
      const url = new URL(source.url);
      if (["https:","http:"].includes(url.protocol) && !url.username && !url.password) links.push({label:source.label || url.hostname,href:url.href});
    } catch { /* The API normally validates URLs before storage. */ }
  }
  return links;
}

export function buildGraph(type, relation, projectMap, supplemental={}) {
  const projects = relationEndpoints(relation).map(id => ({id,repo:id,...projectMap.get(id),...supplemental.projects?.get(id)}));
  const directed = hasDirection(relation);
  const recorded = text(relation.body);
  const verification = projectFields(projects,{verification:"검증 기록"});
  const plan = projectFields(projects,{developmentPlan:"개발 방향"});
  const constraints = type==="relationships" ? "" : projectFields(projects,constraintFields);
  const technologies = type==="relationships" || type==="application"
    ? "" : projectFields(projects,{coreTechnologies:"핵심 기술",algorithms:"알고리즘"});
  const refs = (supplemental.reports ?? []).map(report=>({label:report.title,href:route("reports",report.id)}));
  const ideas = (supplemental.ideas ?? []).map(idea=>({label:idea.title,href:`/ideas?q=${encodeURIComponent(idea.title)}`}));
  const projectSources = projects.map(sourceLinks);
  const sources = projectSources.flat();
  const nodes = [], edges = [];
  function add(id,title,kind,column,row,detail,options={}) {
    nodes.push({id,title,kind,column,row,detail:detail || "저장된 자료가 없습니다.",status:detail ? "recorded" : "unknown",...options});
    return id;
  }
  function connect(from,to,label,kind="record",status="recorded",arrow=false) {
    edges.push({id:`edge-${edges.length}`,from,to,label,kind,status,directed:arrow});
  }
  function repository(index,column,row) {
    const project = projects[index];
    return add(`project-${index}`,project.repo,"project",column,row,lines([text(project.summary),projectFields([project],{language:"언어",category:"기술 분야",license:"라이선스"}),text(project.technicalValue)]),{href:route("projects",project.id),sourceLinks:projectSources[index],status:"recorded"});
  }
  function followUp(column,row) {
    return add("ideas","후속 개발 아이디어","idea",column,row,lines([plan,...(supplemental.ideas ?? []).map(idea=>`${idea.title}${followUpStatuses[idea.status] ? ` · ${followUpStatuses[idea.status]}` : ""}${text(idea.body) ? `\n${text(idea.body)}` : ""}`)]),{sourceLinks:ideas,status:plan || ideas.length ? "proposed" : "unknown"});
  }
  function report(column,row) {
    return add("reports","연결된 연구 보고서","report",column,row,lines((supplemental.reports ?? []).map(item=>[item.title,text(item.summary)].filter(Boolean).join("\n"))),{sourceLinks:refs});
  }
  function evidence(column,row) {
    return add("verification","검증 근거","evidence",column,row,verification || "검증 근거가 등록되지 않았습니다.",{sourceLinks:[...sources,...refs],status:verification?"recorded":"unknown"});
  }

  if (type === "relationships") {
    const {common,different} = comparison(projects);
    const proposal = projectFields(projects,{combinations:"프로젝트 결합 제안"});
    repository(0,0,1);
    add("common","공통 기술","technology",1,0,lines(common)||"양쪽에 동일하게 기록된 기술 항목이 없습니다.",{status:common.length?"recorded":"unknown"});
    add("relation",relation.title,"combination",1,1,recorded,{sourceLinks:sources});
    add("difference","기술적 차이","technology",1,2,lines(different)||"양쪽 기록을 비교할 공통 항목이 없습니다.",{status:different.length?"recorded":"unknown"});
    repository(1,2,1);
    add("dependency","의존 관계·대체 가능성","stage",2,0,"관계 유형이나 의존 방향, 대체 가능성을 별도로 확인할 수 있는 필드가 없습니다.",{status:"unknown"});
    add("complement","보완 가능성","result",2,2,proposal,{status:proposal?"proposed":"unknown"});
    connect("project-0","relation",directed?"기록된 시작점":"기록된 참여 프로젝트","relation","recorded",directed);
    connect("relation","project-1",directed?"기록된 도착점":"기록된 참여 프로젝트","relation","recorded",directed);
    for (const [id,label] of [["common","동일 표기"],["difference","저장값 비교"]]) {
      const status = nodes.find(node=>node.id===id).status;
      connect("project-0",id,label,"related",status);
      connect(id,"project-1",label,"related",status);
    }
  } else if (type === "combination") {
    const proposal = projectFields(projects,{combinations:"프로젝트 결합 제안"});
    repository(0,0,0);
    repository(1,0,2);
    add("capability","핵심 기능·구현 재료","technology",1,0,lines([technologies,projectFields(projects,fitFields)]),{sourceLinks:sources});
    add("relation","연구에서 제시한 결합 구조","combination",1,2,lines([recorded,proposal])||"저장된 결합 제안이 없습니다.",{status:recorded||proposal?"proposed":"unknown"});
    add("interface","공통 인터페이스·데이터 전달·API 호환성","process",2,0,"상세 조건은 저장된 결합 제안을 참고하세요. 인터페이스나 API 호환성이 검증됐음을 나타내는 구조화된 기록이 없습니다.",{status:"unknown"});
    add("risks","구현 제약 및 위험","evidence",2,1,constraints);
    evidence(2,2);
    followUp(3,2);
    connect("project-0","capability","기술 자료");
    connect("project-1","relation",directed?"기록된 결합 대상":"함께 기록된 대상","related");
    connect("capability","relation","분석 자료","related");
    connect("relation","interface","확인할 항목","proposal","unknown");
    connect("relation","risks","제약 참고","evidence",constraints?"recorded":"unknown");
    connect("relation","verification","검증 확인","evidence",verification?"recorded":"unknown");
    if (plan || ideas.length) connect("verification","ideas","후속 제안","proposal","proposed");
  } else if (type === "application") {
    const applications = projectFields(projects,applicationFields);
    repository(0,0,0);
    repository(1,0,2);
    add("use","응용 분야와 활용 방식","process",1,0,applications,{status:applications?"proposed":"unknown"});
    add("limits","기술적 한계","technology",1,2,constraints);
    evidence(2,0);
    add("feasibility","실현 가능성 검토","result",2,1,plan||"실현 가능성이 확인됐다는 기록은 없습니다.",{status:plan?"proposed":"unknown"});
    report(3,0);
    followUp(3,2);
    connect("project-0","use","응용 검토","proposal",applications?"proposed":"unknown");
    connect("project-1","limits","프로젝트 제약","related",constraints?"recorded":"unknown");
    connect("use","verification","검증 대조","evidence",verification?"recorded":"unknown");
    connect("use","feasibility","실현 가능성 검토","proposal",plan?"proposed":"unknown");
    connect("limits","feasibility","제약 대조","evidence",constraints?"recorded":"unknown");
    if (refs.length) connect("verification","reports","프로젝트에 연결된 보고서","related");
    if (ideas.length || plan) connect("feasibility","ideas","등록된 후속 제안","proposal","proposed");
  } else {
    const {common,different} = comparison(projects);
    add("selection","01 연구 대상 선정","stage",0,0,relation.title,{status:"recorded"});
    repository(0,0,1);
    repository(1,0,2);
    add("technology","03 핵심 기술 추출","technology",1,0,technologies,{sourceLinks:sources});
    add("compare","04 공통점과 차이 분석","process",1,1,lines([lines(common),lines(different)]));
    add("limits","05 기술적 제약 확인","stage",1,2,constraints);
    evidence(2,0);
    add("result","07 저장된 연구 내용","result",2,1,recorded,{sourceLinks:refs});
    followUp(2,2);
    connect("selection","technology","대상별 기술 기록","sequence");
    connect("project-0","compare","02 원본 자료","sequence");
    connect("project-1","limits","02 비교 자료","sequence");
    connect("technology","verification","06 검증 기록 확인","evidence",verification?"recorded":"unknown");
    connect("compare","result","비교 자료 대조","related");
    connect("limits","result","제약 대조","related",constraints?"recorded":"unknown");
    if (ideas.length || plan) connect("result","ideas","08 후속 아이디어","proposal","proposed");
  }

  return {
    nodes,edges,title:GRAPH_TYPES[type]??GRAPH_TYPES.flow,
    chapters:type==="flow"?["연구 대상과 자료","기술 분석","검증과 후속 연구"]:[],
    summary:`${relation.title} · ${directed ? "프로젝트 방향 기록 있음" : "프로젝트 방향 미기록"} · ${verification ? "검증 서술 있음 · 검증 완료 여부 미기록" : "검증 근거 미기록"}`,
    warnings:supplemental.warnings??[],
  };
}
