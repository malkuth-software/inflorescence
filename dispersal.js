'use strict';
// Collect only the once-owned organs, before any edge copies. The two arms
// with one origin move together. A fork can pivot its entire descendant tree.
function collectPlant(addressX,addressY,col,row,wasm,model){
  const owner=new Map(), axis=new WeakMap(), pairs=new Map();
  let current;
  const start=model.axes.length;
  const trace={
    start(points){
      const foot=points[0], parent=owner.get(foot.x+","+foot.y);
      const root=foot.x+','+foot.y;
      let group=parent?.group||pairs.get(root);
      if(!group){
        group={arms:[],members:[],x:foot.x+col*N,y:foot.y+row*N};
        pairs.set(root,group);model.groups.push(group);
      }
      current={x:col*N,y:row*N,a:0,delta:0,group,points,parent,subtree:[],parts:[]};
      model.axes.push(current);axis.set(points,current);
      group.members.push(current);
      if(!parent)group.arms.push(current);
      for(let k=current;k;k=k.parent)k.subtree.push(current);
      for(let i=1;i<points.length;i++)owner.set(points[i].x+","+points[i].y,current);
    },
    resume(points,nodes){current=axis.get(points);current.nodes=nodes},
    wood(l,svg,points,radius){
      current.parts.push({l,svg,part:'wood',radius,points});
    },
    organ(l,part,svg,id,p,a,length,width){
      const leaf=part==='leaves';
      const center=leaf?advance(p,a,length*.51):p;
      const mass=length*length*(leaf?.285*width:1.98)/1000;
      // Optical contribution is estimated before compositing. These weights
      // deliberately prioritize the two most visible botanical populations.
      const gain=[1,.32,.085,.028][Math.floor(l/3)]*[.87,.98,1][l%3];
      const item={l,part,svg,id,p,a,length,width,center,leaf,axis:current,mass:mass*gain};
      if(leaf){
        const blade={id,length,width,area:mass};
        item.native=blade;item.blade=blade;item.gain=gain;
      }
      current.parts.push(item);
      model.organs.push(item);
      if(!leaf){current.tip=item;model.heads.push(item)}
    }
  };
  const parent=scene(addressX,addressY,wasm,trace);
  if(parent.home)model.title={x:col*N+534,y:row*N+534};
  model.counts.push(model.axes.length-start);
}
function transform(axis,p){
  const c=cos(axis.a),s=sin(axis.a);
  return {x:axis.x+c*p.x-s*p.y,y:axis.y+s*p.x+c*p.y};
}
function turn(axes,pivot,angle,dx,dy){
  const c=cos(angle),s=sin(angle);
  for(const a of axes){
    const x=a.x-pivot.x,y=a.y-pivot.y;
    a.x=pivot.x+dx+c*x-s*y;
    a.y=pivot.y+dy+s*x+c*y;
    a.a+=angle;
  }
}
function wrap(v,w){return v-Math.floor(v/w)*w}
function span(v,w){return abs(v-Math.round(v/w)*w)}
function mapOrgan(o){
  const p=transform(o.axis,o.center);
  o.x=p.x;o.y=p.y;
  const t=2*(o.a+o.axis.a);
  o.u=cos(t);o.v=sin(t);
}
// Sample periodic tent convolutions at staggered origins. The spatially
// constant moments are invariant for the mass terms; only deltas are priced.
function fields(n,model){
  const grids=[];
  let green=0;
  for(const o of model.organs)if(o.leaf)green+=o.mass;
  for(const [freq,weight] of [[4,1.5],[7,1],[13,.42]]){
    const m=n*freq,area=m*m;
    for(const offset of [.0,.5]){
      grids.push({m,offset,cells:new Float64Array(area*5),weight:weight*area/(green*green),scale:freq/N});
    }
  }
  // The five channels are projected leaf mass, the doubled-angle leaf
  // director, flower footprint and combined material. Updating one organ
  // touches at most four cells per grid, including at the torus boundary.
  function update(o,sign){
    const w=o.mass*sign;
    const a=o.leaf?w:0,b=.51*a*o.u,c=.51*a*o.v,d=o.leaf?0:.47*w,e=.38*w;
    let cost=0;
    for(const g of grids){
      const x=o.x*g.scale+g.offset,y=o.y*g.scale+g.offset;
      const i=Math.floor(x),j=Math.floor(y);
      const u=x-i,v=y-j,m=g.m,idx=wrap(i,m),idy=wrap(j,m),data=g.cells;
      const x1=(idx+1)%m,y1=(idy+1)%m;
      for(let t=0;t<4;t++){
        const f=(t&1?u:1-u)*(t&2?v:1-v);
        const k=((t&1?x1:idx)+(t&2?y1:idy)*m)*5;
        const sum=a*data[k]+b*data[k+1]+c*data[k+2]+d*data[k+3]+e*data[k+4];
        cost+=g.weight*f*(2*sum+f*(a*a+b*b+c*c+d*d+e*e));
        data[k]+=f*a;data[k+1]+=f*b;data[k+2]+=f*c;data[k+3]+=f*d;data[k+4]+=f*e;
      }
    }
    return cost;
  }
  return update;
}
function relaxRepeat(model,n,rng){
  const w=N*n,update=fields(n,model);
  for(const o of model.organs){mapOrgan(o);update(o,1)}
  const buckets=new Map();
  // Flower collisions are checked in the plane of the original population.
  const cells=n*7;
  function cell(head){
    return Math.floor(head.l/3)*cells*cells+Math.floor(wrap(head.y,w)*cells/w)*cells+Math.floor(wrap(head.x,w)*cells/w);
  }
  function register(head){
    const key=cell(head);
    if(!buckets.has(key))buckets.set(key,new Set());
    buckets.get(key).add(head);
  }
  for(const o of model.heads)register(o);
  function collision(h){
    const ix=Math.floor(h.x*cells/w),iy=Math.floor(h.y*cells/w);
    const depth=Math.floor(h.l/3)*cells*cells;
    let lost=0;
    for(let y=iy-1;y<=iy+1;y++)for(let x=ix-1;x<=ix+1;x++){
      const bucket=buckets.get(depth+cells*wrap(y,cells)+wrap(x,cells));
      if(!bucket)continue;
      for(const other of bucket){
        const dx=span(h.x-other.x,w),dy=span(h.y-other.y,w);
        const minGap=.99*(h.length+other.length);
        if(dx*dx+dy*dy<minGap*minGap)lost+=minGap-Math.sqrt(dx*dx+dy*dy);
      }
    }
    return lost;
  }
  function touchesTitle(o){
    if(!model.title)return false;
    const dx=span(o.x-model.title.x,w),dy=span(o.y-model.title.y,w);
    return dx<463+o.length*.36&&dy<131+o.length*.36;
  }
  function search(axes,pivot,angleLimit,range,reps){
    const organs=[],tips=[],poses=[];
    for(const a of axes){
      poses.push([a.x,a.y,a.a]);
      for(const o of a.parts)if(o.part!=='wood')organs.push(o);
      if(a.tip)tips.push(a.tip);
    }
    function restore(where){
      for(let i=0;i<axes.length;i++)[axes[i].x,axes[i].y,axes[i].a]=where[i];
    }
    for(const h of tips)buckets.get(cell(h)).delete(h);
    let oldLoss=0,off=0,blocked=0;
    for(const h of tips)oldLoss+=collision(h);
    for(const o of organs){off+=update(o,-1);if(touchesTitle(o))blocked++}
    let best=-off,bestPose=poses;
    for(let t=0;t<reps;t++){
      restore(poses);
      const dir=2*PI*rng(),len=range*Math.sqrt(rng());
      const angle=(rng()*2-1)*angleLimit;
      turn(axes,pivot,angle,len*cos(dir),len*sin(dir));
      let loss=0;
      for(const h of tips){mapOrgan(h);loss+=collision(h);if(loss>oldLoss+1e-6)break}
      if(loss>oldLoss+1e-6)continue;
      let obscured=0;
      for(const o of organs){mapOrgan(o);if(touchesTitle(o))obscured++}
      if(obscured>blocked)continue;
      let score=0;
      for(const o of organs)score+=update(o,1);
      for(const o of organs)update(o,-1);
      if(score<best-1e-9){
        best=score;
        bestPose=axes.map(function snap(a){return [a.x,a.y,a.a]});
      }
    }
    restore(bestPose);
    for(const o of organs){mapOrgan(o);update(o,1)}
    for(const h of tips)register(h);
  }
  const forks=model.axes.filter(function eligible(a){return a.parent&&a.parts.length>2});
  for(const strength of [1,2,3]){
    const steps=n===1?10:6;
    for(const g of model.groups){
      const root=g.arms[0];
      const pivot=transform(root,root.points[0]);
      search(g.members,pivot,.079*strength,45*strength,steps);
    }
    // A bounded change of launch angle preserves the original side.
    for(const axis of forks){
      const before=axis.a-axis.parent.a;
      search(axis.subtree,transform(axis,axis.points[0]),min(.080*strength,.31-abs(before)),0,steps);
    }
  }
  // Exchange compatible blades within the same exposure. Keep each petiole
  // position, angle, side, plane and order. Preserve all blade sizes and inks.
  const pool=model.organs.filter(function blade(o){return o.leaf});
  function assign(o,blade){
    o.blade=blade;
    o.center=advance(o.p,o.a,blade.length*.51);
    o.mass=blade.area*o.gain;
    mapOrgan(o);
  }
  function intrusion(o){
    const tipX=o.x+(o.x-o.axis.x-(o.p.x*cos(o.axis.a)-o.p.y*sin(o.axis.a)))*.62;
    const tipY=o.y+(o.y-o.axis.y-(o.p.x*sin(o.axis.a)+o.p.y*cos(o.axis.a)))*.62;
    const ix=Math.floor(o.x*cells/w),iy=Math.floor(o.y*cells/w);
    const depth=Math.floor(o.l/3)*cells*cells;
    let cost=0;
    for(let y=iy-1;y<=iy+1;y++)for(let x=ix-1;x<=ix+1;x++){
      const bucket=buckets.get(depth+cells*wrap(y,cells)+wrap(x,cells));
      if(!bucket)continue;
      for(const other of bucket){
        const minimum=other.length+.17*o.blade.length;
        const d=min(span(other.x-o.x,w)**2+span(other.y-o.y,w)**2,span(other.x-tipX,w)**2+span(other.y-tipY,w)**2);
        if(d<minimum*minimum)cost+=minimum-Math.sqrt(d)
      }
    }
    return cost;
  }
  const light=pool.filter(function dominant(o){return o.l<6});
  for(let i=0;i<light.length*22;i++){
    const a=light[Math.floor(rng()*light.length)],b=light[Math.floor(rng()*light.length)];
    if(a===b||a.gain!==b.gain)continue;
    const A=a.blade,B=b.blade;
    if(max(A.length,B.length)>2.1*min(A.length,B.length))continue;
    if(a.native.length*1.68<B.length||b.native.length*1.68<A.length)continue;
    if(A.length<.6*b.native.length||B.length<.6*a.native.length)continue;
    let old=intrusion(a)+intrusion(b);
    const was=Number(touchesTitle(a))+Number(touchesTitle(b));
    let change=update(a,-1)+update(b,-1);
    assign(a,B);assign(b,A);
    change+=update(a,1)+update(b,1);
    if(change<-.0000001&&intrusion(a)+intrusion(b)<=old+1e-6&&Number(touchesTitle(a))+Number(touchesTitle(b))<=was){
      continue;
    }else{
      update(a,-1);update(b,-1);
      assign(a,A);assign(b,B);
      update(a,1);update(b,1);
    }
  }
}
function renderRepeat(model,n,snapshot){
  const squares=Array.from({length:n*n},function make(){return planeSet()});
  const extra=snapshot.growth||[];
  for(let i=0;i<model.axes.length+extra.length;i++){
    const axis=i<model.axes.length?model.axes[i]:extra[i-model.axes.length];
    const c=cos(axis.a),s=sin(axis.a);
    for(const o of axis.parts){
      const replacement=snapshot.overrides?.get(o);
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      if(o.part==='wood'){
        for(const p of o.points){
          const q=transform(axis,p);
          left=min(left,q.x-7);right=max(right,q.x+7);
          top=min(top,q.y-7);bottom=max(bottom,q.y+7);
        }
      }else{
        const use=replacement||(o.leaf?o.blade:o);
        const q=transform(axis,o.leaf?advance(o.p,replacement?.a??o.a,.51*use.length):o.p);
        const r=use.length*(o.leaf ? .85:1.25)+4;
        left=q.x-r;right=q.x+r;top=q.y-r;bottom=q.y+r;
      }
      const ink=replacement?stamp(replacement.id,o.p,replacement.a,replacement.length,replacement.width):
        o.leaf?stamp(o.blade.id,o.p,o.a,o.blade.length,o.blade.width):o.svg;
      for(let y=Math.floor(top/N);y<=Math.floor(bottom/N);y++){
        for(let x=Math.floor(left/N);x<=Math.floor(right/N);x++){
          const dx=axis.x-x*N,dy=axis.y-y*N;
          const tile=squares[wrap(x,n)+n*wrap(y,n)];
          tile[o.l][o.part].push('<g transform="matrix('+[c,s,-s,c,dx,dy].map(function fixed(t){return Number(t.toFixed(7))}).join(' ')+')">'+ink+'</g>');
        }
      }
    }
  }
  return squares.map(function assemble(layers,index){
    return {markup:body({layers,home:model.title&&Math.floor(model.title.y/N)*n+Math.floor(model.title.x/N)===index}),count:model.counts[index]+(snapshot.added?.[index]||0)};
  });
}
function solveDispersal(key,n,wasm){
  const [x,y]=key.split(',').map(BigInt);
  const model={axes:[],groups:[],organs:[],heads:[],counts:[]};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)collectPlant(String(x+BigInt(i)),String(y+BigInt(j)),i,j,wasm,model);
  relaxRepeat(model,n,random(hash('disperse/'+key+'/'+n)));
  return model;
}
