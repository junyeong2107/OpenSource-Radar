export const archiveRepo="radar-local-fixtures/z-archive-older";
export const archiveTerm="보관페이지 공통";
export const archiveReportTerm="본문전용 아카이브표식";
export const archiveIdeaTerm="오래된아이디어 표식";
export const archiveSize=29;
const day=86_400_000;

export async function seedArchive(write, db) {
  const now=Date.now();
  const entities=Array.from({length:archiveSize},(_,index)=>{
    const key=String(index).padStart(2,"0");
    const projects=[index>=20?archiveRepo:"radar-local-fixtures/a-archive-current"];
    const publishedAt=new Date(now-(index+1)*day).toISOString();
    return {
      publishedAt,
      report:{id:`archive-report-${key}`,type:"daily",title:`검수 보고서 ${key}`,publishedAt,projects,
        body:`${archiveTerm}${index===27?` ${archiveReportTerm}`:""}`},
      idea:{id:`archive-idea-${key}`,type:"development",title:`검수 아이디어 ${key}`,projects,
        status:index%2===0?"candidate":"hold",body:`${archiveTerm}${index===27?` ${archiveIdeaTerm}`:""}`},
    };
  });
  for(let start=0;start<entities.length;start+=10) {
    const batch=entities.slice(start,start+10);
    await write({
      schemaVersion:1,requestId:`qa-archive-696-${start}`,
      ...(start===0?{projects:[{repo:archiveRepo},{repo:"radar-local-fixtures/a-archive-current"},
        ...Array.from({length:13},(_,index)=>({repo:`radar-local-fixtures/archive-picker-${index}`}))]}:{}),
      reports:batch.map(item=>item.report),ideas:batch.map(item=>item.idea),
    });
  }
  // The write API uses the actual time for an idea update. Age only these test rows.
  await db.batch(entities.map(({idea,publishedAt})=>
    db.prepare("UPDATE ideas SET updated_at=? WHERE id=?").bind(publishedAt,idea.id)));
}
