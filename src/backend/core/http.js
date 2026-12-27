const fail = (message, status = 400) => { throw new HttpError(message, status); };
class HttpError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
};
const respond = (data, status = 200) => Response.json(data, {status, headers});

async function readJson(req, limit = 1000000) {
  const mediaType = req.headers.get("content-type")?.split(";",1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") fail("application/json 형식이 필요합니다.",415);
  if (Number(req.headers.get("content-length")) > limit) fail("전송 용량을 초과했습니다.",413);
  const reader = req.body?.getReader();
  if (!reader) fail("JSON 입력이 필요합니다.");
  const chunks = [];
  let length = 0;
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      fail("전송 용량을 초과했습니다.",413);
    }
    chunks.push(value);
  }
  const data = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk,offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(data)); }
  catch { fail("JSON 입력을 읽을 수 없습니다."); }
}

async function measuredRead(db, handler, params) {
  if (params.get("metrics")!=="1") return respond(await handler(db,params));
  const start=performance.now();
  let rows=0, statements=0, measured=0;
  const capture = result => {
    statements++;
    if (typeof result.meta?.rows_read==="number") {
      rows+=result.meta.rows_read; measured++;
    }
    return result;
  };
  const wrapped = new WeakMap();
  function observe(statement) {
    const proxy={bind:(...args)=>observe(statement.bind(...args)),all:async()=>capture(await statement.all())};
    wrapped.set(proxy,statement);
    return proxy;
  }
  const source={
    prepare:sql=>observe(db.prepare(sql)),
    batch:async queries=>(await db.batch(queries.map(query=>wrapped.get(query)))).map(capture),
  };
  const payload=await handler(source,params);
  const metrics=[`worker;dur=${(performance.now()-start).toFixed(2)}`,`sql_statements;desc="${statements}"`];
  if (statements && statements===measured) metrics.push(`d1_rows;desc="${rows}"`);
  return Response.json(payload,{headers:{...headers,"server-timing":metrics.join(", ")}});
}

export {HttpError, fail, headers, measuredRead, readJson, respond};
