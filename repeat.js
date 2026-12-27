'use strict';
// A dedicated worker owns one proof. The sampled browser render includes
// all twelve planes. The final flower exchanges happen after growth so
// their color has no influence on the placement of any leaf.
let canopy;
self.onmessage=function repeatJob(event){
  try{
    if(!canopy){
      kernel=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),function byte(s){return s.charCodeAt(0)}))).exports;
      const {key,n}=event.data;
      canopy=prepareCanopy(key,n,kernel);
      const records=renderRepeat(canopy.model,n,canopy.base);
      self.postMessage({type:'sample',records});
      return;
    }
    const {model,n}=canopy;
    const grown=growOpenings(canopy,kernel,event.data.proof);
    const final=breakRuns(model,n,grown);
    const records=renderRepeat(model,n,final);
    self.postMessage({type:'ready',records});
  }catch(error){
    self.postMessage({type:'error',message:error.message});
  }
};
