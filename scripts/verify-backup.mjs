import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {isDeepStrictEqual} from "node:util";
import {DatabaseSync} from "node:sqlite";
import {backup,restore} from "../dist/server/index.js";

function sqliteBinding(database) {
  function prepare(sql, args=[]) {
    return {
      bind:(...values)=>prepare(sql,values),
      first:async()=>database.prepare(sql).get(...args),
      execute() {
        const statement=database.prepare(sql);
        return statement.columns().length ? {results:statement.all(...args)} : statement.run(...args);
      },
    };
  }
  return {prepare,async batch(statements) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const results=statements.map(statement=>statement.execute());
      database.exec("COMMIT");
      return results;
    } catch(error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }};
}

export async function verifyBackup(bytes) {
  let original;
  try {
    original=JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/,""));
  }
  catch { throw new Error("백업 JSON 형식이 올바르지 않습니다."); }
  const database=new DatabaseSync(":memory:",{enableForeignKeyConstraints:true});
  try {
    database.exec(readFileSync(new URL("../drizzle/0000_radar.sql",import.meta.url),"utf8"));
    const binding=sqliteBinding(database);
    const restored=await restore(binding,original,{local:true});
    const integrity=database.prepare("PRAGMA integrity_check").all();
    const integrityOk=integrity.length===1&&integrity[0].integrity_check==="ok";
    const foreignKeysOk=!database.prepare("PRAGMA foreign_key_check").get();
    const roundTrip=await backup(binding);
    const exported=JSON.parse(JSON.stringify(roundTrip.tables));
    const tables=Object.entries(restored.counts).map(([name,expected])=>({
      name,expected,restored:exported[name].length,
      matches:isDeepStrictEqual(original.tables[name],exported[name]),
    }));
    return {
      fileSha256:createHash("sha256").update(bytes).digest("hex"),
      checksumValid:true,checksumMatchesRestore:original.checksum===roundTrip.checksum,
      integrityOk,foreignKeysOk,tables,
      verified:integrityOk&&foreignKeysOk&&original.checksum===roundTrip.checksum&&tables.every(table=>table.matches),
    };
  } finally { database.close(); }
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length!==3) {
    console.error('사용법: npm run verify:backup -- "백업.json"');
    process.exitCode=1;
  } else {
    try {
      const result=await verifyBackup(readFileSync(process.argv[2]));
      console.log(JSON.stringify(result,null,2));
      if (!result.verified) process.exitCode=1;
    } catch(error) {
      console.error(error.code ? "백업 파일을 읽거나 검증 도구를 실행하지 못했습니다." : error.message);
      process.exitCode=1;
    }
  }
}
