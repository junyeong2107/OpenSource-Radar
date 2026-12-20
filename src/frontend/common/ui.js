import {$, dateText, esc, urlFor} from "./format.js";
import {isOwner, ownerActions} from "../core/state.js";

const dialog=$("#dialog");
function popup(title,body) {
  $("#dialog-body").innerHTML=`<div class="panel-head"><h2 id="dialog-title">${esc(title)}</h2>${btn("닫기","close")}</div>${body}`;
  dialog.setAttribute("aria-labelledby","dialog-title");
  if(!dialog.open)dialog.showModal();
}

export {dialog, popup};


const time = v => v ? `<time datetime="${esc(v)}">${dateText(v)}</time>` : "—";
const pill = v => `<span class="badge">${esc(v)}</span>`;
const empty = (v="등록된 자료가 없습니다.") => `<p class="empty">${esc(v)}</p>`;
const btn = (name,action,extra="") => !isOwner && ownerActions.has(action) ? "" : `<button type="button" data-action="${action}" ${extra}>${esc(name)}</button>`;

const linkRepo = p => p ? `<a href="${urlFor("projects",p.id)}">${esc(p.repo)}</a>` : "—";
const linkReport = r => `<a href="${urlFor("reports",r.id)}">${esc(r.title)}</a>`;

const external = (url,text) => {
  try { if (!["https:","http:"].includes(new URL(url).protocol)) return ""; } catch { return ""; }
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
};
const sourceList = list => list?.length ? `<ul class="rows">${list.map(s=>`<li>${external(s.url,s.label)}</li>`).join("")}</ul>` : empty("등록된 검증 출처가 없습니다.");
const textFields = (o, fields) => Object.entries(fields).filter(([k])=>o[k] !== undefined && o[k] !== null && o[k] !== "")
  .map(([k,label])=>`<div><h3>${esc(label)}</h3><p>${esc(o[k])}</p></div>`).join("");
const panel = (title,body,tools="") => `<section class="panel"><div class="panel-head"><h2>${esc(title)}</h2>${tools}</div>${body}</section>`;
const keyValue = (rows,className="key-value") => `<dl class="${className}">${rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`;

const buttons = (options,selected,action) => `<div class="segment">${options.map(([v,label])=>btn(label,action,`data-value="${esc(v)}" aria-pressed="${String(v)===String(selected)}"`)).join("")}</div>`;

function listRows(rows,f) {
  return rows.length ? `<ul class="rows">${rows.map(x=>`<li>${f(x)}</li>`).join("")}</ul>` : empty();
}
function header(title,desc="",actions="") {
  return `<div class="page-head"><div><h1>${esc(title)}</h1>${desc ? `<p>${esc(desc)}</p>` : ""}</div>${actions ? `<div class="actions">${actions}</div>` : ""}</div>`;
}

const field=(name,label,value="",type="text",extra="")=>`<label class="field">${esc(label)}<input type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`;
const textarea=(name,label,value="",wide=true,extra="")=>`<label class="field ${wide?"wide":""}">${esc(label)}<textarea name="${name}" ${extra}>${esc(value)}</textarea></label>`;
const select=(name,label,options,value="",extra="")=>`<label class="field">${esc(label)}<select name="${name}" ${extra}>${Object.entries(options).map(([k,v])=>`<option value="${esc(k)}" ${k===String(value)?"selected":""}>${esc(v)}</option>`).join("")}</select></label>`;

function pagination(result,key="page") {
  if (!result || (result.page===1&&!result.hasNext)) return "";
  return `<div class="actions" aria-label="목록 페이지">
    ${result.page>1?btn("이전","page",`data-key="${key}" data-value="${result.page-1}"`):""}
    <span>${result.page}쪽</span>
    ${result.hasNext?btn("다음","page",`data-key="${key}" data-value="${result.page+1}"`):""}
  </div>`;
}

export {btn, buttons, empty, external, field, header, keyValue, linkRepo, linkReport, listRows, pagination, panel, pill, select, sourceList, textFields, textarea, time};
