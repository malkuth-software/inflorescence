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
  let bark='';
  for(let j=0;j<points.length;j++){
    const p=points[j],a=p.a+PI/2,t=j/(points.length-1);
    const radius=j<2?base:tip+(base-tip)*(1-t)**1.24;
    l.push(point(advance(p,a,radius)));
    r.push(point(advance(p,a,-radius)));
    shine.push(point(advance(p,a,-.34*radius)));
    if(j>0&&(j+index)%6===0){
      const b=advance(p,a,(j%4?.47:-.38)*radius);
      bark+='M'+point(b)+'L'+point(points[j-1]);
    }
  }
  return '<path fill="#b58551" d="M'+l.join('L')+'L'+r.reverse().join('L')+'Z"/><path stroke="#f3c680" opacity=".68" stroke-width="'+quant(min(.76,.48*base))+'" d="M'+shine.join('L')+'"/><path stroke="#644127" opacity=".54" stroke-width=".53" d="'+bark+'"/>';
}
// An edge signature depends only on the address parallel to it. Every interior
// decision uses both coordinates. No neighbour graph is read or modified.
function signature(axis,id){
  const rand=random(hash('Bay/v4/'+axis+'/'+id)), sites=[];
  const n=5+Math.floor(rand()*2);
  for(let i=0;i<n;i++){
    const t=93+(i+.23+.54*rand())*(N-186)/n;
    const a=(axis==='x'?0:PI/2)+(rand()-.5)*1.76;
    const hue=rand(),face=rand()<.5?0:PI;
    sites.push({t,a,depth:(i+1)%4,face,short:rand()<.58?(rand()<.5?1:-1):0,
      width:1.32+rand()*1.43,style:hue<.28?palette[Math.floor(rand()*palette.length)]+(i%2):'l'+Math.floor(rand()*16),
      angle:rand()*PI*2,length:hue<.28?17+rand()*14:50+rand()*25,shift:rand()*.46+.19,place:t+(rand()<.5?-1:1)*48});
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
    for(const s of signature(axis,id)){
      for(const end of [0,1]){
        const e=end*N,dir=end?-1:1;
        const p=axis==='x'?{x:e,y:s.t}:{x:s.t,y:e};
        const place=clamp(s.place,91,N-91);
        const q=axis==='x'?{x:e,y:place}:{x:place,y:e};
        const a=s.a+end*PI;
        // This short, two-sided internode is identical in both neighbours.
        // Start independent growth inside the tile, beyond the coverage fringe.
        const foot=advance(p,a,11);
        const collar=[advance(p,s.a,-12),advance(p,s.a,0),advance(p,s.a,12)];
        shared.push([s.depth*3,branch(collar,s.width,s.width,2)]);
        roots[s.depth].push({p:foot,a,width:s.width,short:s.short===dir});
        const leaf=s.style.startsWith('l');
        const center=leaf?advance(q,s.angle,-s.shift*s.length):q;
        const elem=stamp(s.style,center,s.angle,s.length);
        shared.push([s.depth*3+1,elem]);
        protect(q,leaf?s.length*.39:s.length);
        // Shared leaf foot or flower is carried by a spur across the join.
        const stem=leaf?center:advance(q,s.angle,-s.length*.32);
        const mid={x:(stem.x+p.x)/2+cos(s.a+s.face)*9,y:(stem.y+p.y)/2+sin(s.a+s.face)*9};
        shared.push([s.depth*3,'<path d="M'+point(p)+'Q'+point(mid)+' '+point(stem)+'" stroke="#b9935d" stroke-width="1.24"/>']);
      }
    }
  }
  edges('x',y);edges('y',x);
  const visited=[];
  function sample(p,type){return clearance(p.x,p.y,type)}
  function support(p){
    let v=potential(p.x,p.y);
    if(home)v-=clamp((45-titleGap(p))/44,0,2.5);
    return v-.9*clamp((43-border(p))/43,0,2);
  }
  // Fixed-length links integrate the local support gradient. Bending compliance
  // rises distally. End selection includes the requested flower's full footprint.
  function shoot(start,a,span,radius,root){
    const points=[{x:start.x,y:start.y,a}];
    let p=start,turn=0,best=-1e6,last=0;
    const count=Math.floor(span/7);
    for(let j=0;j<count;j++){
      let t=j/count;
      if(j>=2){
        const ahead=advance(p,a,25);
        const gradient=support(advance(ahead,a+PI/2,34))-support(advance(ahead,a-PI/2,34));
        const stiffness=.24+2.6*(1-t)**2;
        turn=.86*turn+.14*clamp(.135*gradient/(.66+stiffness),-.089,.089);
        a+=turn;
      }
      const next=advance(p,a,7);
      if(border(next)<7||titleGap(next)<0)break;
      if(j>6&&sample(next,2)<-4)break;
      if(j>9&&sample(next,1)<1&&sample(p,1)<4)break;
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
        if(border({x,y})>4)points[j]={x,y,a};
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
    for(let j=4+Math.floor(rand()*4);j<points.length-4;j+=4+Math.floor(rand()*4)){
      const p=points[j];
      if(border(p)<17||titleGap(p)<14)continue;
      axis.nodes.push({p,side,j,paired:false,child:false});
      side=-side;
    }
    visited.push(axis);
    return axis;
  }
  function grow(start,a,w,span,l,root=false){
    const open=rand()<(root ? .58 : .39);
    const radius=open?22+rand()*19:8+rand()*8;
    let chain=shoot(start,a,span,radius,root);
    if(chain)return settle(chain,w,l,radius,open);
    if(!root)return null;
    chain=shoot(start,a,span,8,true);
    if(chain)return settle(chain,w,l,8,false);
    // A crowded entry disappears under its attached terminal, never a loose stub.
    const pts=[start,advance(start,a,7),advance(start,a,15),advance(start,a,22)];
    return settle(pts,w,l,7,false);
  }
  function foliage(axis,root){
    for(const node of axis.nodes){
      const {p,side}=node;
      let size=(43+rand()*51)*(root?1:.91);
      if(axis.points.length<17)size*=.72;
      for(const hand of [side,-side]){
        if(hand!==side&&(!root||rand()>.19))break;
        const a=p.a+hand*(.72+rand()*.76);
        let allowed=0;
        for(let d=7;d<=size;d+=5){
          const q=advance(p,a,d);
          if(border(q)<.44*d+5||titleGap(q)<.3*d+4)break;
          if(d>17&&sample(q,2)<.14*d)break;
          if(d>33&&sample(q,0)<-3)break;
          allowed=d;
        }
        if(allowed<13&&hand!==side)continue;
        const length=max(9,allowed);
        if(hand!==side)node.paired=true;
        const width=.89+rand()*.32;
        emit(axis.depth,'leaves','l'+Math.floor(rand()*16),p,a,length,width);
        const q=advance(p,a,.52*length);
        mark(q.x,q.y,length*.20,0);
      }
    }
  }
  function extend(parents,l,quota){
    const proposals=[];
    for(const axis of parents){
      for(const node of axis.nodes){
        if(node.child||node.paired||border(node.p)<38)continue;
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
      if(kids.length===quota||value<1)break;
      let prev=null,next=null;
      for(const n of axis.nodes){
        if(!n.child)continue;
        if(n.j<node.j)prev=n;else{next=n;break}
      }
      if(prev&&(node.j-prev.j<9||prev.side===node.side))continue;
      if(next&&(next.j-node.j<9||next.side===node.side))continue;
      const len=(90+min(value*14,200))*(.78+rand()*.3);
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
      const span=entry.short?63+rand()*87:395+rand()*252;
      axes.push(grow(entry.p,entry.a,entry.width,span,l,true));
    }
    for(const axis of axes)foliage(axis,true);
    const first=extend(axes,l,5);
    for(const axis of first)foliage(axis,false);
    let parents=axes.concat(first);
    for(let j=1;j<3;j++){
      plane(0);
      const next=extend(parents,l+j,8-depth);
      for(const child of next)foliage(child,false);
      const nested=extend(next,l+j,4-depth);
      for(const child of nested)foliage(child,false);
      parents=next.concat(nested);
    }
  }
  for(const [l,elem] of shared)layers[l].wood.push(elem);
  return {layers,seed,home,count:visited.length};
}
