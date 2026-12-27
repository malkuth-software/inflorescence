import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const runtime=runInNewContext(readFileSync('bundle.js','utf8')+'\n;({scene,body,workerCode})');
const binary=Buffer.from(runtime.workerCode.match(/binary="([^"]+)"/)[1],'base64');
assert(binary.equals(readFileSync('field.wasm')));
const kernel=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
function tile(x,y){
  const result=runtime.scene(String(x),String(y),kernel);
  assert.equal(result.layers.length,12);
  assert.equal(result.home,x===0&&y===0);
  const markup=runtime.body(result);
  assert(!/NaN|undefined|Infinity/.test(markup));
  return markup;
}
const a=tile(0,0),b=tile(1,0);
assert.notEqual(a,b);
assert.equal(b,tile(1,0));
assert.equal(a,tile(0,0));
for(let i=-4;i<=4;i++){
  assert.equal(tile(i,-i),tile(i,-i));
}
console.log('Independent of visit order. All 12 planes are present, including after revisits.');

assert(a.includes('filter="url(#leaf-gold)"'));
assert(!b.includes('leaf-gold'));
const floral=a.split('id="letter-flowers"')[1];
assert(!floral.includes('filter='));
assert.equal((floral.match(/<use /g)||[]).length,296);
assert.equal((a.split('id="letter-leaves"')[1].split('</g>')[0].match(/<use /g)||[]).length,777);
const frames=runInNewContext(readFileSync('export.js','utf8')+'\n;({members,originKey,layout})',{N:1068});
assert.equal(frames.originKey('-1,4',3),'-3,3');
assert.equal(frames.originKey('100000000000000000000,-1',2),'100000000000000000000,-2');
assert.equal(frames.members('0,0',3)[8],'2,2');
const four=frames.layout([{markup:a},{markup:b},{markup:tile(0,1)},{markup:tile(1,1)}],2);
assert.equal((four.match(/id="cell\d+-plane-/g)||[]).length,48);
const worker=runInNewContext(runtime.workerCode+'\n;kernel=testKernel;({assemble,neighbor,population})',{self:{},testKernel:kernel});
for(const span of [1,2,3]){
  for(const k of [-19n,-3n,0n,4n,17n]){
    const next=worker.neighbor(k,1,span);
    assert.equal(worker.neighbor(next,-1,span),k);
    assert.equal(worker.neighbor(k,span,span),k);
  }
}
assert.equal(worker.neighbor(0n,-1,0),-1n);
const owner=worker.population(1n,0n);
const printed=worker.assemble(1n,0n,1);
const live=worker.assemble(1n,0n,0);
assert.notEqual(live.markup,printed.markup);
assert.equal(printed.markup,worker.assemble(1n,0n,1).markup);
for(const [index,fringe] of owner.fringe){
  const j=Math.round(index/3),i=index-3*j;
  const adjacent=worker.assemble(1n+BigInt(i),BigInt(j),0);
  const piece=fringe.flatMap(function flatten(l){return l.wood.concat(l.leaves,l.tips)})[0];
  assert(adjacent.markup.includes(piece));
  assert(printed.markup.includes(piece));
}

for(let j=-1;j<=1;j++)for(let i=-2;i<=2;i++){
  const g=runtime.scene(String(i),String(j),kernel);
  assert(g.layers.every(function live(l){return l.tips.length>0}));
}
console.log('Selection size, negative addresses, shared seam policy and active layers passed.');
