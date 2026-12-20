import {dateText, decimal, esc} from "./format.js";
import {empty} from "./ui.js";

function trend(p,metric) {
  const point=p.growth?.[metric], now=Date.now();
  return point && Date.parse(point.observedAt)<=now && Date.parse(point.expiresAt)>=now ? point : null;
}
function trendCell(p,metric) {
  const point=trend(p,metric);
  return point ? `<span title="기준 ${dateText(point.baselineAt)} · 최신 ${dateText(point.observedAt)}">${signed(point.delta)}</span>
    <div class="muted">약 ${decimal(point.intervalMs/3600000)}시간 비교</div>` : '<span class="muted">관측 부족</span>';
}
const signed = n => n == null ? "—" : (n>0 ? "+" : "") + decimal(n);
function chart(series,labels,legend) {
  if (!labels.length || !series.some(s=>s.some(n=>n != null))) return empty("그래프를 그릴 관측값이 아직 없습니다.");
  const W=640,H=194,left=65,right=16,top=14,bottom=32;
  const largest=series.reduce((max,s)=>s.reduce((m,n)=>n==null?m:Math.max(m,n),max),1);
  const intervals=Math.min(4,Math.ceil(largest));
  const step=Math.ceil(largest/intervals), max=step*intervals;
  const spread=H-top-bottom;
  const x=i => left + (W-left-right)*(labels.length===1 ? .5 : i/(labels.length-1));
  const y=v => top + spread*(1-v/max);
  const ticks = Array.from({length:intervals+1},(_,i)=> {
    const v=step*i, pos=y(v);
    return `<line x1="${left}" y1="${pos}" x2="${W-right}" y2="${pos}"/><text x="${left-7}" y="${pos+4}" text-anchor="end">${decimal(v)}</text>`;
  }).join("");
  const stride=Math.max(1,Math.ceil(labels.length/7));
  const text=labels.map((v,i)=>i%stride===0 ? `<text x="${x(i)}" y="${H-8}" text-anchor="middle">${esc(v)}</text>` : "").join("");
  const lines=series.map((s,k)=>{
    const c=k ? "b":"a"; const segments=[]; let segment=[];
    s.forEach((v,i)=>{if(v==null){if(segment.length)segments.push(segment);segment=[];}else segment.push([i,v]);});
    if(segment.length)segments.push(segment);
    return segments.map(points=>`<polyline class="series-${c}" points="${points.map(([i,v])=>x(i)+","+y(v)).join(" ")}"/>\n${points.length<40 ? points.map(([i,v])=>`<circle class="point-${c}" cx="${x(i)}" cy="${y(v)}" r="3"><title>${esc(labels[i])} · ${esc(legend[k])} ${decimal(v)}</title></circle>`).join(""):""}`).join("");
  }).join("");
  return `<div class="chart-scroll"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(legend.join(", "))}">${ticks}${text}${lines}</svg></div><p class="muted">${legend.map((label,i)=>`<span class="${i?"positive":""}">${i?" · ":""}${esc(label)}</span>`).join("")}</p>`;
}

export {chart, trendCell};
