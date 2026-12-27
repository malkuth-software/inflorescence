'use strict';
// Work in unwrapped logical units, keeping each organ on its parent.
// All field reads, distances and competition tests see the full repeat.
function visibility(l){return [1,.32,.085,.028][Math.floor(l/3)]*[.87,.98,1][l%3]}
function separation(a,b,w){return hypot(span(a.x-b.x,w),span(a.y-b.y,w))}
function centerOf(o){
  const m=moments[o.id],a=o.a+o.axis.a,p=transform(o.axis,o.p);
  return {x:p.x+o.length*(m[5]*cos(a)-m[6]*o.width*sin(a)),
          y:p.y+o.length*(m[5]*sin(a)+m[6]*o.width*cos(a))};
}
function optics(o){
  const [area,luma,r,g,b]=moments[o.id];
  const size=area*o.length**2*o.width;
  const coverage=size*visibility(o.l);
  const brightness=max(0,luma-.043);
  const color=hypot(r-g,b-g);
  const green=max(0,g-max(r,b));
  return {coverage,brightness,color,green,
    energy:coverage*(brightness+.27*color),
    greenMass:coverage*(.75+2.1*green+1.8*brightness)};
}
function copyOf(o){
  const item={axis:o.axis,l:o.l,p:o.p,a:o.a,leaf:o.leaf,id:o.id,length:o.length,width:o.width};
  if(o.leaf)Object.assign(item,o.blade);
  Object.assign(item,centerOf(item),optics(item));
  return item;
}
// A normalized, separable Gaussian footprint. Wide field samples reach
// across both seams. Stronger penalties for pronounced hollow regions.
function canopyField(n,spacing,sigma,average){
  const side=spacing*n,pitch=N/spacing;
  const grid=new Float64Array(side*side);
  const k=-.5*(pitch/sigma)**2,rad=Math.ceil(2.8*sigma/pitch);
  const kernel=new Float64Array(2*rad+1);
  function score(q){
    const d=q-1,v=min(0,q-.86);
    return d*d+5*v*v;
  }
  function update(o,sign){
    const cx=o.x/pitch,cy=o.y/pitch;
    const x=Math.round(cx),y=Math.round(cy);
    const norm=sign*o.greenMass/(2*PI*sigma*sigma*average);
    for(let i=-rad;i<=rad;i++)kernel[i+rad]=norm*Math.exp(k*(x+i-cx)**2);
    let delta=0;
    for(let j=-rad;j<=rad;j++){
      const row=wrap(y+j,side)*side,q=Math.exp(k*(y+j-cy)**2);
      for(let i=-rad;i<=rad;i++){
        const b=row+wrap(x+i,side),old=grid[b],value=old+q*kernel[i+rad];
        grid[b]=value;delta+=score(value)-score(old);
      }
    }
    return delta/(spacing*spacing);
  }
  function at(x,y){
    const i=wrap(x/pitch,side),j=wrap(y/pitch,side),a=Math.floor(i),b=Math.floor(j);
    const u=i-a,v=j-b,c=(a+1)%side,d=(b+1)%side;
    return (1-v)*((1-u)*grid[b*side+a]+u*grid[b*side+c])+v*((1-u)*grid[d*side+a]+u*grid[d*side+c]);
  }
  return {update,at};
}
function gapPass(model,n,rng){
  const width=N*n;
  const leaves=[],heads=[];
  let total=0;
  for(const original of model.organs){
    const o=copyOf(original);
    o.source=original;
    if(o.leaf){leaves.push(o);total+=o.greenMass}
    else heads.push(o)
  }
  const avg=total/(width*width);
  const near=canopyField(n,32,44,avg),far=canopyField(n,16,98,avg);
  function delta(o,sign){return near.update(o,sign)+3.2*far.update(o,sign)}
  for(const o of leaves)delta(o,1);
  const active=leaves.filter(function visible(o){return o.l<6&&o.axis.points.length>2});
  const byLayer=Array.from({length:6},function box(){return []});
  for(const o of active)byLayer[o.l].push(o);
  // Filter potential collisions once. Later proposals cannot reach a
  // terminal beyond the longest admissible blade plus its own footprint.
  for(const o of active){
    o.base=transform(o.axis,o.p);
    o.neighbors=heads.filter(function nearHead(h){
      return h.l<6&&separation(o.base,h,width)<o.source.native.length*1.7+h.length+10;
    });
  }
  function intrusion(o){
    let lost=0;
    const tip={x:o.x+(o.x-o.base.x)*.72,y:o.y+(o.y-o.base.y)*.72};
    for(const h of o.neighbors){
      const distance=min(separation(o,h,width),separation(tip,h,width));
      lost+=max(0,h.length+.18*o.length-distance);
    }
    if(model.title&&span(o.x-model.title.x,width)<470+.38*o.length&&span(o.y-model.title.y,width)<134+.38*o.length)lost+=250;
    return lost;
  }
  function set(o,id,length,w,a){
    o.id=id;o.length=length;o.width=w;o.a=a;
    const p=centerOf(o);o.x=p.x;o.y=p.y;o.greenMass=optics(o).greenMass;
  }
  function pose(o){return [o.id,o.length,o.width,o.a]}
  for(let step=0;step<active.length*15;step++){
    const a=active[Math.floor(rng()*active.length)],pool=byLayer[a.l];
    const b=pool[Math.floor(rng()*pool.length)];
    const swap=step%3===0&&a!==b;
    if(swap&&(b.length>1.68*a.source.native.length||a.length>1.68*b.source.native.length||
      b.length<.60*a.source.native.length||a.length<.60*b.source.native.length))continue;
    const A=pose(a),B=pose(b);
    const loss=intrusion(a)+(swap?intrusion(b):0);
    let change=delta(a,-1);
    if(swap){
      change+=delta(b,-1);
      set(a,B[0],B[1],B[2],a.a);
      set(b,A[0],A[1],A[2],b.a);
    }else{
      // Rotation stays well below the minimum original leaf launch angle.
      set(a,a.id,a.length,a.width,a.source.a+(rng()-.5)*.68);
    }
    change+=delta(a,1);
    if(swap)change+=delta(b,1);
    if(change< -1e-7&&intrusion(a)+(swap?intrusion(b):0)<=loss+1e-6)continue;
    delta(a,-1);set(a,...A);delta(a,1);
    if(swap){delta(b,-1);set(b,...B);delta(b,1)}
  }
  const overrides=new Map();
  for(const o of active){
    const blade=o.source.blade;
    if(o.a===o.source.a&&o.id===blade.id&&o.length===blade.length&&o.width===blade.width)continue;
    overrides.set(o.source,{id:o.id,length:o.length,width:o.width,a:o.a});
  }
  return {overrides,near,far,leaves,heads};
}

