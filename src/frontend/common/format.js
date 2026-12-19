const $ = s => document.querySelector(s);
const entities={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>entities[c]);
const fmt = new Intl.NumberFormat("ko-KR");
const dt = new Intl.DateTimeFormat("ko-KR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Seoul"});
const short = new Intl.DateTimeFormat("ko-KR",{month:"numeric",day:"numeric",timeZone:"Asia/Seoul"});
const dateText = v => v && Number.isFinite(Date.parse(v)) ? dt.format(new Date(v)) : "—";
const decimal = v => v == null ? "—" : fmt.format(Math.round(v*100)/100);

const urlFor = (kind,id) => "/" + kind + "/" + encodeURIComponent(id);

const gitUrl = p => "https://github.com/" + p.repo.split("/").map(encodeURIComponent).join("/");

export {$, dateText, decimal, esc, fmt, gitUrl, short, urlFor};
