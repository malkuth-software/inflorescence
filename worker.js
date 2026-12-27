'use strict';
let kernel;
// The cache is an optimization only. An address completely determines its growth.
const plants=new Map();
function population(x,y){
  const key=x+','+y;
  if(plants.has(key)){
    const hit=plants.get(key);plants.delete(key);plants.set(key,hit);
    return hit;
  }
  const plant=scene(x.toString(),y.toString(),kernel);
  plants.set(key,plant);
  if(plants.size>32)plants.delete(plants.keys().next().value);
  return plant;
}
function neighbor(c,step,n){
  if(!n)return c+BigInt(step);
  const width=BigInt(n);
  const pos=(c%width+width)%width;
  return c-pos+(pos+BigInt(step)+width)%width;
}
function assemble(x,y,repeat){
  const owner=population(x,y);
  const neighbors=[];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    if(!i&&!j)continue;
    const other=population(neighbor(x,i,repeat),neighbor(y,j,repeat));
    const patch=other.fringe.get(-i-3*j);
    if(patch)neighbors.push({dx:i*N,dy:j*N,patch});
  }
  return {markup:body(owner,neighbors),count:owner.count};
}
self.onmessage=function build(event){
  const [x,y,repeat=0,version=0]=event.data;
  if(!kernel)kernel=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),function byte(s){return s.charCodeAt(0)}))).exports;
  self.postMessage({key:x+','+y,repeat,version,...assemble(BigInt(x),BigInt(y),repeat)});
};
