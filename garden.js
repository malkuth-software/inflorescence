'use strict';
// Graph coordinates are local doubles. World addresses stay as decimal integer strings.
const N=1068, PI=Math.PI, {cos,sin,abs,min,max,hypot,atan2}=Math;
const palette=['red','white','sky','red','lilac','rose','orange','white','red','sky','lilac','rose'];
const buds=['bud','yellow','cream-tip','azure','bud','bud','yellow','azure'];
function hash(s){
  let v=2166136261;
  for(let i=0;i<s.length;i++)v=Math.imul(v^s.charCodeAt(i),16777619);
  v=Math.imul(v^(v>>>16),0x7feb352d);
  return (v^(v>>>15))>>>0;
}
function random(seed){
  let s=seed||23;
  return function uniform(){s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296}
}
function clamp(v,a,b){return min(b,max(a,v))}
function advance(p,a,l){return {x:p.x+l*cos(a),y:p.y+l*sin(a),a}}
function border(p){return min(p.x,p.y,N-p.x,N-p.y)}
function dist(a,b){return hypot(a.x-b.x,a.y-b.y)}
function quant(v){return Math.round(v*100)/100}
// Path coordinates are rounded to hundredths. Format the integer part
// directly and share the 100 possible suffixes across all strokes.
const suffix=Array.from({length:100},function decimal(_,i){
  if(!i)return '';
  if(i%10===0)return '.'+(i/10);
  return i<10?'.0'+i:'.'+i;
});
function coordinate(v){
  const n=Math.round(v*100),u=abs(n);
  return (n<0?'-':'')+Math.floor(u/100)+suffix[u%100];
}
function point(p){return coordinate(p.x)+' '+coordinate(p.y)}
function stamp(name,p,a,len,width=1){
  return '<use xlink:href="#'+name+'" transform="translate('+point(p)+') rotate('+quant(a*180/PI)+') scale('+quant(len)+' '+quant(len*width)+')"/>';
}
function asMarkup(){return this.svg}
function branch(points,base,tip,index,preview=false){
  const l=[],r=[],shine=[];
  let bark='',flecks='';
  const grain=random(hash('wood/'+point(points[0])+'/'+index));
  for(let j=0;j<points.length;j++){
    const p=points[j],a=p.a+PI/2,t=j/(points.length-1);
    const dx=cos(a),dy=sin(a);
    const radius=j<2?base:tip+(base-tip)*(1-t)**1.24;
    l.push(coordinate(p.x+dx*radius)+' '+coordinate(p.y+dy*radius));
    r.push(coordinate(p.x-dx*radius)+' '+coordinate(p.y-dy*radius));
    const highlight=-.34*radius;
    shine.push(coordinate(p.x+dx*highlight)+' '+coordinate(p.y+dy*highlight));
    if(j>1&&radius>.53){
      const offset=(grain()*1.44-.72)*radius;
      const end=advance(p,a,offset),start=advance(points[j-1],a,offset+.21*grain());
      const ink='M'+point(start)+'L'+point(end);
      if(grain()<.52)bark+=ink;else flecks+=ink;
    }
    if(j>0&&(j+index)%6===0){
      const b=advance(p,a,(j%4?.47:-.38)*radius);
      bark+='M'+point(b)+'L'+point(points[j-1]);
    }
  }
  const outline='M'+l.join('L')+'L'+r.reverse().join('L')+'Z';
  const width=quant(min(.76,.48*base)),highlight='M'+shine.join('L');
  const svg='<path fill="#b58551" d="'+outline+'"/><path stroke="#f3c680" opacity=".68" stroke-width="'+width+'" d="'+highlight+'"/><path stroke="#644127" opacity=".54" stroke-width=".42" d="'+bark+'"/><path stroke="#ffe29d" opacity=".43" stroke-width=".4" d="'+flecks+'"/>';
  if(preview)return {svg,outline,width,shine:highlight,bark,flecks,toString:asMarkup};
  return svg;
}
// The indexing square assigns ownership, not a boundary for a branch.
// Growth limits and the extra 160 units stay inside the Wasm buffer's guard.
const guard=160;
function planeSet(){
  return Array.from({length:12},function plane(){return {wood:[],leaves:[],tips:[]}});
}
function scene(x,y,wasm,trace=null,preview=false){
  const seed=hash('Inflorescence/'+x+'/'+y),rand=random(seed);
  const home=x==='0'&&y==='0';
  const layers=planeSet(),fringe=new Map(),heads=[],cover=new Float32Array(48*48);
  const {landscape,plane,mark,clearance,potential}=wasm;
  const originX=Number(BigInt(x)>1n?2n:BigInt(x)<-1n?-2n:BigInt(x))*N;
  const originY=Number(BigInt(y)>1n?2n:BigInt(y)<-1n?-2n:BigInt(y))*N;
  function titleGap(p){
    const px=p.x+originX,py=p.y+originY;
    // Keep the word clear of incoming shoots and of the opening tile's own wrap.
    let dx=abs(px-534),dy=abs(py-534);
    if(home){dx=min(dx,abs(N-dx));dy=min(dy,abs(N-dy))}
    return max(dx-471,dy-149);
  }
  function record(l,part,element,left,top,right,bottom){
    if(right>=0&&left<=N&&bottom>=0&&top<=N)layers[l][part].push(element);
    for(let iy=top<0?-1:0;iy<=(bottom>N?1:0);iy++){
      for(let ix=left<0?-1:0;ix<=(right>N?1:0);ix++){
        if(!ix&&!iy)continue;
        const k=ix+3*iy;
        if(!fringe.has(k))fringe.set(k,planeSet());
        fringe.get(k)[l][part].push(element);
      }
    }
  }
  function wood(points,w,t,l){
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const p of points){
      x0=min(x0,p.x);x1=max(x1,p.x);
      y0=min(y0,p.y);y1=max(y1,p.y);
    }
    const svg=branch(points,w,t,visited.length,preview);
    if(trace)trace.wood(l,svg,points,w);
    record(l,'wood',svg,x0-6,y0-6,x1+6,y1+6);
  }
  // Light transmitted through the material above. It only biases seed placement.
  function shade(x,y,r){
    const scale=48/N;
    const cx=x*scale,cy=y*scale,radius=r*scale;
    for(let j=Math.floor(cy-radius);j<=cy+radius;j++){
      for(let i=Math.floor(cx-radius);i<=cx+radius;i++){
        const d=((i-cx)**2+(j-cy)**2)/(radius*radius);
        if(d<1)cover[((j+48)%48)*48+(i+48)%48]+=1-d;
      }
    }
  }
  function emit(l,part,id,p,a,length,width=1){
    const leaf=part==='leaves';
    const q=leaf?advance(p,a,.5*length):p;
    const r=length*(leaf ? .84:1.24)+3;
    const svg=stamp(id,p,a,length,width);
    if(trace)trace.organ(l,part,svg,id,p,a,length,width);
    const item=preview?{svg,id,x:quant(p.x),y:quant(p.y),angle:quant(a*180/PI)*PI/180,
      w:quant(length),h:quant(length*width),toString:asMarkup}:svg;
    record(l,part,item,q.x-r,q.y-r,q.x+r,q.y+r);
    shade(q.x,q.y,(leaf ? .53:1.25)*length);
  }
  function protect(p,r){
    heads.push({x:p.x,y:p.y,r});
    mark(p.x,p.y,r,2);
  }
  function headroom(p){
    let room=min(border(p)+guard-3,titleGap(p)-2);
    for(const b of heads){
      let dx=abs(p.x-b.x),dy=abs(p.y-b.y);
      dx=min(dx,abs(N-dx));dy=min(dy,abs(N-dy));
      if(dx<110&&dy<110)room=min(room,Math.sqrt(dx*dx+dy*dy)-b.r-3);
    }
    return room;
  }
  const visited=[];
  function sample(p,type){return clearance(p.x,p.y,type)}
  function support(p){
    let v=potential(p.x,p.y);
    v-=clamp((45-titleGap(p))/44,0,2.5);
    return v-.5*clamp((30-guard-border(p))/30,0,2);
  }
  const {shoot,foliage}=shootTools({support,sample,headroom,titleGap,border,rand,trace,emit,mark});
  function settle(points,w,l,rad,open){
    if(trace)trace.start(points);
    const axis={points,w,nodes:[],depth:l};
    const tip=points.at(-1);
    for(const p of points)mark(p.x,p.y,w+3,1);
    protect(tip,rad);
    const flower=palette[Math.floor(rand()*palette.length)];
    let name=open?(rand()<.41?'cup-'+flower:flower):buds[Math.floor(rand()*buds.length)];
    if(name==='cup-rose')name='cup-red';
    if(name==='rose'&&rand()<.5)name='red';
    const orientation=name.startsWith('cup')||!open?tip.a:PI*2*rand();
    const variant=name+Math.floor(rand()*2);
    emit(l,'tips',variant,tip,orientation,rad*.91);
    wood(points,w,max(.54,w*.39),l);
    makeNodes(axis,points,rand,border,titleGap);
    visited.push(axis);
    return axis;
  }
  function grow(start,a,w,span,l,root=false,lean=0){
    const depth=Math.floor(l/3);
    const open=rand()<(root ? .54 : [.34,.42,.55,.63][depth]);
    const radius=(open?21+rand()*19:7+rand()*8)*[1,1.14,1.43,1.72][depth];
    let chain=shoot(start,a,span,radius,root,lean);
    if(chain)return settle(chain,w,l,radius,open);
    if(!root){
      // Small lateral buds can occupy gaps too short for a full flower.
      if(!open||headroom(start)<0)return null;
      const small=shoot(start,a,min(109,span),7,false,lean);
      return small?settle(small,w,l,7,false):null;
    }
    chain=shoot(start,a,span,8,true,lean);
    if(chain)return settle(chain,w,l,8,false);
    // A crowded entry disappears under its attached terminal, never a loose stub.
    for(let j=0;j<7;j++){
      const aim=a+(j%2?1:-1)*.17*j;
      const tip=advance(start,aim,21);
      if(headroom(tip)>=6)return settle([start,advance(start,a,7),tip],w,l,6,false);
    }
    // The short stem is hidden by a blade when a bud cannot fit.
    const tip=advance(start,a,9);
    if(trace)trace.start([start,tip]);
    wood([start,tip],w,w*.6,l);
    emit(l,'leaves','l'+Math.floor(rand()*16),start,a,19,1);
    return {nodes:[],points:[start,tip],depth:l,w};
  }
  function extend(parents,l,quota){
    const proposals=[];
    for(const axis of parents){
      for(const node of axis.nodes){
        if(node.child||node.paired||border(node.p)+guard<30)continue;
        const a=node.p.a-node.side*(.64+rand()*.54);
        let value=0;
        for(const d of [44,91,153,215]){
          const q=advance(node.p,a,d);
          if(border(q)+guard>25&&titleGap(q)>16)value+=support(q)+min(50,sample(q,0))*.042;
        }
        proposals.push({axis,node,a,value:value*(.38+.62*rand())});
      }
    }
    proposals.sort(function strongest(a,b){return b.value-a.value});
    const kids=[];
    for(const {axis,node,a,value} of proposals){
      if(kids.length===quota||value<.25)break;
      if(!canFork(axis.nodes,node))continue;
      const len=(82+min(value*13,196))*(.73+rand()*.37);
      const shoot=grow(node.p,a,max(.8,axis.w*.72),len,l);
      if(shoot){node.child=true;kids.push(shoot)}
    }
    return kids;
  }
  for(let depth=0;depth<4;depth++){
    const l=depth*3;
    // Reset the substrate, including its wood and light maps, for each
    // independent plant population. Retain exclusions within all three
    // planes of that population. Cover above steers, but cannot veto it.
    landscape(hash(seed+'/'+depth));
    heads.length=0;
    const axes=[];

    for(let root=0;root<[3,4,5,6][depth];root++){
      let hub=null,score=-Infinity;
      for(let i=0;i<30;i++){
        const p={x:rand()*N,y:rand()*N};
        const room=min(titleGap(p),sample(p,0),sample(p,2),sample(p,1));
        const shadow=cover[Math.floor(p.y*48/N)*48+Math.floor(p.x*48/N)];
        const value=min(room,98)+rand()*40-25*shadow;
        if(room>27&&value>score){hub=p;score=value}
      }
      if(!hub)continue;
      const heading=rand()*2*PI;
      for(const side of [0,PI]){
        const a=heading+side;
        axes.push(grow({...hub,a},a,1.98+rand()*.87,358+rand()*308,l,true,rand()-.5));
      }
    }
    for(const axis of axes)foliage(axis,true);
    const first=extend(axes,l,7);
    for(const axis of first)foliage(axis,false);
    let parents=axes.concat(first);
    for(let j=1;j<3;j++){
      plane(0);
      const next=extend(parents,l+j,[10,10,11,12][depth]);
      for(const child of next)foliage(child,false);
      const nested=extend(next,l+j,6);
      for(const child of nested)foliage(child,false);
      parents=next.concat(nested,parents);
    }
  }
  return {layers,seed,home,count:visited.length,fringe};
}

