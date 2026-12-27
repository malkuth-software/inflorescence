'use strict';
// Measure openings on the final repeat. A hole across a seam is one hole.
// Disk sums change only at centers whose footprint crosses the new shoot.
function gapDisks(pixels,side){
  const count=side*side;
  const disks=[];
  const limits=[[16,.859],[8,.936],[24,.837]];
  for(const [radius,limit] of limits){
    const offsets=[];
    for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
      if(x*x+y*y<=radius*radius)offsets.push([x,y]);
    }
    const sums=new Float32Array(count),area=offsets.length;
    // Initial convolution by horizontal row spans, with periodic ends.
    for(let dy=-radius;dy<=radius;dy++){
      const r=Math.floor(Math.sqrt(radius*radius-dy*dy));
      for(let y=0;y<side;y++){
        const row=wrap(y+dy,side)*side;
        let total=0;
        for(let i=-r;i<=r;i++)total+=pixels[row+wrap(i,side)];
        for(let x=0;x<side;x++){
          sums[y*side+x]+=total/area;
          total+=pixels[row+wrap(x+r+1,side)]-pixels[row+wrap(x-r,side)];
        }
      }
    }
    const dx=Int16Array.from(offsets,function horizontal(v){return v[0]});
    const dy=Int16Array.from(offsets,function vertical(v){return v[1]});
    disks.push({sums,dx,dy,area,limit,radius});
  }
  function apply(i,gain){
    if(abs(gain)<1e-5)return;
    changed=true;
    const x=i%side,y=Math.floor(i/side);
    for(const disk of disks){
      const {area,dx,dy,sums}=disk;
      const a=gain/area;
      for(let k=0;k<area;k++){
        const xx=x+dx[k],yy=y+dy[k];
        const j=(yy<0?yy+side:yy>=side?yy-side:yy)*side+(xx<0?xx+side:xx>=side?xx-side:xx);
        sums[j]-=a;
      }
    }
  }
  const skip=new Uint8Array(count);
  // Label connected shadows on the torus. Rebuild after each accepted
  // shoot. The component containing an opening can change well beyond it.
  const labels=new Int32Array(count),queue=new Int32Array(labels.length);
  const mass=new Int32Array(labels.length+1);
  function components(){
    const cover=disks[1].sums;
    labels.fill(0);
    let label=0;
    for(let i=0;i<count;i++){
      if(labels[i]||cover[i]<=.868)continue;
      label++;
      labels[i]=label;queue[0]=i;
      let end=1;
      for(let k=0;k<end;k++){
        const p=queue[k],x=p%side;
        visit(x?p-1:p+side-1);
        visit(x+1===side?p-side+1:p+1);
        visit(p>=side?p-side:p+count-side);
        visit(p<count-side?p+side:p+side-count);
      }
      function visit(j){
        if(labels[j]||cover[j]<=.868)return;
        labels[j]=label;queue[end++]=j;
      }
      mass[label]=end;
    }
  }
  let changed=true;
  function next(){
    if(changed){components();changed=false}
    let peak=0,focus;
    for(const disk of disks){
      const {sums,limit,radius}=disk;
      for(let i=0;i<count;i++){
        if(skip[i])continue;
        let score=(sums[i]-limit)*(radius===8?.58:1);
        const area=mass[labels[i]];
        if(area<95)continue;
        score=(score+.012)*(1+min(1.5,area/580));
        if(score<=peak)continue;
        peak=score;focus={x:i%side,y:Math.floor(i/side),radius};
      }
    }
    return focus;
  }
  function bypass(target){
    for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++){
      if(x*x+y*y<=100)skip[wrap(target.y+y,side)*side+wrap(target.x+x,side)]=1;
    }
  }
  return {apply,next,bypass,local:disks[1].sums,broad:disks[0].sums};
}

