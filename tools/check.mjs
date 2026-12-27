import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const runtime=runInNewContext(readFileSync('bundle.js','utf8')+'\n;({scene,body,signature,workerCode})');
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
  const edge=runtime.signature('x',String(i));
  assert.notDeepEqual(edge,runtime.signature('x',String(i+1)));
  assert.equal(tile(i,-i),tile(i,-i));
}
console.log('Independent of visit order. All 12 planes are present, including after revisits.');

assert(a.includes('filter="url(#leaf-gold)"'));
assert(!b.includes('leaf-gold'));
const floral=a.split('id="letter-flowers"')[1];
assert(!floral.includes('filter='));
assert.equal((floral.match(/<use /g)||[]).length,296);
assert.equal((a.split('id="letter-leaves"')[1].split('</g>')[0].match(/<use /g)||[]).length,777);
