import {choice, date, id, number, record, repo, required, sources, str} from "../core/validation.js";
import {fail} from "../core/http.js";

const projectText = ["category", "summary", "language", "license", "verification", "difficulty",
  "technicalValue", "coreTechnologies", "codeStructure", "algorithms", "modules", "libraries",
  "performance", "security", "applications", "combinations", "monetization", "competition",
  "developmentPlan", "scoreReason", "marketDemand", "differentiation", "developmentCost",
  "operatingCost", "revenueModel", "soloFit", "businessRisk", "crossDomain",
  "algorithmReuse", "featureExpansion", "optimization", "serviceImprovement", "productRedesign", "koreanMarket"];

const evaluationWeights = {
  technical:15, growth:15, application:15, monetization:20,
  soloFit:15, differentiation:10, licenseMaintenance:10,
};
function structuredEvaluation(input) {
  const value=record(input,"항목별 평가");
  if (Object.keys(value).some(key=>!Object.hasOwn(evaluationWeights,key))) fail("지원하지 않는 평가 항목입니다.");
  const items=Object.fromEntries(Object.entries(evaluationWeights).map(([key,max])=>{
    const item=Object.hasOwn(value,key)?record(value[key],"평가 항목"):null;
    const status=item?choice(item.status,["verified","estimated","unverified"],"평가 검증 상태"):"unverified";
    const score=item?.score==null?null:number(item.score,"항목 점수",max);
    if ((status==="unverified") !== (score===null)) fail("점수와 평가 검증 상태가 일치하지 않습니다.");
    const reason=status==="unverified"?str(item?.reason??"","평가 근거"):required(item.reason,"평가 근거",6000);
    return [key,{status,score,reason}];
  }));
  const values=Object.values(items);
  const total=values.every(item=>item.status==="verified")?values.reduce((sum,item)=>sum+item.score,0):null;
  const grade=total===null?null:total>=90?"S":total>=80?"A":total>=70?"B":total>=60?"C":"D";
  return {items,total,grade};
}
function projectPatch(v) {
  record(v,"프로젝트");
  const n = {repo:repo(v.repo)};
  if (Object.hasOwn(v,"projectId")) n.projectId = id(v.projectId,"프로젝트");
  if (Object.hasOwn(v,"githubId")) {
    if (typeof v.githubId !== "string" || !/^[1-9]\d{0,19}$/.test(v.githubId)) fail("GitHub 저장소 ID는 숫자 문자열입니다.");
    n.githubId = v.githubId;
  }
  for (const key of projectText) if (Object.hasOwn(v,key)) n[key] = str(v[key],key);
  for (const key of ["firstPublicAt","discoveredAt","observedAt"]) if (Object.hasOwn(v,key)) n[key] = v[key] === null ? null : date(v[key],key);
  for (const key of ["stars","forks"]) if (Object.hasOwn(v,key)) n[key] = number(v[key],key,Number.MAX_SAFE_INTEGER);
  for (const key of ["score","applicationScore","monetizationScore"]) if (Object.hasOwn(v,key)) n[key] = number(v[key],key,100,false);
  if (Object.hasOwn(v,"evaluationItems")) {
    n.evaluation=structuredEvaluation(v.evaluationItems);
    if (Object.hasOwn(n,"score") && n.score!==n.evaluation.total) fail("항목별 평가 합계와 총점이 일치하지 않습니다.");
    n.score=n.evaluation.total;
  }
  for (const key of ["priority","underrated","watched"]) if (Object.hasOwn(v,key)) {
    if (typeof v[key] !== "boolean") fail(key + " 값은 참 또는 거짓이어야 합니다.");
    n[key] = v[key];
  }
  if (Object.hasOwn(v,"sources")) n.sources = sources(v.sources);
  return n;
}

export {projectPatch};
