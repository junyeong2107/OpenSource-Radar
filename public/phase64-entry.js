if (/^#(?:discovery|research|workspace)$/.test(location.hash)) {
  document.documentElement.setAttribute("data-workspace-entry", "");
}
