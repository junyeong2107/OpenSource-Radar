import {btn, buttons, empty, field, header, linkRepo, pagination, panel, pill, select} from "../common/ui.js";
import {esc, fmt} from "../common/format.js";
import {ideaLabels, statusLabels} from "../common/fields.js";
import {isOwner, query} from "../core/state.js";

function ideaList(items,names) {
  return items.length ? `<div class="idea-list">${items.map(idea=>ideaCard(idea,names,true)).join("")}</div>` : empty();
}

function ideaCard(idea,names,showStatus=false) {
  const key=`data-id="${esc(idea.id)}"`;
  const projects=idea.projectIds.map(id=>names.get(id)).filter(Boolean);
  return `<article class="idea-card">
    <div class="idea-card-tags">${pill(ideaLabels[idea.type]??idea.type)}${showStatus?pill(statusLabels[idea.status]??idea.status):""}</div>
    <h3>${esc(idea.title)}</h3>
    <p class="prose">${esc(idea.body)}</p>
    ${projects.length?`<footer>${projects.map(linkRepo).join(" <span aria-hidden=\"true\">·</span> ")}</footer>`:""}
    ${isOwner?`<div class="actions">${btn("수정","edit-idea",key)}${btn("이력","idea-history",key)}</div>`:""}
  </article>`;
}

function ideaBoard(items,state,names) {
  const entries=Object.entries(statusLabels).filter(([key])=>!state||key===state);
  return `<div class="idea-board" role="region" aria-label="검토 상태별 칸반 보드" tabindex="0" ${state?"data-filtered":""}>
    ${entries.map(([key,label])=>{
      const list=items.filter(idea=>idea.status===key);
      return `<section class="idea-lane" aria-label="${esc(label)}">
        <h3><i data-state="${key}" aria-hidden="true"></i>${esc(label)}<span>${fmt.format(list.length)}</span></h3>
        <div>${list.length ? list.map(idea=>ideaCard(idea,names)).join("") : empty("이 페이지에 해당하는 아이디어가 없습니다.")}</div>
      </section>`;
    }).join("")}
  </div>`;
}

function ideasPage(data) {
  const q=query(), state=q.get("status")??"";
  const view=q.get("layout")==="list"?"list":"board";
  const search=`<form class="idea-search" data-form="idea-filter">
    ${field("q","아이디어 검색",q.get("q")??"","search")}
    ${select("type","연구 유형",{"":"전체 유형",...ideaLabels},q.get("type")??"")}
    <div class="actions"><button class="primary">검색</button>${btn("초기화","idea-clear")}</div>
  </form>`;
  const status=buttons([["","전체 상태"],...Object.entries(statusLabels)],state,"idea-status");
  const applied=`유형 · ${ideaLabels[q.get("type")]??"전체 유형"} / 상태 · ${statusLabels[state]??"전체 상태"}`;
  const toggle=buttons([["board","칸반 보드"],["list","목록"]],view,"idea-layout");
  const body=view==="board"?ideaBoard(data.ideas.items,state,data.names):ideaList(data.ideas.items,data.names);
  return header("개발 아이디어 보관함","아이디어별 검토 상태와 관련 프로젝트를 확인합니다.",btn("아이디어 등록","new-idea"))+
    panel("아이디어",search+`<div class="idea-status" role="group" aria-label="검토 상태 필터">${status}</div>
    <div class="idea-result-meta muted"><p class="idea-applied">${esc(applied)}</p><span>이 페이지 ${fmt.format(data.ideas.items.length)}건</span></div>`
    +body+pagination(data.ideas,"ideaPage"),toggle);
}

export {ideaList, ideasPage};
