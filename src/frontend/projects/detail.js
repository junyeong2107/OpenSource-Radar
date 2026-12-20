import {btn, empty, external, header, keyValue, linkRepo, linkReport, listRows, pagination, panel, sourceList, textFields, time} from "../common/ui.js";
import {dateText, decimal, esc, gitUrl, short} from "../common/format.js";
import {basic, evaluationLabels, evaluationStates, projectFields, research, technical} from "../common/fields.js";
import {chart} from "../common/chart.js";
import {isOwner} from "../core/state.js";

function displayValue(k,v) {
  if(v===undefined||v===null||v==="")return "—";
  if(k.endsWith("At"))return time(v);
  if(typeof v==="number")return decimal(v);
  if(typeof v==="boolean")return v?"예":"아니요";
  if(Array.isArray(v))return esc(v.map(x=>x.url??String(x)).join("\n"));
  return esc(v);
}
function evaluationView(value) {
  if(!value?.items)return "";
  return keyValue([["등급",esc(value.grade??"판정 보류")],...Object.entries(value.items).map(([key,item])=>[
    evaluationLabels[key],`<span>${esc(evaluationStates[item.status])} · ${decimal(item.score)}</span><div class="prose">${esc(item.reason)}</div>`,
  ])]);
}
const historyLabels={...projectFields,watched:"관심 프로젝트",priority:"최우선 검토",underrated:"저평가 표시",sources:"검증 출처"};

function projectView(detail,names) {
  const p=detail.project;
  const related=detail.relations;
  const highlighted=new Set(["repo","summary","category","language","stars","forks","score"]);
  const details=Object.entries(basic).filter(([k])=>!highlighted.has(k)).map(([k,label])=>[label,displayValue(k,p[k])]);
  const classification=[p.priority&&"최우선 검토",p.underrated&&"저평가 지정"].filter(Boolean).join(" · ");
  details.unshift(["탐색 분류",esc(classification||"별도 지정 없음")],
    ["평가 근거",p.scoreReason? `<span class="prose">${esc(p.scoreReason)}</span>` : p.evaluation?"아래 항목별 평가에서 확인할 수 있습니다.":"등록된 평가 근거가 없습니다."]);
  const observations=detail.growth;
  const keyMetrics=[["기술 분야",p.category],["구현 언어",p.language],["GitHub Stars",decimal(p.stars)],["Forks",decimal(p.forks)],["평가 점수",decimal(p.score)]];
  const sectionLinks=[["project-technical","심층 분석"],["project-related","연결 자료"],["project-evidence","검증 출처"]];
  const history=detail.history.map((r,i)=>{
    const previous=detail.history[i+1]?.data??detail.previousRevision??{};
    const keys=Object.keys(historyLabels).filter(k=>JSON.stringify(r.data[k])!==JSON.stringify(previous[k]));
    return `<details><summary>${dateText(r.at)} · ${keys.length?keys.map(k=>historyLabels[k]).join(", "):"프로젝트 정보"}</summary>${keyValue(keys.map(k=>[historyLabels[k],`<div class="prose">${displayValue(k,previous[k])} ⇒ ${displayValue(k,r.data[k])}</div>`]))}</details>`;
  }).join("");
  return header(p.repo,p.summary??"",external(gitUrl(p),"GitHub 원본 저장소")+btn(p.watched?"관심 해제":"관심 등록","toggle-watch")+btn("정보 수정","edit-project")+btn("내보내기","export-project"))+
    `<div class="stack project-detail">
    <div>${keyValue(keyMetrics.map(([label,value])=>[label,esc(value||"미기록")]),"project-snapshot")}
      <nav class="project-section-nav" aria-label="프로젝트 세부 정보">${sectionLinks.map(([id,label])=>btn(label,"project-section",`data-value="${id}"`)).join("")}</nav>
    </div><div class="two pair">${panel("프로젝트 정보",keyValue(details))}
    ${panel("Star · Fork 변화",chart([observations.map(v=>v.stars),observations.map(v=>v.forks)],observations.map(v=>short.format(new Date(v.at))),["Star","Fork"])+
    (observations.length?`<details><summary>측정 기록 ${observations.length}개</summary><div class="table-scroll"><table><thead><tr><th>측정 시각</th><th>Star</th><th>Fork</th></tr></thead><tbody>${observations.slice().reverse().map(o=>`<tr><td>${time(o.at)}</td><td>${decimal(o.stars)}</td><td>${decimal(o.forks)}</td></tr>`).join("")}</tbody></table></div></details>`:"")+pagination(detail.pages.growth,"growthPage"))}</div>
    <div class="two pair" id="project-technical" tabindex="-1">${panel("기술 심층 분석",`<div class="prose">${textFields({...p,scoreReason:undefined},technical)||empty()}</div>`)}
    ${panel("응용·결합·수익화 연구",`<div class="prose">${textFields(p,research)||empty()}</div>`)}</div>
    <div class="two pair" id="project-related" tabindex="-1">${panel("관련 프로젝트",listRows(related,r=>`<div>${linkRepo(names.get(r.from===p.id?r.to:r.from))}<p>${esc(r.title)}</p><p class="prose">${esc(r.body)}</p></div>`)+pagination(detail.pages.options,"optionsPage")+
    detail.relationHistory.map(r=>`<details><summary>${dateText(r.at)} · ${esc(r.data.title)}</summary><p class="prose">${esc(r.data.body)}</p></details>`).join("")+pagination(detail.pages.relationHistory,"relationHistoryPage"),btn("결합 등록","new-relation"))}
    ${panel("관련 보고서",listRows(detail.reports,r=>linkReport(r)+time(r.publishedAt))+pagination(detail.pages.reports,"reportsPage"))}</div>
    <div class="two pair">${isOwner ? panel("분석 변경 이력",(history||empty())+pagination(detail.pages.history,"historyPage")) : ""}${panel("평가 이력",(detail.evaluations.map(r=>`<details><summary>${dateText(r.at)} · 평가 ${decimal(r.data.score)}</summary>${keyValue(Object.entries(r.data).filter(([k])=>k!=="evaluation").map(([k,v])=>[basic[k]??technical[k]??k,displayValue(k,v)]))}${evaluationView(r.data.evaluation)}</details>`).join("")||empty())+pagination(detail.pages.evaluations,"evaluationsPage"))}</div>
    ${p.evaluation||isOwner?panel("항목별 평가",evaluationView(p.evaluation)||empty("등록된 항목별 평가가 없습니다."),btn("항목별 평가 편집","edit-evaluation")):""}<div id="project-evidence" tabindex="-1">${panel("검증 출처",sourceList(p.sources))}</div></div>`;
}
export {displayValue, projectView};
