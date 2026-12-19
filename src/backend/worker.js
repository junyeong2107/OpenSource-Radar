import {authorizeRead} from "./core/access.js";
import {readRoute, staticResponse, writeRoute} from "./core/router.js";
import {HttpError, respond} from "./core/http.js";

function createWorker(assets) {
  return {
    async fetch(req, env) {
      const url = new URL(req.url);
      const path = url.pathname;
      try {
        const {isOwner, redirect} = authorizeRead(path,url,req,env);
        if (redirect) return redirect;
        let response;
        if (req.method === "POST") response = await writeRoute(env.DB,path,req,url,isOwner);
        if (req.method === "GET" || req.method === "HEAD") {
          response = staticResponse(assets,path,req,isOwner) ?? await readRoute(env.DB,path,url,isOwner);
        }
        return response ?? respond({error:"요청한 주소를 찾을 수 없습니다."},404);
      } catch (error) {
        if (!(error instanceof HttpError)) console.error("radar_request_error",path,error.message);
        return respond({error:error instanceof HttpError ? error.message : "저장소 처리 중 오류가 발생했습니다."},error.status ?? 500);
      }
    },
  };
}

export {createWorker};
