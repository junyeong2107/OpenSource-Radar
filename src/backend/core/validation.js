import {fail} from "./http.js";
import {object} from "./serialization.js";

const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/;
const repoPattern = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/;
function str(v, key, max = 6000) {
  if (typeof v !== "string" || v.length > max) fail(key + " 입력이 올바르지 않습니다.");
  return v.trim();
}
function required(v, key, max) {
  const s = str(v, key, max);
  if (!s) fail(key + " 값을 입력해 주세요.");
  return s;
}
function id(v, key) {
  if (typeof v !== "string" || !idPattern.test(v)) fail(key + " 식별자가 올바르지 않습니다.");
  return v;
}
function repo(v) {
  if (typeof v !== "string" || !repoPattern.test(v) || [".",".."].includes(v.split("/")[1])) fail("GitHub 저장소를 소유자/저장소 형식으로 입력해 주세요.");
  return v;
}
function choice(v, options, key) {
  if (!options.includes(v)) fail(key + " 값이 올바르지 않습니다.");
  return v;
}
function date(v, key) {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v) || !Number.isFinite(Date.parse(v))) fail(key + "에 시간대가 포함된 날짜를 입력해 주세요.");
  const [year, month, day] = v.slice(0,10).split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year,month,0)).getUTCDate()) fail(key + " 날짜가 올바르지 않습니다.");
  return new Date(v).toISOString();
}
function number(v, key, max, integer = true) {
  if (v === null) return v;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max || (integer && !Number.isInteger(v))) fail(key + " 수치가 올바르지 않습니다.");
  return v;
}
function list(v, key, max = 25) {
  if (!Array.isArray(v) || v.length > max) fail(key + " 항목은 최대 " + max + "개입니다.");
  return v;
}
function record(v, key) {
  if (!object(v)) fail(key + " 형식이 올바르지 않습니다.");
  return v;
}
function sources(v) {
  return list(v,"출처").map(s => {
    record(s,"출처");
    let u;
    try { u = new URL(s.url); } catch { fail("출처 URL이 올바르지 않습니다."); }
    if (!["https:","http:"].includes(u.protocol) || u.username || u.password || u.href.length > 2000) fail("출처 URL이 올바르지 않습니다.");
    return {url:u.href, label:s.label ? str(s.label,"출처 이름",300) : u.hostname};
  });
}

export {choice, date, id, list, number, record, repo, required, sources, str};
