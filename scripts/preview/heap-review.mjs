import {readFile, readdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const directory=process.argv[2] ?? 'dist/review-soak';
const files=(await readdir(directory)).filter(name=>name.endsWith('.heapsnapshot'));
const reports=[];
for (const file of files) {
  const heap=JSON.parse(await readFile(join(directory,file),'utf8'));
  const {meta}=heap.snapshot;
  const nodes=heap.nodes;
  const edges=heap.edges;
  const nodeWidth=meta.node_fields.length;
  const edgeWidth=meta.edge_fields.length;
  const at=key=>meta.node_fields.indexOf(key);
  const edgeAt=key=>meta.edge_fields.indexOf(key);
  const nodeTypes=meta.node_types[at('type')];
  const edgeTypes=meta.edge_types[edgeAt('type')];
  const name=node=>heap.strings[nodes[node*nodeWidth+at('name')]];
  const type=node=>nodeTypes[nodes[node*nodeWidth+at('type')]];
  const count=nodes.length/nodeWidth;
  const starts=new Uint32Array(count+1);
  for (let index=0;index<count;index++) starts[index+1]=starts[index]+nodes[index*nodeWidth+at('edge_count')]*edgeWidth;
  const detachedness=at('detachedness');
  const targets=[];
  const totals={};
  const renderer={textNodes:0,undoSteps:0,networkResources:0,textBehindUndo:0};
  const undoText=new Set();
  const allDetached={total:0,domOrSvg:0};
  const track=/^(?:ResizeObserver|IntersectionObserver|AbortController|AbortSignal|Promise|SVG\w*Element|HTML\w*Element)$/;
  for (let index=0;index<count;index++) {
    const label=name(index);
    const kind=type(index);
    if(kind==='native'){
      if(label==='Text')renderer.textNodes++;
      if(label==='blink::UndoStep')renderer.undoSteps++;
      if(label==='blink::NetworkResourcesData::ResourceData')renderer.networkResources++;
      if(label==='blink::RemoveNodeCommand'){
        for(let offset=starts[index];offset<starts[index+1];offset+=edgeWidth){
          const target=edges[offset+edgeAt('to_node')]/nodeWidth;
          if(name(target)==='Text')undoText.add(target);
        }
      }
    }
    const detached=(detachedness>=0 && nodes[index*nodeWidth+detachedness]===2) || label.startsWith('Detached ');
    if (detached) {
      allDetached.total++;
      if ((kind==='native' || kind==='object') && /HTML|SVG|<[^>]+>|text node/i.test(label)) allDetached.domOrSvg++;
      if (kind==='native' || kind==='object') targets.push(index);
    }
    if (['native','object'].includes(kind) && track.test(label)) totals[label]=(totals[label]??0)+1;
  }
  // Compute one shortest path from GC roots, ignoring weak references.
  const previous=new Int32Array(count).fill(-1);
  const via=new Int32Array(count);
  const queue=new Int32Array(count);
  queue[0]=0;
  previous[0]=0;
  let end=1;
  for (let start=0;start<end;start++) {
    const index=queue[start];
    for (let offset=starts[index];offset<starts[index+1];offset+=edgeWidth) {
      const kind=edgeTypes[edges[offset+edgeAt('type')]];
      if (kind==='weak') continue;
      const to=edges[offset+edgeAt('to_node')]/nodeWidth;
      if (previous[to]>=0) continue;
      previous[to]=index;
      via[to]=offset;
      queue[end++]=to;
    }
  }
  function retainingPath(node) {
    if (previous[node]<0) return [];
    const steps=[];
    for (let index=node;index!==0 && steps.length<18;index=previous[index]) {
      const from=previous[index];
      const offset=via[index];
      const kind=edgeTypes[edges[offset+edgeAt('type')]];
      const value=edges[offset+edgeAt('name_or_index')];
      steps.push({from:type(from)+':'+name(from), edge:`${kind}:${['element','hidden'].includes(kind)?value:heap.strings[value]}`, to:type(index)+':'+name(index)});
    }
    return steps.reverse();
  }
  const examples=[];
  const seen=new Set();
  for (const target of targets) {
    const label=name(target);
    if (seen.has(label)) continue;
    seen.add(label);
    examples.push({node:label,path:retainingPath(target)});
    if (examples.length===12) break;
  }
  renderer.textBehindUndo=undoText.size;
  const editorReference=renderer.textBehindUndo?retainingPath(undoText.values().next().value):[];
  reports.push({file,nodeCount:count,allDetached,renderer,trackedObjects:totals,examples,editorReference});
}
await writeFile(join(directory,'heap-review.json'),JSON.stringify(reports,null,2));
for (const {file,nodeCount,allDetached,renderer} of reports) console.log(JSON.stringify({file,nodeCount,allDetached,renderer}));
