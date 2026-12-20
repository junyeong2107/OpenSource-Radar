import {$} from "../common/format.js";
import {isOwner} from "./state.js";

const ownerViews=new Set(["/dashboard","/database","/operations","/watchlist"]);

const pages = [
  ["현황",[["/overview","통합 대시보드","grid"],["/dashboard","소유자 대시보드","grid"],["/new","신규 오픈소스","add"],["/trending","인기 급상승 오픈소스","trend"],["/underrated","저평가 오픈소스","diamond"]]],
  ["분석 연구",[["/technical","기술 심층 분석","code"],["/applications","오픈소스 응용 연구","branch"],["/combinations","오픈소스 결합 연구","link"],["/monetization","수익화 연구","coin"]]],
  ["보관 및 운영",[["/ideas","개발 아이디어 보관함","box"],["/watchlist","관심 프로젝트","star"],["/reports","보고서 보관함","paper"],["/operations","자동화 운영 현황","clock"],["/database","DB 관리","box"]]],
];
const icons={grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",add:"M12 4v16 M4 12h16",trend:"m3 17 6-6 4 4 8-9 M15 6h6v6",diamond:"m12 2 9 10-9 10L3 12Z",code:"m8 6-6 6 6 6m8-12 6 6-6 6",branch:"M6 4v16m12-14v4a4 4 0 0 1-4 4H6",link:"m9 15 6-6m-5-2 2-2a4 4 0 0 1 6 6l-2 2m-2 4-2 2a4 4 0 0 1-6-6l2-2",coin:"M12 2v20m5-16H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H7",box:"M3 8h18v13H3z M3 8l3-5h12l3 5m-11 4h4",star:"m12 3 2.7 5.9 6.3.8-4.6 4.5 1 6.3-5.4-3-5.4 3 1-6.3L3 9.7l6.3-.8Z",paper:"M5 3h10l4 4v14H5z M8 12h8m-8 4h8",clock:"M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4v5l4 2"};

function nav() {
  const path=location.pathname;
  const section=path.startsWith("/reports/")?"/reports":path;
  $("#navigation").innerHTML=pages.map(([group,items])=>`<div class="nav-group"><span class="nav-label">${group}</span>${items.filter(([url])=>isOwner||!ownerViews.has(url)).map(([url,label,icon])=>`<a class="nav-link" href="${url}" ${section===url ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[icon]}"></path></svg>${label}</a>`).join("")}</div>`).join("");
}

export {nav, pages};
