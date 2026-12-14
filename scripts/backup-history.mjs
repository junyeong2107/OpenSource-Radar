import {createHash} from "node:crypto";
import {lstatSync,mkdirSync,readFileSync} from "node:fs";
import {homedir} from "node:os";
import {join,resolve} from "node:path";
import {DatabaseSync} from "node:sqlite";

const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const priority={failed:0,unverified:1,invalid:2,verified:3};
const historyPath=resolve(process.env.RADAR_BACKUP_HISTORY_DIR ??
  join(process.env.LOCALAPPDATA || join(homedir(),".local","state"),"OpenSourceRadar","backup-history"));

function privatePath(path,kind) {
  const info=lstatSync(path,{throwIfNoEntry:false});
  if (!info) return;
  if (!info[kind]() || (process.getuid && (info.uid!==process.getuid() || (info.mode&0o077)!==0))) {
    throw new Error("백업 이력은 본인만 접근 가능한 로컬 폴더와 파일을 사용해야 합니다.");
  }
}

function openHistory() {
  mkdirSync(historyPath,{recursive:true,mode:0o700});
  privatePath(historyPath,"isDirectory");
  const file=join(historyPath,"history.sqlite");
  privatePath(file,"isFile");
  // SQLite journal files must inherit private permissions on POSIX.
  process.umask(0o077);
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS backups (
      id TEXT PRIMARY KEY, checked_at TEXT NOT NULL,
      score INTEGER NOT NULL, metadata TEXT NOT NULL
    );`);
  return db;
}

const checkedAt=()=>new Date().toISOString();
async function inspect(path,register) {
  let bytes;
  try { bytes=readFileSync(path); }
  catch { return {
    id:"read-"+digest(resolve(path)),status:"failed",checkedAt:checkedAt(),reason:"파일 읽기 실패",
  }; }
  const id=digest(bytes);
  const entry={id,fileSha256:id,bytes:bytes.length,checkedAt:checkedAt()};
  let manifest;
  try { manifest=JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/,"")); }
  catch { return {...entry,status:"invalid",reason:"JSON 형식 오류"}; }
  if (manifest?.format!=="opensource-radar-backup" || manifest.schemaVersion!==1 ||
      !/^[0-9a-f]{64}$/.test(manifest.checksum??"")) {
    return {...entry,status:"invalid",reason:"백업 형식 또는 체크섬 필드 오류"};
  }
  entry.createdAt=typeof manifest.createdAt==="string" && Number.isFinite(Date.parse(manifest.createdAt))
    ? new Date(manifest.createdAt).toISOString() : null;
  entry.dataChecksum=manifest.checksum;
  if (register) return {...entry,status:"unverified"};
  try {
    const {verifyBackup}=await import("./verify-backup.mjs");
    const {fileSha256,...verification}=await verifyBackup(bytes);
    return {...entry,status:verification.verified?"verified":"invalid",verification};
  } catch(error) {
    const invalid=[400,413,422].includes(error.status);
    return {...entry,status:invalid?"invalid":"failed",
      reason:invalid?"백업 무결성 또는 복구 검증 실패":"복구 검증 도구 실행 실패"};
  }
}

async function run(args) {
  const listing=args.length===0;
  const register=args[0]==="--register";
  if (!listing && (args.length!==(register?2:1) || args.at(-1).startsWith("--"))) {
    throw new Error('사용법: npm run backup:history -- [--register] ["백업.json"]');
  }
  const entry=listing ? null : await inspect(args.at(-1),register);
  const db=openHistory();
  try {
    if (listing) {
      return db.prepare("SELECT metadata FROM backups ORDER BY checked_at DESC, id").all()
        .map(row=>JSON.parse(row.metadata));
    }
    db.prepare(`INSERT INTO backups VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      checked_at=excluded.checked_at, score=excluded.score, metadata=excluded.metadata
      WHERE excluded.score>backups.score`).run(entry.id,entry.checkedAt,priority[entry.status],JSON.stringify(entry));
    if (entry.status==="invalid" || entry.status==="failed") process.exitCode=1;
    return JSON.parse(db.prepare("SELECT metadata FROM backups WHERE id=?").get(entry.id).metadata);
  } finally { db.close(); }
}

try { console.log(JSON.stringify(await run(process.argv.slice(2)),null,2)); }
catch(error) {
  console.error(error.code ? "로컬 백업 이력을 저장하거나 조회하지 못했습니다." : error.message);
  process.exitCode=1;
}