// Compare the surroundings of each prospective landmark at two physical
// scales. Directions are absolute, so rotating a patch does not make a match.
function descriptor(o,field){
  const d=[];
  for(const [r,grid] of [[72,field.near],[155,field.far]]){
    d.push(grid.at(o.x,o.y));
    for(let i=0;i<6;i++){
      const a=i*PI/3;
      d.push(grid.at(o.x+r*cos(a),o.y+r*sin(a)));
    }
  }
  return d;
}
function material(id){return id.replace(/^cup-/,'').slice(0,-1)}
function echoPass(model,n,field,rng){
  const W=n*N;
  const overrides=new Map(field.overrides);
  const visible=field.heads.filter(function exposed(o){return o.l<3});
  const groups=new Map(),potential=[];
  for(const o of visible){
    o.feature=descriptor(o,field);
    if(o.length<15){
      if(o.axis.points.length>3)potential.push(o);
      continue;
    }
    const color=material(o.id);
    if(!groups.has(color))groups.set(color,[]);
    groups.get(color).push(o);
  }
  // Model a possible fixation as a soft match over distinct locations.
  // The self term is 1. A close neighbour in the same patch adds little.
  function match(a,b){
    const dist=separation(a,b,W);
    if(dist<132)return 0;
    let d=0;
    for(let i=0;i<a.feature.length;i++)d+=(a.feature[i]-b.feature[i])**2;
    d/=a.feature.length;
    const power=Math.log(a.energy/b.energy);
    return min(1,dist/325)*Math.exp(-1.75*d-.83*power*power);
  }
  function ambiguity(o,all){
    let sum=1;
    for(const other of all)if(o!==other)sum+=match(o,other);
    return Math.log2(sum);
  }
  function allowed(p,h){
    if(model.title&&span(p.x-model.title.x,W)<472+h.length&&span(p.y-model.title.y,W)<146+h.length)return false;
    for(const o of field.heads){
      if(o.source===h.source||o.l>=6)continue;
      const gap=separation(p,o,W);
      if(o.l<3&&o.length>=15&&gap<100)return false;
      if(gap<h.length+(o.l<3?o.length:.64*o.length)+5)return false;
    }
    return true;
  }
  // A good match can still turn a group of bright petals into one large
  // landmark. Estimate the local light from other flowers across the seam.
  function nearbyLight(o){
    let light=0;
    for(const h of field.heads){
      if(h.l>=6||h.source===o.source)continue;
      const r=separation(o,h,W);
      if(r<420)light+=h.energy*Math.exp(-.5*(r/130)**2);
    }
    return light;
  }
  let changes=0;
  const targets=[];
  for(const [color,arr] of groups){
    const sorted=arr.slice().sort(function order(a,b){return b.energy-a.energy});
    const anchor=sorted[0];
    if(anchor.energy<235||ambiguity(anchor,arr)>=1.35)continue;
    targets.push({anchor,arr,color,single:arr.length===1,rank:anchor.energy/(1+ambiguity(anchor,arr))});
  }
  targets.sort(function brightest(a,b){return b.rank-a.rank});
  const budget=Math.ceil(4*n);
  for(const single of [true,false])for(let round=0;round<2;round++)for(const target of targets){
    if(target.single!==single)continue;
    const {anchor,arr,color}=target;
    if(changes>=budget||ambiguity(anchor,arr)>=1.35)continue;
    const before=ambiguity(anchor,arr);
    let best=null,score=0;
    for(const o of potential){
      if(overrides.has(o.source))continue;
      const p=transform(o.axis,o.p);
      if(separation(p,anchor,W)<N*.23)continue;
      const sameFamily=material(o.id)===(color==='sky'?'azure':color==='orange'?'yellow':'');
      const id=color+Math.floor(rng()*2);
      if(!moments[id])continue;
      const h={...o,id,length:1,a:rng()*2*PI};
      const unit=optics(h).energy;
      h.length=clamp(Math.sqrt(anchor.energy/unit)*.95,16,min(40,anchor.length*1.1));
      if(!allowed(p,h))continue;
      Object.assign(h,centerOf(h),optics(h));
      h.feature=descriptor(h,field);
      const separationCost=Math.min(...arr.map(function gap(other){return separation(h,other,W)}));
      if(separationCost<196)continue;
      const gain=ambiguity(anchor,arr.concat(h))-before;
      let align=0;
      for(const other of arr){
        const dx=span(h.x-other.x,W),dy=span(h.y-other.y,W);
        align+=Math.exp(-(min(dx,dy)**2)/7400)+.42*Math.exp(-((dx-dy)**2)/4200);
      }
      const extension=min(1,separationCost/340);
      const crowd=nearbyLight(h)/anchor.energy;
      const fit=gain*(.63+.37*extension)/(1+.36*crowd);
      const cost=fit-.14*align+(sameFamily ? .025:0);
      if(cost>score){score=cost;best={h,o}}
    }
    if(!best)continue;
    const {o,h}=best;
    overrides.set(o.source,{id:h.id,length:h.length,width:h.width,a:h.a});
    field.heads[field.heads.indexOf(o)]=h;
    arr.push(h);
    changes++;
  }
  return {overrides};
}

function prepareCanopy(key,n,wasm){
  const model=solveDispersal(key,n,wasm);
  const rng=random(hash('echo/'+key+'/'+n));
  const field=gapPass(model,n,rng);
  const base=echoPass(model,n,field,rng);
  return {model,base,key,n};
}
