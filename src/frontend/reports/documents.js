const escape = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const types = {daily:"일간 동향",weekly:"주간 연구",monthly:"월간 연구",urgent:"긴급 보고",deep:"심층 분석"};
const dates = new Intl.DateTimeFormat("ko-KR",{dateStyle:"medium",timeZone:"Asia/Seoul"});

export function reportType(report) {
  return /^phase[ ]*\d/i.test(report.id)||/^phase[ ]*\d/i.test(report.title) ? "개발·운영" : types[report.type]??report.type;
}

export function renderFolder(report,type=reportType(report)) {
  const date = new Date(report.publishedAt);
  const when = Number.isNaN(date.getTime())?"":dates.format(date);
  const count = Array.isArray(report.linkedProjects)?`프로젝트 ${report.linkedProjects.length}개`:"";
  return `<a class="phase-file" href="/reports/${encodeURIComponent(report.id)}">
    <span class="phase-file-back" aria-hidden="true"></span>
    <span class="phase-file-sheet" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="phase-file-cover">
      <span class="phase-file-type">${escape(type)}</span>
      <strong>${escape(report.title)}</strong>
      ${report.summary?`<span class="phase-file-abstract">${escape(report.summary)}</span>`:""}
      <span class="phase-file-meta"><time datetime="${escape(report.publishedAt)}">${escape(when)}</time><span>${escape(count)}</span><span aria-hidden="true">↗</span></span>
    </span>
  </a>`;
}
