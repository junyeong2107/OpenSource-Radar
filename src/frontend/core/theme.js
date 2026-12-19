import {$} from "../common/format.js";

function setupTheme() {
  const themePreference=matchMedia("(prefers-color-scheme: dark)");
  function useTheme(theme) {
    const labels={auto:"시스템",light:"라이트",dark:"다크"};
    document.documentElement.dataset.theme=theme;
    document.documentElement.dataset.workspacePalette=theme==="auto" ? (themePreference.matches?"dark":"light") : theme;
    $("#theme").textContent=labels[theme];
    $("#theme").setAttribute("aria-label","현재 "+labels[theme]+" 테마. 눌러서 테마 변경");
  }
  const themes=["auto","light","dark"];
  const savedTheme=localStorage.getItem("radar-theme");
  useTheme(themes.includes(savedTheme)?savedTheme:"dark");
  themePreference.addEventListener("change",()=>{if(document.documentElement.dataset.theme==="auto")useTheme("auto");});
  $("#theme").addEventListener("click",()=>{
    const current=document.documentElement.dataset.theme;
    const next=themes[(themes.indexOf(current)+1)%themes.length];
    useTheme(next);localStorage.setItem("radar-theme",next);
  });
}

export {setupTheme};