// Rebuild the original three clearance channels at the transformed positions.
// Only foreground nodes can send shoots into a visible gap.
function growthSpace(side,scale){
  const fields=Array.from({length:3},function channel(){return new Float32Array(side*side).fill(150)});
  function mark(p,radius,role){
    const cx=p.x*scale,cy=p.y*scale,x0=Math.round(cx),y0=Math.round(cy);
    const reach=Math.ceil((radius+60)*scale);
    for(let y=y0-reach;y<=y0+reach;y++){
      const row=wrap(y,side)*side;
      for(let x=x0-reach;x<=x0+reach;x++){
        const i=row+wrap(x,side),gap=Math.sqrt((x-cx)**2+(y-cy)**2)/scale-radius;
        if(gap<fields[0][i])fields[0][i]=gap;
        if(role&&gap<fields[role][i])fields[role][i]=gap;
      }
    }
  }
  function sample(p,role){
    return fields[role][wrap(Math.round(p.y*scale),side)*side+wrap(Math.round(p.x*scale),side)];
  }
  return {mark,sample};
}

function growOpenings(trial,wasm,proof){
  const {model,base,n}=trial;
  const W=n*N,scale=pitch/N,side=pitch*n;
  const view=branchRaster(model,n,base,proof);
  const gaps=gapDisks(view.old,side);
  const seed=hash('growth/'+trial.key+'/'+n),rand=random(seed);
  wasm.landscape(seed);
  const space=growthSpace(side,scale);
  const nodes=[],growth=[],added=Array(n*n).fill(0);
  function titleGap(p){
    if(!model.title)return Infinity;
    return max(span(p.x-model.title.x,W)-471,span(p.y-model.title.y,W)-149);
  }
  function reserve(axis){
    const l=axis.parts[0].l;
    if(l>=3)return;
    for(const o of axis.parts){
      if(o.part==='wood'){
        for(const q of o.points)space.mark(transform(axis,q),o.radius+3,1);
        continue;
      }
      const change=base.overrides.get(o),shape=change||(o.leaf?o.blade:o);
      if(o.leaf){
        const q=advance(o.p,change?.a??o.a,.52*shape.length);
        space.mark(transform(axis,q),shape.length*.16,0);
      }else{
        const p=transform(axis,o.p);
        space.mark(p,shape.length+(shape.length>=15?8:3),2);
      }
    }
    // Copy usage flags: the Echo trace must still work after the experiment.
    const row=(axis.nodes||[]).map(function copy(node){return {...node}});
    for(const node of row){
      if(node.child||node.paired)continue;
      const p=transform(axis,node.p);
      if(titleGap(p)<15)continue;
      nodes.push({axis,row,node,p,l,a:node.p.a+axis.a});
    }
  }
  for(const axis of model.axes)reserve(axis);
  let target,shootAxis;
  // Trial reservations disappear with a rejected proposal. An accepted
  // shoot gets deposited once into the persistent clearance fields.
  const local=[];
  function temporaryMark(p,radius,role){local.push({p,radius,role})}
  function sample(p,role){
    let distance=space.sample(p,role);
    for(const spot of local){
      if(role&&role!==spot.role)continue;
      distance=min(distance,hypot(p.x-spot.p.x,p.y-spot.p.y)-spot.radius);
    }
    return distance;
  }
  function headroom(p){return min(sample(p,2)-4,titleGap(p))}
  function support(p){
    const x=wrap(p.x,W),y=wrap(p.y,W);
    const i=Math.floor(x*scale)+side*Math.floor(y*scale);
    const d=hypot(span(x-target.x,W),span(y-target.y,W));
    return .36*wasm.potential(x%N,y%N)+.64*gaps.local[i]+.75*clamp(sample(p,0)/60,-1,1)
           +.64*clamp(sample(p,2)/48,-1,1)-.007*d;
  }
  function emit(l,part,id,p,a,length,width=1){
    const leaf=part==='leaves';
    const o={l,part,id,p,a,length,width,leaf,axis:shootAxis};
    if(leaf)o.blade={id,length,width};
    else shootAxis.tip=o;
    shootAxis.parts.push(o);
  }
  function periodicBorder(){return Infinity}
  const tools=shootTools({support,sample,headroom,titleGap,border:periodicBorder,rand,emit,mark:temporaryMark});
  function propose(site,angle,len){
    const {axis,p,node}=site;
    local.length=0;
    const l=min(2,site.l+1);
    const radius=7+rand()*6;
    const path=tools.shoot(p,angle,len,radius,false,0);
    if(!path)return null;
    const wood=axis.parts.find(function stem(o){return o.part==='wood'});
    const w=max(.8,wood.radius*.72);
    shootAxis={x:0,y:0,a:0,parent:axis,origin:node.p,points:path,nodes:[],depth:l,parts:[]};
    shootAxis.parts.push({part:'wood',l,points:path,radius:w});
    makeNodes(shootAxis,path,rand,periodicBorder,titleGap);
    if(!shootAxis.nodes.length)return null;
    const tip=path.at(-1);
    // End the wood at the base of a terminal leaf. Keep the blade's
    // midrib separate, even on the shortest shoot.
    const a=tip.a+.74*(rand()-.5);
    let reach=0;
    for(let d=5;d<=56;d+=5){
      const q=advance(tip,a,d);
      if(titleGap(q)<d*.32+3||sample(q,2)<d*.23+4)break;
      reach=d;
    }
    if(reach<20)return null;
    emit(l,'leaves','l'+Math.floor(rand()*16),tip,a,reach,.92+rand()*.22);
    temporaryMark(advance(tip,a,.5*reach),reach*.17,0);
    for(const q of path)temporaryMark(q,w+3,1);
    tools.foliage(shootAxis,false);
    return shootAxis;
  }
  function nearest(v){return v-Math.round(v/W)*W}
  function choices(){
    const list=[];
    for(const site of nodes){
      const {node,row,p,a}=site;
      if(node.child||!canFork(row,node))continue;
      const dx=nearest(target.x-p.x),dy=nearest(target.y-p.y),r=hypot(dx,dy);
      if(r<32||r>318)continue;
      const off=atan2(sin(atan2(dy,dx)-a),cos(atan2(dy,dx)-a))*(-node.side);
      const launch=clamp(off,.64,1.18),error=abs(off-launch);
      if(error>.52+55/r)continue;
      list.push({site,r,launch,rank:error*r+abs(r-145)*.21});
    }
    list.sort(function rank(a,b){return a.rank-b.rank});
    return list;
  }
  let score,inside,focus,light;
  function reward(i,gain,change){
    light+=max(0,change);
    const dx=span(i%side-focus.x,side),dy=span(Math.floor(i/side)-focus.y,side);
    const d2=dx*dx+dy*dy;
    if(d2<=focus.radius**2)inside+=gain;
    const local=1/(1+d2/(.57*focus.radius**2));
    // Concentrate new foliage along the broadest connected shadow.
    const need=clamp((gaps.broad[i]-.801)*11+(gaps.local[i]-.848)*6,-2,1.4);
    score+=gain*(local*.6+need);
  }
  function attach(site,axis){
    site.node.child=true;
    for(const o of axis.parts){
      if(o.part==='wood')o.svg=branch(o.points,o.radius,max(.54,o.radius*.39),model.axes.length+growth.length);
      else o.svg=stamp(o.id,o.p,o.a,o.length,o.width);
    }
    const i=Math.floor(wrap(site.p.x,W)/N),j=Math.floor(wrap(site.p.y,W)/N);
    added[i+j*n]++;
    growth.push(axis);
    view.sprout(axis,gaps.apply,true);
    reserve(axis);
  }
  let misses=0;
  while(growth.length<24*n*n&&misses<24*n*n){
    focus=gaps.next();
    if(!focus)break;
    target={x:(focus.x+.5)/scale,y:(focus.y+.5)/scale};
    if(titleGap(target)<24){gaps.bypass(focus);misses++;continue}
    let best=null,high=0;
    for(const {site,r,launch} of choices().slice(0,24)){
      for(let t=0;t<4;t++){
        const angle=site.a-site.node.side*clamp(launch+(rand()-.5)*.46,.64,1.18);
        const axis=propose(site,angle,clamp(r-73+rand()*102,76,240));
        if(!axis)continue;
        score=0;inside=0;light=0;
        view.sprout(axis,reward,false);
        if(inside<max(3,focus.radius*.59))continue;
        const value=(score+.12*inside)/(axis.parts.length+light/950);
        if(value>high){high=value;best={site,axis}}
      }
    }
    if(best)attach(best.site,best.axis);
    else{gaps.bypass(focus);misses++}
  }
  return {...base,growth,added};
}
