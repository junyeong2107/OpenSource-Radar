import { mountIntro } from "/phase64-intro.js";
import { mountWorkspace } from "/phase64-archive.js";
import { setupScenes } from "/phase64-scenes.js";

const names = {discovery:"기술 탐색",research:"연결 연구",workspace:"연구 보관함"};
const mounts = new Map();

async function mountScene(name) {
  if (name==="intro") {
    mountIntro(document.getElementById("intro"));
    return;
  }
  if (!Object.hasOwn(names,name)) return;
  const section = document.getElementById(name);
  document.getElementById("front-current").textContent=names[name];
  if (mounts.has(name)) return mounts.get(name);
  const readiness = Promise.resolve().then(async () => {
    if(name==="workspace") return mountWorkspace(section);
    if(name==="discovery") return (await import("/phase64-lab.js")).mountDiscovery(section);
    return (await import("/phase64-research.js")).mountResearch(section);
  }).catch(() => {
    mounts.delete(name);
    section.innerHTML='<p>작업 영역을 불러오지 못했습니다. <button type="button" class="front-button">다시 시도</button></p>';
    section.querySelector("button").addEventListener("click",()=>mountScene(name),{once:true});
  });
  mounts.set(name, readiness);
  return readiness;
}

setupScenes(mountScene);
