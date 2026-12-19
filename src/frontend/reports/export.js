const utf8=new TextEncoder();
const xml=s=>String(s??"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
function save(content,type,filename) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([content],{type}));
  a.download=filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function crc32(data) {
  let crc=0xffffffff;
  for(const b of data){
    crc^=b;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
function structure(size,u32,u16) {
  const b=new Uint8Array(size), view=new DataView(b.buffer);
  for(const [offset,value] of u32)view.setUint32(offset,value,true);
  for(const [offset,value] of u16)view.setUint16(offset,value,true);
  return b;
}
function zip(entries) {
  const contents=[],central=[];
  let offset=0,length=0;
  for(const [path,content] of Object.entries(entries)){
    const name=utf8.encode(path), data=utf8.encode(content), crc=crc32(data);
    const local=structure(30,[[0,0x04034b50],[14,crc],[18,data.length],[22,data.length]],[[4,20],[12,33],[26,name.length]]);
    const index=structure(46,[[0,0x02014b50],[16,crc],[20,data.length],[24,data.length],[42,offset]],[[4,20],[6,20],[14,33],[28,name.length]]);
    central.push(index,name); contents.push(local,name,data);
    offset+=local.length+name.length+data.length; length+=index.length+name.length;
  }
  const count=Object.keys(entries).length;
  const end=structure(22,[[0,0x06054b50],[12,length],[16,offset]],[[8,count],[10,count]]);
  return new Blob([...contents,...central,end]);
}
const alphabet=i=>{
  if(i<26)return String.fromCharCode(65+i);
  return alphabet(Math.floor(i/26)-1)+String.fromCharCode(65+i%26);
};
function spreadsheet(rows){
  // Excel limits each cell to 32,767 characters. Split longer fields into adjacent labeled columns.
  const widths=rows[0].map((_,i)=>Math.max(1,...rows.slice(1).map(r=>typeof r[i]==="string"?Math.ceil([...r[i]].length/16000):1)));
  rows=rows.map((r,j)=>r.flatMap((v,i)=>{
    if(widths[i]===1)return [v];
    if(j===0)return Array.from({length:widths[i]},(_,n)=>n?v+" ("+(n+1)+")":v);
    const chars=[...String(v??"")];
    return Array.from({length:widths[i]},(_,n)=>chars.slice(16000*n,16000*(n+1)).join(""));
  }));
  const cells=rows.map((row,index)=>`<row r="${index+1}">${row.map((v,i)=>{
    const ref=alphabet(i)+(index+1);
    if(typeof v==="number")return `<c r="${ref}"><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  }).join("")}</row>`).join("");
  const ns="http://schemas.openxmlformats.org";
  const rel=ns+"/officeDocument/2006/relationships";
  const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip({
    "[Content_Types].xml":header+`<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels":header+`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/_rels/workbook.xml.rels":header+`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/workbook.xml":header+`<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="OpenSource Radar" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/worksheets/sheet1.xml":header+`<worksheet xmlns="${ns}/spreadsheetml/2006/main"><sheetData>${cells}</sheetData></worksheet>`,
  });
}
export function exportRecords(title,rows,type){
  const filename=title.replace(/[\\/:*?"<>|]/g,"-").slice(0,110);
  if(type==="xlsx")return save(spreadsheet(rows),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",filename+".xlsx");
  const cell=v=>{
    let value=String(v??"");
    if(typeof v==="string"&&/^\s*[=+@-]/.test(value))value="'"+value;
    return '"'+value.replaceAll('"','""')+'"';
  };
  if(type==="csv")return save("\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n"),"text/csv;charset=utf-8",filename+".csv");
}
