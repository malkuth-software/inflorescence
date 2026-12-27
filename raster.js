'use strict';
// Sample at the reference viewing scale, independent of camera motion.
// The browser supplies the actual composited RGB. For a trial pose we
// predict only the difference, in draw order, at the affected pixels.
const pitch=152;
function branchRaster(model,n,base,proof){
  const side=pitch*n,scale=pitch/N,count=side*side;
  const bins={};
  for(const [id,[x,y,w,h,bytes]] of Object.entries(pigmentBins)){
    const data=Uint8Array.from(atob(bytes),function decode(c){return c.charCodeAt(0)});
    bins[id]={x,y,w,h,data};
  }
  const stacks=Array.from({length:count},function stack(){return []});
  const dirty=new Int32Array(count),marked=new Uint8Array(count);
  const old=new Float32Array(count),baseline=new Float32Array(3*count);
  let size=0;
  function touch(i){
    if(!marked[i]){marked[i]=1;dirty[size++]=i}
  }
  function add(list){
    for(let j=0;j<list.used;j++){
      const f=list.pool[j],s=stacks[f.i];
      let k=s.length;
      while(k&&s[k-1].order>f.order){s[k]=s[k-1];k--}
      s[k]=f;touch(f.i);
    }
  }
  function remove(list){
    for(let j=0;j<list.used;j++){
      const f=list.pool[j],s=stacks[f.i];
      let k=s.indexOf(f);
      for(;k+1<s.length;k++)s[k]=s[k+1];
      s.pop();touch(f.i);
    }
  }
  function ink(list,i,order,l,r,g,b,a){
    const slot=list.used++;
    if(slot===list.pool.length)list.pool.push({});
    const f=list.pool[slot];
    f.i=i;f.order=order;f.l=l;f.r=r;f.g=g;f.b=b;f.a=a;
  }
  function deposit(unit,list){
    const axis=unit;
    list.used=0;
    const c=cos(axis.a)*scale,s=sin(axis.a)*scale;
    for(const o of list.parts){
      const l=o.l,order=(12-3*Math.floor(l/3)+l%3)*1e7+list.index*100;
      if(o.part==='wood'){
        // A subpixel centreline for the trial. The final SVG keeps full bark.
        const path=o.points;
        for(let k=0;k<path.length;k++){
          const p=path[k],x=axis.x*scale+c*p.x-s*p.y,y=axis.y*scale+s*p.x+c*p.y;
          const a=.22*o.radius*(1-.58*k/path.length);
          ink(list,wrap(Math.floor(y),side)*side+wrap(Math.floor(x),side),order,l,181*a,133*a,81*a,a);
        }
        continue;
      }
      const change=base.overrides.get(o),shape=change||(o.leaf?o.blade:o);
      const image=bins[shape.id],angle=axis.a+(change?.a??o.a);
      const len=shape.length*scale,h=len*shape.width;
      const C=cos(angle),S=sin(angle);
      const p=transform(axis,o.p),ox=p.x*scale,oy=p.y*scale;
      const dx=len*(image.x+image.w*.5),dy=h*(image.y+image.h*.5);
      const cx=ox+C*dx-S*dy,cy=oy+S*dx+C*dy;
      const ex=.5*(abs(C)*len*image.w+abs(S)*h*image.h)+.45;
      const ey=.5*(abs(S)*len*image.w+abs(C)*h*image.h)+.45;
      const ku=24/(len*image.w),kv=24/(h*image.h),data=image.data;
      const depth=order+(o.leaf?1e6:2e6)+list.layer;
      for(let y=Math.floor(cy-ey);y<cy+ey;y++){
        const row=wrap(y,side)*side;
        for(let x=Math.floor(cx-ex);x<cx+ex;x++){
          const u=12+((x+.5-cx)*C+(y+.5-cy)*S)*ku;
          const v=12+((y+.5-cy)*C-(x+.5-cx)*S)*kv;
          let r=0,g=0,b=0,a=0;
          for(let t=0;t<4;t++){
            const X=(t&1) ? .25:-.25,Y=(t&2) ? .25:-.25;
            const i=Math.floor(u+(X*C+Y*S)*ku),j=Math.floor(v+(Y*C-X*S)*kv);
            if(i<0||j<0||i>=24||j>=24)continue;
            const k=(24*j+i)*4;
            r+=data[k];g+=data[k+1];b+=data[k+2];a+=data[k+3];
          }
          if(a>4)ink(list,row+wrap(x,side),depth,l,r*.25,g*.25,b*.25,a/1020);
        }
      }
    }
    add(list);
  }
  const exposure=[1,.32,.085,.028],light=[1,.94,.88,.81],plane=[.87,.98,1];
  const rgb=new Float64Array(3);
  function composite(i){
    const s=stacks[i],paper=bins.paper.data;
    const ix=(Math.floor(i/side)%pitch*pitch+i%pitch)*4;
    let r=paper[ix],g=paper[ix+1],b=paper[ix+2],k=0;
    while(k<s.length){
      const group=Math.floor(s[k].l/3);
      let R=0,G=0,B=0,A=0;
      do{
        const l=s[k].l;
        let pr=0,pg=0,pb=0,pa=0;
        do{
          const f=s[k++],t=1-f.a;
          pr=pr*t+f.r;pg=pg*t+f.g;pb=pb*t+f.b;pa=pa*t+f.a;
        }while(k<s.length&&s[k].l===l);
        const a=plane[l%3],t=1-pa*a;
        R=R*t+a*pr;G=G*t+a*pg;B=B*t+a*pb;A=A*t+a*pa;
      }while(k<s.length&&Math.floor(s[k].l/3)===group);
      const t=1-A*exposure[group],gain=exposure[group]*light[group];
      r=r*t+R*gain;g=g*t+G*gain;b=b*t+B*gain;
    }
    rgb[0]=r;rgb[1]=g;rgb[2]=b;
  }
  // Soft band edges accommodate slight differences in display filtering.
  let luma=0;
  function classify(i,initial){
    composite(i);
    const k=i*3;
    if(initial)baseline.set(rgb,k);
    if(proof){
      for(let j=0;j<3;j++)rgb[j]=proof[4*i+j]+.84*(rgb[j]-baseline[k+j]);
    }
    const r=rgb[0],g=rgb[1],b=rgb[2];
    const y=.2126*r+.7152*g+.0722*b;
    luma=y;
    // A dim blade below the front plane contributes very little to the
    // outline. Give flowers partial credit so they cannot fill a hole.
    const lit=clamp((y-59)/37,0,1);
    const blade=clamp((g-max(r,b))/15,0,1);
    return 1-lit*(.36+.64*blade);
  }
  function reset(){
    for(let k=0;k<size;k++)marked[dirty[k]]=0;
    size=0;
  }
  // Static fragments only need to live in the per-pixel stacks. Keep
  // relative ordering of multiple blades on the same branch.
  for(let index=0;index<model.axes.length;index++){
    const axis=model.axes[index];
    deposit(axis,{pool:[],index,parts:axis.parts,layer:0});
  }
  reset();
  const lightMap=new Float32Array(count);
  for(let i=0;i<count;i++){
    old[i]=classify(i,true);
    lightMap[i]=luma;
  }
  // Optional new branch. A losing trial releases only its own fragments.
  // A winning trial remains in the ordered stacks for the next opening.
  let trial={pool:[],index:model.axes.length,layer:0};
  function sprout(axis,evaluate,keep){
    trial.parts=axis.parts;
    deposit(axis,trial);
    for(let j=0;j<size;j++){
      const i=dirty[j];
      const value=classify(i,false);
      evaluate(i,old[i]-value,luma-lightMap[i]);
      if(keep){old[i]=value;lightMap[i]=luma}
    }
    if(keep)trial={pool:[],index:trial.index+1,layer:0};
    else remove(trial);
    reset();
  }
  return {old,sprout};
}
