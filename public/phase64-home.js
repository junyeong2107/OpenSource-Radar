import { mountIntro } from "/phase64-intro.js";
import { mountWorkspace } from "/phase64-archive.js";
import { setupScenes } from "/phase64-scenes.js";
import { connectPageNavigation, loadPage, rememberContent, updatePageToolbar } from "/radar.js";

const mounts = new Map();

async function mountScene(name) {
  if (name==="intro") {
    mountIntro(document.getElementById("intro"));
    return;
  }
  const section = document.getElementById(name);
  if (mounts.has(name)) return name==="workspace" ? mountWorkspace(section) : mounts.get(name);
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

connectPageNavigation(setupScenes(mountScene, {loadPage, rememberContent, updatePageToolbar}));
