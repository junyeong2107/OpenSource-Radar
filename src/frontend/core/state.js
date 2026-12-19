const isOwner=document.documentElement.hasAttribute("data-radar-owner");
const ownerActions=new Set(["create","new-project","edit-project","edit-evaluation","new-report","new-idea","edit-idea","new-relation","toggle-watch","idea-history","restore"]);

const toQuery = q => q.size ? "?" + q : "";

const query = () => new URLSearchParams(location.search);

const ideaViews={"/applications":"application","/combinations":"combination","/monetization":"monetization"};
function projectParams(path) {
  const params=query();
  params.set("view",path.slice(1));
  return params;
}

export {ideaViews, isOwner, ownerActions, projectParams, query, toQuery};
