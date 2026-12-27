'use strict';
let kernel;
self.onmessage=function makeTile(event){
  const [x,y]=event.data;
  if(!kernel)kernel=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),function byte(s){return s.charCodeAt(0)}))).exports;
  const garden=scene(x,y,kernel);
  self.postMessage({key:x+','+y,markup:body(garden),count:garden.count});
};
