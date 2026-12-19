import {toQuery} from "./state.js";

async function api(path,input) {
  const response=await fetch(path,input===undefined?undefined:{method:"POST",headers:{"content-type":"application/json"},
    body:input instanceof Blob?input:JSON.stringify(input)});
  const ct=response.headers.get("content-type")??"";
  if(!ct.includes("application/json"))throw new Error("데이터 저장소 응답을 읽을 수 없습니다. ChatGPT 로그인 상태를 확인해 주세요.");
  const payload=await response.json();
  if(!response.ok) throw new Error(payload.error??"데이터를 요청하지 못했습니다.");
  return payload;
}

async function allPages(path,params) {
  const q=new URLSearchParams(params), items=[];
  for(let page=1;;page++) {
    q.set("page",page);
    const result=await api(path+toQuery(q));
    items.push(...result.items);
    if(!result.hasNext) return items;
  }
}

export {allPages, api};
