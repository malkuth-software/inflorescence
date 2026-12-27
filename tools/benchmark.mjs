// Run in Node. Reuse the production worker without measuring the browser's
// rasterizer or downloads. Supply an earlier build directory to compare.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

function workerAt(dir){
  const bundle=readFileSync(dir+'/bundle.js','utf8');
  const source=Function(bundle+';return workerCode')();
  const wasm=readFileSync(dir+'/field.wasm');
  const kernel=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
  return Function('self','wasm',source+';kernel=wasm;return {assemble,plants,borders:typeof borders==="undefined"?null:borders}')({},kernel);
}

function measure(worker){
  const route=[];
  for(let y=-2;y<=1;y++)for(let x=-2;x<=2;x++)route.push([BigInt(x),BigInt(y)]);
  const hash=createHash('sha256');
  const elapsed=[];
  for(let pass=0;pass<6;pass++){
    worker.plants.clear();
    worker.borders?.clear();
    const start=performance.now();
    for(const [x,y] of route){
      const cell=worker.assemble(x,y,0);
      if(pass===0)hash.update(cell.markup);
    }
    if(pass>0)elapsed.push(performance.now()-start);
  }
  for(let n=1;n<=3;n++){
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const cell=worker.assemble(BigInt(x),BigInt(y),n);
      hash.update(cell.markup);
    }
  }
  elapsed.sort(function ascending(a,b){return a-b});
  console.log('20 live squares, warm median (ms):',elapsed[2].toFixed(1));
  return hash.digest('hex');
}

const current=measure(workerAt('.'));
console.log('34 live and repeat SVG bodies, SHA-256:',current);
if(process.argv[2]){
  const previous=measure(workerAt(process.argv[2]));
  assert.equal(current,previous);
  console.log('All samples match.');
}
