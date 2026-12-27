'use strict';
let kernel;
// The cache is an optimization only. An address completely determines its growth.
const plants=new Map();
// A viewport needs just the crossing pieces of adjacent plants. Retain
// these smaller records longer than the complete interior of each plant.
const borders=new Map();
function fringe(x,y){
  const key=x+','+y;
  const cached=borders.get(key);
  if(!cached)return population(x,y).fringe;
  borders.delete(key);borders.set(key,cached);
  return cached;
}
function population(x,y){
  const key=x+','+y;
  if(plants.has(key)){
    const hit=plants.get(key);plants.delete(key);plants.set(key,hit);
    return hit;
  }
  const plant=scene(x.toString(),y.toString(),kernel,null,!!previewAtlas);
  plants.set(key,plant);
  if(plants.size>24)plants.delete(plants.keys().next().value);
  borders.set(key,plant.fringe);
  if(borders.size>96)borders.delete(borders.keys().next().value);
  return plant;
}
function neighbor(c,step,n){
  if(!n)return c+BigInt(step);
  const width=BigInt(n);
  const pos=(c%width+width)%width;
  return c-pos+(pos+BigInt(step)+width)%width;
}
function assemble(x,y,repeat,preview=null){
  const owner=population(x,y);
  const neighbors=[];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    if(!i&&!j)continue;
    const other=fringe(neighbor(x,i,repeat),neighbor(y,j,repeat));
    const patch=other.get(-i-3*j);
    if(patch)neighbors.push({dx:i*N,dy:j*N,patch});
  }
  return {markup:body(owner,neighbors,preview),count:owner.count};
}
self.onmessage=async function build(event){
  if(event.data.atlas){previewAtlas=loadAtlas(event.data.atlas);return}
  const [x,y,repeat=0,version=0,side=0]=event.data;
  if(!kernel)kernel=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),function byte(s){return s.charCodeAt(0)}))).exports;
  const preview=side&&!repeat&&(x!=='0'||y!=='0')?{}:null;
  const response={key:x+','+y,repeat,version,...assemble(BigInt(x),BigInt(y),repeat,preview)};
  if(preview&&previewAtlas){
    const atlas=await previewAtlas;
    if(atlas){
      try{
        response.bitmap=paintPreview(atlas,preview.sources,side);
        self.postMessage(response,[response.bitmap]);
        return;
      }catch(error){
        previewSurfaces=null;previewAtlas=null;
        delete response.bitmap;
      }
    }
  }
  self.postMessage(response);
};
