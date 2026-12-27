import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=Function(readFileSync('bundle.js','utf8')+';return workerCode+repeatCode')();
const wasm=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('field.wasm'))).exports;
const api=Function('self','wasm',source+';kernel=wasm;return {prepareCanopy,growOpenings,renderRepeat,transform,canFork,breakRuns,assemble,flowerRuns,material}')( {},wasm );

// This diagonal does not lie on a compass axis. Two legs cross different
// tile boundaries. Without periodic neighbor images the triple disappears.
const row=[{x:1000,y:920,index:0},{x:30,y:45,index:1},{x:128,y:238,index:2}];
const runs=api.flowerRuns(row,1068);
function throughCorner(t){return t.a===row[1]&&t.b!==t.c}
assert(runs.triples.some(throughCorner));

function verifyGrowth(model,print){
  const rows=new Map(),attached=new Set(model.axes);
  let total=0;
  for(const count of print.added)total+=count;
  assert.equal(total,print.growth.length);
  for(const a of print.growth){
    assert(attached.has(a.parent));
    if(!rows.has(a.parent)){
      const copy=a.parent.nodes.map(function clone(node){return {...node}});
      rows.set(a.parent,copy);
    }
    const nodes=rows.get(a.parent);
    const node=nodes.find(function atOrigin(o){return o.p===a.origin});
    assert(node&&!node.paired&&!node.child&&api.canFork(nodes,node));
    node.child=true;
    const u=api.transform(a.parent,a.origin),v=a.points[0];
    assert(Math.hypot(u.x-v.x,u.y-v.y)<1e-8);
    const launch=(v.a-a.origin.a-a.parent.a)*-node.side;
    assert(launch>=.639999&&launch<=1.180001);
    assert(a.depth<3);
    let terminal=false;
    for(const part of a.parts){
      assert(part.part==='wood'||part.leaf);
      if(part.leaf&&part.p===a.points.at(-1))terminal=true;
    }
    assert(terminal);
    for(let j=1;j<a.nodes.length;j++)assert.equal(a.nodes[j].side,-a.nodes[j-1].side);
    attached.add(a);
  }
}

function oranges(model,snapshot){
  const points=[];
  for(const head of model.heads){
    const shape=snapshot.overrides.get(head)||head;
    if(head.l<3&&api.material(shape.id)==='orange'){
      points.push({...api.transform(head.axis,head.p),index:points.length});
    }
  }
  assert.equal(points.length,3);
  return api.flowerRuns(points,1068).triples;
}
for(const [key,n] of [['0,-1',1],['0,0',1],['-2,-2',2],['3,3',3]]){
  const [x,y]=key.split(',').map(BigInt);
  const garden=api.assemble(x,y,0).markup;
  const job=api.prepareCanopy(key,n,wasm);
  const {model}=job;
  for(const a of model.axes){
    if(!a.parent)continue;
    const u=api.transform(a,a.points[0]),v=api.transform(a.parent,a.points[0]);
    assert(Math.hypot(u.x-v.x,u.y-v.y)<1e-8);
  }
  const grown=api.growOpenings(job,wasm,null);
  verifyGrowth(model,grown);
  const result=api.breakRuns(model,n,grown);
  assert(result.energy<=result.before);
  assert.equal(result.growth,grown.growth);
  const before=[],after=[];
  for(const o of model.organs){
    const a=grown.overrides.get(o)||o,b=result.overrides.get(o)||o;
    if(o.leaf||o.l>=3||a.length<15||a.id.startsWith('cup-'))assert.equal(a,b);
    assert.equal(a.length,b.length);
    assert.equal(a.a,b.a);
    assert.equal(a.width,b.width);
    before.push(a.id);after.push(b.id);
  }
  assert.deepEqual(before.sort(),after.sort());
  if(key==='0,-1'){
    assert(grown.growth.length>0);
    assert(oranges(model,grown).some(function straight(t){return t.cost>1}));
    assert(oranges(model,result).every(function bent(t){return t.cost<.1}));
  }
  const records=api.renderRepeat(model,n,result);
  assert.equal(records.length,n*n);
  for(const r of records){
    assert(!/NaN|Infinity|undefined/.test(r.markup));
    assert.equal((r.markup.match(/id="plane-/g)||[]).length,12);
  }
  assert.equal(api.assemble(x,y,0).markup,garden);
  console.log('Verified repeat',key,n,'×',n);
}
