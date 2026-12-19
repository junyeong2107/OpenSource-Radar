import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exportRecords } from "../src/frontend/reports/export.js";

test("CSV와 XLSX가 한글, 수식 입력, 긴 필드를 보존하는 파일을 생성",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"radar-export-"));
  const originalDocument=globalThis.document, originalCreate=URL.createObjectURL, originalRevoke=URL.revokeObjectURL;
  let file, anchor;
  globalThis.document={createElement:()=> (anchor={click(){},remove(){}}),body:{append(){}}};
  URL.createObjectURL=blob=>{file=blob;return "blob:fixture";};
  URL.revokeObjectURL=()=>{};
  t.mock.timers.enable({apis:["setTimeout"]});
  t.after(()=>{
    if(originalDocument===undefined) delete globalThis.document; else globalThis.document=originalDocument;
    URL.createObjectURL=originalCreate; URL.revokeObjectURL=originalRevoke;
    rmSync(dir,{recursive:true,force:true});
  });
  const fixture=[["제목","본문"],["=1+1","검증한 한글, \"인용\""],["제목","한".repeat(33000)]];
  async function save(type) {
    exportRecords("합성 보고서",fixture,type);
    const path=join(dir,anchor.download);
    writeFileSync(path,Buffer.from(await file.arrayBuffer()));
    return readFileSync(path);
  }
  const csv=await save("csv");
  assert.deepEqual([...csv.subarray(0,3)],[239,187,191]);
  assert.match(csv.toString("utf8"),/"'=1\+1","검증한 한글, ""인용"""/);
  const xlsx=await save("xlsx"), files=new Map();
  for(let offset=0;xlsx.readUInt32LE(offset)===0x04034b50;) {
    const length=xlsx.readUInt32LE(offset+18), nameLength=xlsx.readUInt16LE(offset+26);
    const start=offset+30+nameLength+xlsx.readUInt16LE(offset+28);
    files.set(xlsx.toString("utf8",offset+30,offset+30+nameLength),xlsx.toString("utf8",start,start+length));
    offset=start+length;
  }
  assert.ok(files.has("[Content_Types].xml"));
  const sheet=files.get("xl/worksheets/sheet1.xml");
  assert.match(sheet,/본문 \(2\)/);
  assert.match(sheet,/본문 \(3\)/);
  assert.match(sheet,/t="inlineStr".*?=1\+1/);
  assert.match(sheet,/검증한 한글, &quot;인용&quot;/);
  assert.equal((sheet.match(/한/g)??[]).length,33002);
});
