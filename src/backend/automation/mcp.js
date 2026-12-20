import {HttpError, headers, readJson, respond} from "../core/http.js";
import {object} from "../core/serialization.js";
import {readRadar, readTool} from "./read.js";
import {summary} from "./runs.js";
import {write} from "../database/write.js";

const mcpTools = [
  {name:"radar_status",description:"OpenSource Radar의 저장 건수와 최근 실행 상태를 읽습니다.",inputSchema:{type:"object",properties:{}}},
  {name:"radar_write",description:"실제 GitHub 분석 자료와 실행 기록을 기존 비공개 사이트에 저장합니다. /integration.md 입력 계약을 사용합니다. 같은 requestId 및 입력의 재시도는 한 번만 저장됩니다.",
    inputSchema:{type:"object",required:["schemaVersion","requestId"],properties:{
      schemaVersion:{type:"integer",const:1},requestId:{type:"string"},
      ...Object.fromEntries(["projects","reports","ideas","relations","runs"].map(k=>[k,{type:"array",items:{type:"object"}}])),
    },additionalProperties:false}},
  readTool,
];

async function mcp(req,db,isOwner) {
  const packet = await readJson(req);
  const requestId = packet?.id ?? null;
  const result = (value) => respond({jsonrpc:"2.0",id:requestId,result:value});
  const error = (code,message) => respond({jsonrpc:"2.0",id:requestId,error:{code,message}});
  if (!object(packet) || packet.jsonrpc !== "2.0" || typeof packet.method !== "string") return error(-32600,"Invalid Request");
  const capabilities = {tools:{}};
  const serverInfo = {name:"OpenSource Radar",version:"1.0.0"};
  if (packet.method === "server/discover") return result({supportedVersions:["2026-07-28"],capabilities,serverInfo});
  if (packet.method === "initialize") return result({protocolVersion:packet.params?.protocolVersion ?? "2026-07-28",capabilities,serverInfo});
  if (packet.method.startsWith("notifications/")) return new Response(null,{status:202,headers});
  if (packet.method === "ping") return result({});
  if (packet.method === "tools/list") return result({tools:mcpTools});
  if (packet.method !== "tools/call") return error(-32601,"Method not found");
  const name = packet.params?.name;
  const content = (value,isError) => result({content:[{type:"text",text:JSON.stringify(value)}],isError});
  if (!mcpTools.some(t => t.name === name)) return content({error:"알 수 없는 도구입니다."},true);
  if (!isOwner) return content({error:"사이트 소유자만 이용할 수 있습니다.",status:403},true);
  try {
    const args=packet.params?.arguments;
    if (name==="radar_status") return content(await summary(db),false);
    if (name==="radar_read") return content(await readRadar(db,args),false);
    return content(await write(db,args),false);
  } catch (err) {
    if (!(err instanceof HttpError)) console.error("radar_mcp_error",err.message);
    return content({error:err instanceof HttpError ? err.message : "저장소 처리 중 오류가 발생했습니다.",status:err.status ?? 500},true);
  }
}

export {mcp};