// Both initial growth and re-entry on a solved repeat use the same
// launch rules, shoot integrator, node spacing and lamina placement.
function canFork(nodes,node){
  let prev=null,next=null;
  for(const n of nodes){
    if(!n.child)continue;
    if(n.j<node.j)prev=n;else{next=n;break}
  }
  if(prev&&(node.j-prev.j<9||prev.side===node.side))return false;
  if(next&&(next.j-node.j<9||next.side===node.side))return false;
  return true;
}
function makeNodes(axis,points,rand,border,titleGap){
  let side=rand()<.5?-1:1;
  for(let j=2+Math.floor(rand()*5);j<points.length-4;j+=5+Math.floor(rand()*4)){
    const p=points[j];
    if(border(p)<20-guard||titleGap(p)<14)continue;
    axis.nodes.push({p,side,j,paired:false,child:false});
    side=-side;
  }
}
function shootTools({support,sample,headroom,titleGap,border,rand,trace,emit,mark}){
  // Fixed-length links integrate the local support gradient. Bending compliance
  // rises distally. End selection includes the requested flower's full footprint.
  function shoot(start,a,span,radius,root,lean){
    const points=[{x:start.x,y:start.y,a}];
    let p=start,turn=0,best=-1e6,last=0;
    const count=Math.floor(span/7);
    for(let j=0;j<count;j++){
      let t=j/count;
      if(j>=2){
        const ahead=advance(p,a,25);
        const gradient=support(advance(ahead,a+PI/2,34))-support(advance(ahead,a-PI/2,34));
        const stiffness=.24+2.6*(1-t)**2;
        // A local growth direction eases in after the shared joint.
        const bend=lean*.10*sin(PI*min(1,(j-2)/23));
        turn=.82*turn+.18*clamp(.14*gradient/(.66+stiffness)+bend,-.089,.089);
        a+=turn;
      }
      const next=advance(p,a,7);
      if(border(next)<10-guard||titleGap(next)<0)break;
      if(j>6&&sample(next,2)<-4)break;
      // The previous depth still affects steering. Only wood in the
      // current plane is a hard obstacle, so a shoot can pass underneath.
      if(j>10&&sample(next,0)<-1&&sample(next,1)<0&&sample(p,0)<1)break;
      p=next;points.push(p);
      if(j<3||border(p)+guard<radius+3||sample(p,2)<radius-3)continue;
      const room=headroom(p);
      if(room<radius)continue;
      const score=(j+1)*7+min(48,room)*.74+min(sample(p,0),40)*.31;
      if(score>best){last=j+1;best=score}
    }
    if(last<(root?4:8))return null;
    points.length=last+1;
    // Four local relaxation sweeps. The fixed first tangent is inherited,
    // bending resistance falls with distance, and both ends stay attached.
    for(let sweep=0;sweep<4;sweep++){
      for(let j=2;j<last-1;j++){
        const q=points[j],prev=points[j-1],next=points[j+1];
        const a=atan2(next.y-prev.y,next.x-prev.x);
        const left=advance(q,a+PI/2,13),right=advance(q,a-PI/2,13);
        const force=clamp(support(left)-support(right),-1,1)*(.06+.26*j/last);
        const x=q.x+.37*(prev.x+next.x-2*q.x)-sin(a)*force;
        const y=q.y+.37*(prev.y+next.y-2*q.y)+cos(a)*force;
        if(border({x,y})>9-guard)points[j]={x,y,a};
      }
    }
    return points;
  }
  function foliage(axis,root){
    if(trace)trace.resume(axis.points,axis.nodes);
    for(const node of axis.nodes){
      const {p,side}=node;
      let size=(41+rand()*53)*(root?1:.91)*[1,1.12,1.38,1.54][Math.floor(axis.depth/3)];
      if(axis.points.length<17)size*=.72;
      for(const hand of [side,-side]){
        if(hand!==side&&(!root||rand()>.19))break;
        const a=p.a+hand*(.72+rand()*.76);
        let allowed=0;
        for(let d=7;d<=size;d+=5){
          const q=advance(p,a,d);
          if(border(q)+guard<.27*d+6||titleGap(q)<.29*d+4)break;
          if(d>17&&sample(q,2)<.14*d)break;
          if(d>47&&sample(q,0)<-7)break;
          allowed=d;
        }
        if(allowed<13&&hand!==side)continue;
        let length=max(9,allowed);
        if(hand!==side)node.paired=true;
        const width=.91+rand()*.32;
        emit(axis.depth,'leaves','l'+Math.floor(rand()*16),p,a,length,width);
        const q=advance(p,a,.52*length);
        mark(q.x,q.y,length*.16,0);
      }
    }
  }
  return {shoot,foliage};
}
