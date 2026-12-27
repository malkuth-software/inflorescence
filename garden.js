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
function point(p){return quant(p.x)+' '+quant(p.y)}
function stamp(name,p,a,len,width=1){
  return '<use xlink:href="#'+name+'" transform="translate('+point(p)+') rotate('+quant(a*180/PI)+') scale('+quant(len)+' '+quant(len*width)+')"/>';
}
function branch(points,base,tip,index){
  const l=[],r=[],shine=[];
  let bark='',flecks='';
  const grain=random(hash('wood/'+point(points[0])+'/'+index));
  for(let j=0;j<points.length;j++){
    const p=points[j],a=p.a+PI/2,t=j/(points.length-1);
    const radius=j<2?base:tip+(base-tip)*(1-t)**1.24;
    l.push(point(advance(p,a,radius)));
    r.push(point(advance(p,a,-radius)));
    shine.push(point(advance(p,a,-.34*radius)));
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
  return '<path fill="#b58551" d="M'+l.join('L')+'L'+r.reverse().join('L')+'Z"/><path stroke="#f3c680" opacity=".68" stroke-width="'+quant(min(.76,.48*base))+'" d="M'+shine.join('L')+'"/><path stroke="#644127" opacity=".54" stroke-width=".42" d="'+bark+'"/><path stroke="#ffe29d" opacity=".43" stroke-width=".4" d="'+flecks+'"/>';
}
// An edge signature depends only on the address parallel to it. Every interior
// decision uses both coordinates. No neighbour graph is read or modified.
function signature(axis,id){
  const rand=random(hash('Bay/joint/'+axis+'/'+id)),sites=[];
  const n=6+Math.floor(rand()*2);
  const order=[0,1,2,3];
  function shuffle(){
    for(let k=3;k>0;k--){
      const j=Math.floor(rand()*(k+1)),v=order[j];order[j]=order[k];order[k]=v;
    }
  }
  for(let i=0;i<n;i++){
    const t=(i+.21+.58*rand())*N/n;
    const a=(axis==='x'?0:PI/2)+(rand()-.5)*1.98;
    if(i%4===0)shuffle();
    sites.push({t,a,width:1.04+rand()*1.28,depth:order[i%4]});
  }
  // Low leaves can straddle the margin. No flower or long continuation
  // is prescribed by the seam, and no plant is started by this decoration.
  for(let j=0;j<n;j++){
    const s=sites[j];
    const direction=j===n-1?-1:j===0?1:rand()<.5?1:-1;
    s.reach=direction*min(104,abs(sites[j+direction].t-s.t)*.64);
    s.shift=rand()*60-30;
    s.leaf=Math.floor(rand()*16);
  }
  return sites;
}
function scene(x,y,wasm){
  const seed=hash('Inflorescence/'+x+'/'+y),rand=random(seed);
  const home=x==='0'&&y==='0';
  const layers=Array.from({length:12},function layer(){return {wood:[],leaves:[],tips:[]}});
  const roots=[[],[],[],[]],heads=[],shared=[];
  const {landscape,plane,mark,clearance,potential}=wasm;
  landscape(seed);
  function titleGap(p){
    return home?max(abs(p.x-534)-454,abs(p.y-534)-137):2000;
  }
  function emit(l,part,id,p,a,length,width){
    layers[l][part].push(stamp(id,p,a,length,width));
  }
  function protect(p,r){
    heads.push({x:p.x,y:p.y,r});
    mark(p.x,p.y,r,2);
  }
  function headroom(p){
    let room=min(border(p)-3,titleGap(p)-2);
    for(const b of heads)room=min(room,dist(p,b)-b.r-3);
    return room;
  }
  function edges(axis,id){
    // The stroke meets both boundaries at the agreed width and tangent.
    // The two continuations draw independently from this tile's stream.
    for(const s of signature(axis,id)){
      for(const end of [0,1]){
        const e=end*N;
        const p=axis==='x'?{x:e,y:s.t}:{x:s.t,y:e};
        const a=s.a+end*PI;
        const foot=advance(p,a,16);
        const collar=[advance(p,s.a,-17),advance(p,s.a,0),advance(p,s.a,17)];
        const depth=s.depth;
        shared.push([depth*3,branch(collar,s.width,s.width,2)]);
        const direction=axis==='x'?PI/2:0;
        const q=advance(p,direction,s.reach*.49);
        const along=direction+(s.reach<0?PI:0);
        const shoulder=advance(q,direction+PI/2,s.shift);
        const stalk=[{...p,a:along}, {...shoulder,a:along},{...advance(q,direction,s.reach*.32),a:along}];
        // A narrow, shaded branch trailing across the edge. Its tips can
        // continue on either side of the join.
        const last=stalk[2];
        const link='<path d="M'+point(p)+'Q'+point(shoulder)+' '+point(last)+'" stroke="#a88750" stroke-width="1.2"/>';
        const sprig=stamp('l'+s.leaf,last,along+.58,abs(s.reach)*.65);
        const other=stamp('l'+((s.leaf+7)%16),last,along-1.05,abs(s.reach)*.47);
        shared.push([5,'<g opacity=".86">'+link+sprig+other+'</g>']);
        roots[depth].push({p:foot,a,width:s.width,short:rand()<.31,turn:rand()-.5});
      }
    }
  }

  edges('x',y);edges('y',x);
  const visited=[];
  function sample(p,type){return clearance(p.x,p.y,type)}
  function support(p){
    let v=potential(p.x,p.y);
    if(home)v-=clamp((45-titleGap(p))/44,0,2.5);
    return v-.4*clamp((30-border(p))/30,0,2);
  }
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
        const bend=lean*.132*sin(PI*min(1,(j-2)/23));
        turn=.82*turn+.18*clamp(.14*gradient/(.66+stiffness)+bend,-.089,.089);
        a+=turn;
      }
      const next=advance(p,a,7);
      if(border(next)<10||titleGap(next)<0)break;
      if(j>6&&sample(next,2)<-4)break;
      // The previous depth still affects steering. Only wood in the
      // current plane is a hard obstacle, so a shoot can pass underneath.
      if(j>10&&sample(next,0)<-1&&sample(next,1)<0&&sample(p,0)<1)break;
      p=next;points.push(p);
      if(j<3||border(p)<radius+3||sample(p,2)<radius-3)continue;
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
        if(border({x,y})>9)points[j]={x,y,a};
      }
    }
    return points;
  }
  function settle(points,w,l,rad,open){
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
    layers[l].wood.push(branch(points,w,max(.54,w*.39),visited.length));
    let side=rand()<.5?-1:1;
    for(let j=2+Math.floor(rand()*5);j<points.length-4;j+=5+Math.floor(rand()*4)){
      const p=points[j];
      if(border(p)<20||titleGap(p)<14)continue;
      axis.nodes.push({p,side,j,paired:false,child:false});
      side=-side;
    }
    visited.push(axis);
    return axis;
  }
  function grow(start,a,w,span,l,root=false,lean=0){
    const open=rand()<(root ? .46 : .31);
    const radius=open?21+rand()*19:7+rand()*8;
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
    layers[l].wood.push(branch([start,tip],w,w*.6,visited.length));
    emit(l,'leaves','l'+Math.floor(rand()*16),start,a,19,1);
    return {nodes:[],points:[start,tip],depth:l,w};
  }
  function foliage(axis,root){
    for(const node of axis.nodes){
      const {p,side}=node;
      let size=(41+rand()*53)*(root?1:.91);
      if(axis.points.length<17)size*=.72;
      for(const hand of [side,-side]){
        if(hand!==side&&(!root||rand()>.19))break;
        const a=p.a+hand*(.72+rand()*.76);
        let allowed=0;
        for(let d=7;d<=size;d+=5){
          const q=advance(p,a,d);
          if(border(q)<.27*d+6||titleGap(q)<.29*d+4)break;
          if(d>17&&sample(q,2)<.14*d)break;
          if(d>33&&sample(q,0)<-6)break;
          allowed=d;
        }
        if(allowed<13&&hand!==side)continue;
        let length=max(9,allowed);
        if(hand!==side)node.paired=true;
        const width=.91+rand()*.32;
        // Test both corners at the foot as well as the tip; a short oblique
        // blade can stick out behind its attachment.
        const dx=abs(cos(a)),dy=abs(sin(a));
        const half=.42*width;
        const xSpace=(cos(a)<0?p.x:N-p.x)-5;
        const ySpace=(sin(a)<0?p.y:N-p.y)-5;
        length=min(length,xSpace/(dx+dy*half),ySpace/(dy+dx*half),
          (min(p.x,N-p.x)-5)/(.02+dy*half),(min(p.y,N-p.y)-5)/(.02+dx*half));
        emit(axis.depth,'leaves','l'+Math.floor(rand()*16),p,a,length,width);
        const q=advance(p,a,.52*length);
        mark(q.x,q.y,length*.16,0);
      }
    }
  }
  function extend(parents,l,quota){
    const proposals=[];
    for(const axis of parents){
      for(const node of axis.nodes){
        if(node.child||node.paired||border(node.p)<30)continue;
        const a=node.p.a-node.side*(.64+rand()*.54);
        let value=0;
        for(const d of [44,91,153,215]){
          const q=advance(node.p,a,d);
          if(border(q)>25&&titleGap(q)>16)value+=support(q)+min(50,sample(q,0))*.042;
        }
        proposals.push({axis,node,a,value:value*(.38+.62*rand())});
      }
    }
    proposals.sort(function strongest(a,b){return b.value-a.value});
    const kids=[];
    for(const {axis,node,a,value} of proposals){
      if(kids.length===quota||value<.25)break;
      let prev=null,next=null;
      for(const n of axis.nodes){
        if(!n.child)continue;
        if(n.j<node.j)prev=n;else{next=n;break}
      }
      if(prev&&(node.j-prev.j<9||prev.side===node.side))continue;
      if(next&&(next.j-node.j<9||next.side===node.side))continue;
      const len=(82+min(value*13,196))*(.73+rand()*.37);
      const shoot=grow(node.p,a,max(.8,axis.w*.72),len,l);
      if(shoot){node.child=true;kids.push(shoot)}
    }
    return kids;
  }
  for(let depth=0;depth<4;depth++){
    const l=depth*3;
    plane(1);
    const axes=[];
    for(const entry of roots[depth]){
      const span=entry.short?82+rand()*166:446+rand()*319;
      axes.push(grow(entry.p,entry.a,entry.width,span,l,true,entry.turn));
    }
    // A paired interior stem grows through the biggest unserved opening.
    // Its two halves have the same foot and opposite initial tangents.
    let hub=null,score=-Infinity;
    for(let i=0;i<32;i++){
      const p={x:120+rand()*(N-240),y:120+rand()*(N-240)};
      const room=min(titleGap(p),sample(p,0),sample(p,2),sample(p,1));
      if(room>23&&room>score){hub=p;score=room}
    }
    if(hub){
      const heading=rand()*2*PI;
      for(const side of [0,PI]){
        const a=heading+side;
        axes.push(grow({...hub,a},a,1.87,218+rand()*193,l,true,rand()-.5));
      }
    }
    for(const axis of axes)foliage(axis,true);
    const first=extend(axes,l,8);
    for(const axis of first)foliage(axis,false);
    let parents=axes.concat(first);
    for(let j=1;j<3;j++){
      plane(0);
      const next=extend(parents,l+j,12-depth);
      for(const child of next)foliage(child,false);
      const nested=extend(next,l+j,7-depth);
      for(const child of nested)foliage(child,false);
      parents=next.concat(nested,parents);
    }
  }
  for(const [level,element] of shared)layers[level].wood.push(element);
  return {layers,seed,home,count:visited.length};
}
