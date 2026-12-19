import {esc} from "../common/format.js";
import {basic, evaluationLabels, evaluationStates, evaluationWeights, ideaLabels, projectFields, reportLabels, research, statusLabels, technical} from "../common/fields.js";
import {field, popup, select, textarea} from "../common/ui.js";

function form(kind,inner) {
  return `<form data-form="${kind}"><div class="form-grid">${inner}</div><p class="warning" role="alert" data-error></p><div class="actions"><button class="primary">저장</button></div></form>`;
}
const hidden=(k,v)=>`<input type="hidden" name="${k}" value="${esc(v)}">`;
const toLocal=v=>v?new Date(Date.parse(v)+9*3600000).toISOString().slice(0,16):"";
const toISO=v=>v?new Date(v+"+09:00").toISOString():null;
const valuesFrom=(f,k)=>String(f.get(k)??"").split(/[\n,]/).map(v=>v.trim()).filter(Boolean);
const sourceInput=v=>(v??[]).map(s=>s.label+" | "+s.url).join("\n");
const sourceValues=v=>String(v??"").split("\n").filter(s=>s.trim()).map(s=>{
  const sep=s.indexOf("|"); return sep===-1?{url:s.trim()}:{label:s.slice(0,sep).trim(),url:s.slice(sep+1).trim()};
});
function editProject(p={}) {
  const numeric=new Set(["stars","forks","score","applicationScore","monetizationScore"]);
  const dateKeys=new Set(["firstPublicAt","discoveredAt"]);
  const detailFields=Object.entries(basic).filter(([k])=>!["summary","metricsAt"].includes(k)).map(([k,label])=>{
    if(dateKeys.has(k))return field(k,label+" (한국 시각)",toLocal(p[k]),"datetime-local");
    if(numeric.has(k))return field(k,label,p[k]??"","number",`${k==="score"&&p.evaluation?"readonly":""} min="0" ${["stars","forks"].includes(k)?'step="1"':'step="any" max="100"'}`);
    const extra=k==="repo"?'required maxlength="140" placeholder="owner/repository"':k==="githubId"?'inputmode="numeric"':"";
    return field(k,label,p[k]??"","text",extra);
  }).join("");
  const flags={watched:"관심 프로젝트",priority:"최우선 검토",underrated:"저평가"};
  popup(p.id?"프로젝트 수정":"GitHub 프로젝트 등록",form("project",hidden("projectId",p.id??"")+detailFields+textarea("summary","핵심 기능",p.summary)+
    `<div class="actions wide">${Object.entries(flags).map(([k,l])=>`<label class="check"><input type="checkbox" name="${k}" ${p[k]?"checked":""}> ${l}</label>`).join("")}</div>
    <details class="wide"><summary>기술 분석 및 연구 입력</summary><div class="form-grid">${Object.entries({...technical,...research}).map(([k,l])=>textarea(k,l,p[k],false)).join("")}</div></details>`+
    textarea("sources","검증 출처 (한 줄에 이름 | URL)",sourceInput(p.sources))));
}
function editIdea(i={},names) {
  popup(i.id?"아이디어 수정":"아이디어 등록",form("idea",hidden("id",i.id??"")+
    field("title","제목",i.title,"text","required")+select("type","분류",ideaLabels,i.type??"development")+
    select("status","검토 상태",statusLabels,i.status??"pending")+
    field("projects","관련 저장소 (쉼표로 구분)",i.projectIds?.map(id=>names?.get(id)?.repo).filter(Boolean).join(", ")??"")+
    textarea("body","내용",i.body)));
}
function editEvaluation(project) {
  const entries=Object.entries(evaluationLabels).map(([key,label])=>{
    const item=project.evaluation?.items?.[key];
    const status=item?.status??"unverified";
    const rated=status!=="unverified";
    return `<fieldset class="panel wide evaluation-item" data-evaluation-item="${key}"><legend>${esc(label)}</legend>
      <div class="form-grid">
      ${select(key+"-status","검증 상태",evaluationStates,status)}
      ${field(key+"-score",`점수 (0–${evaluationWeights[key]})`,item?.score??"","number",
        `min="0" max="${evaluationWeights[key]}" step="1" ${rated?"required":"disabled"}`)}
      ${textarea(key+"-reason","평가 근거",item?.reason,true,`maxlength="6000" ${rated?"required":""}`)}
      </div></fieldset>`;
  }).join("");
  popup("항목별 평가 편집",form("evaluation",hidden("projectId",project.id)+hidden("repo",project.repo)+
    `<p class="wide">확인·추정에는 배점 범위의 정수 점수와 근거가 필요합니다. 모든 항목이 확인 상태일 때 총점과 등급을 계산합니다.</p>
    ${project.evaluation?"":'<p class="wide">항목별 평가 저장 후에는 기존 단일 총점 대신 항목별 확인 결과로 총점을 계산합니다.</p>'}${entries}`));
}
function newReport() {
  popup("보고서 등록",form("report",field("id","고유 식별자 (비워 두면 자동 생성)")+
    select("type","종류",reportLabels,"daily")+field("publishedAt","작성 시각 (한국 시각)",toLocal(new Date().toISOString()),"datetime-local","required")+
    field("title","제목","","text","required")+field("projects","등록된 관련 저장소 (쉼표로 구분)")+
    textarea("summary","요약")+textarea("body","상세 본문")+textarea("sources","출처 (한 줄에 이름 | URL)")));
}
function newRelation(p) {
  popup("프로젝트 결합 등록",form("relation",field("from","첫 저장소",p?.repo??"","text","required")+
    field("to","두 번째 저장소","","text","required")+field("title","제목","","text","required")+textarea("body","결합 내용")));
}

function readProject(f,activeDetail) {
  const p=activeDetail?.project?.id===f.get("projectId")?activeDetail.project:{};
  const result={repo:String(f.get("repo")).trim()};
  if(p.id)result.projectId=p.id;
  for (const k of Object.keys(projectFields)) {
    if(!f.has(k)||k==="repo")continue;
    const input=String(f.get(k)).trim();
    let value=input;
    if(["firstPublicAt","discoveredAt"].includes(k)) {
      if(input===toLocal(p[k]))continue;
      value=toISO(input);
    } else if(["stars","forks","score","applicationScore","monetizationScore"].includes(k)) {
      value=input?Number(input):null;
    }
    if(k==="githubId"&&(!value||value===p[k]))continue;
    if(value!==p[k]&&(value!==""&&value!==null||p[k]!=null))result[k]=value;
  }
  for(const k of ["watched","priority","underrated"]) {
    const value=f.has(k);
    if(value!==Boolean(p[k]))result[k]=value;
  }
  const entries=sourceValues(f.get("sources"));
  if(JSON.stringify(entries)!==JSON.stringify((p.sources??[]).map(({url,label})=>({label,url}))))result.sources=entries;
  return result;
}

export {editEvaluation, editIdea, editProject, form, newRelation, newReport, readProject, sourceValues, toISO, valuesFrom};
