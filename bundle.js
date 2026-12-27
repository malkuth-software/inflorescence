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

'use strict';
function inlay(){
  const rng=random(72716);
  const out=[];
  const letters='<path id="name" transform="translate(74 571) scale('+920/lettering.width+')" d="'+lettering.d+'"/>';
  out.push('<defs>'+letters+'<clipPath id="letterpress"><use xlink:href="#name"/></clipPath><linearGradient id="gilt" x2="0" y2="1"><stop stop-color="#f4c078"/><stop offset=".45" stop-color="#fff0bc"/><stop offset="1" stop-color="#d6954e"/></linearGradient></defs>');
  out.push('<use xlink:href="#name" y="4" fill="#081e22" stroke="#061b20" stroke-width="24"/><use xlink:href="#name" fill="url(#gilt)" stroke="#ffe5aa" stroke-width="12"/>');
  const vines=[];
  for(let j=0;j<27;j++){
    const angle=-1.12+rng()*.54;
    let p={x:15+j*37,y:620,a:angle};
    const pts=[p];
    for(let n=1;n<=21;n++){
      const a=angle+sin(n*.36+j)*.58;
      p=advance(p,a,10.5);pts.push(p);
      const h=a+(n%2?1:-1)*1.15;
      vines.push(stamp('l'+Math.floor(rng()*16),p,h,13+rng()*12));
      if(rng()<.39)vines.push(stamp(['red1','white1','sky0','orange0','rose0'][Math.floor(rng()*5)],advance(p,h,14),h,5+rng()*5));
    }
    vines.push(branch(pts,1,.32,j));
  }
  out.push('<g clip-path="url(#letterpress)" opacity=".70">'+vines.join('')+'</g><use xlink:href="#name" fill="none" stroke="#ffe5aa" stroke-width="7"/>');
  for(const dir of [1,-1]){
    let p={x:534,y:421,a:dir===1?0:PI},z=[p];
    for(let j=0;j<18;j++){
      const a=(dir===1?0:PI)+dir*.38*cos(.44*j+.65);
      p=advance(p,a,9);z.push(p);
      if(j%2){
        const h=a+dir*(j%4===1?.86:-.94);
        out.push(stamp('l'+Math.floor(rng()*16),p,h,37-j));
      }
    }
    out.push(branch(z,1.25,.33,1),stamp('yellow1',p,0,6));
  }
  out.push(stamp('red0',{x:534,y:418},-1,25),stamp('sky1',{x:503,y:426},.5,11),stamp('white0',{x:567,y:425},.5,13));
  return '<g id="frontispiece">'+out.join('')+'</g>';
}
function body(scene){
  const parts=['<use xlink:href="#paper" transform="scale(1068)"/>'];
  for(let i=3;i>=0;i--){
    parts.push('<g id="plant-'+i+'" opacity="'+[1,.61,.39,.23][i]+'">');
    for(let j=0;j<3;j++){
      const l=scene.layers[i*3+j];
      parts.push('<g id="plane-'+i+'-'+j+'" opacity="'+[.85,.96,1][j]+'">',...l.wood,...l.leaves,...l.tips,'</g>');
    }
    parts.push('</g>');
  }
  if(scene.home)parts.push(inlay());
  return parts.join('');
}
function svg(markup,side,title,materials){
  let defs='';
  for(const [id,v] of Object.entries(materials)){
    if(!markup.includes('#'+id+'"'))continue;
    defs+='<image id="'+id+'" x="'+v[0]+'" y="'+v[1]+'" width="'+v[2]+'" height="'+v[3]+'" preserveAspectRatio="none" xlink:href="data:image/png;base64,'+v[4]+'"/>';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+side+'" height="'+side+'" viewBox="0 0 1068 1068" fill="none" stroke-linejoin="round" stroke-linecap="round"><title>'+title+'</title><defs>'+defs+'</defs><rect width="1068" height="1068" fill="#102e32"/>'+markup+'</svg>';
}

const lettering={"d": "M217 -81Q217 -52 222.5 -37.0Q228 -22 244.0 -17.0Q260 -12 293 -12Q296 -12 296.0 -6.0Q296 0 293 0Q268 0 237.0 -1.0Q206 -2 168 -2Q133 -2 101.0 -1.0Q69 0 44 0Q41 0 41.0 -6.0Q41 -12 44 -12Q76 -12 93.0 -17.0Q110 -22 115.5 -37.0Q121 -52 121 -81V-544Q121 -573 115.5 -587.5Q110 -602 93.0 -607.5Q76 -613 44 -613Q41 -613 41.0 -619.0Q41 -625 44 -625Q69 -625 101.0 -623.5Q133 -622 168 -622Q206 -622 237.5 -623.5Q269 -625 293 -625Q296 -625 296.0 -619.0Q296 -613 293 -613Q261 -613 244.5 -607.0Q228 -601 222.5 -586.0Q217 -571 217 -542Z M655 0Q652 0 652.0 -6.0Q652 -12 655 -12Q689 -12 700.0 -26.0Q711 -40 711 -81V-231Q711 -287 690.5 -313.5Q670 -340 626 -340Q594 -340 560.5 -322.5Q527 -305 505 -274L500 -286Q539 -339 582.5 -368.5Q626 -398 676 -398Q732 -398 762.0 -364.5Q792 -331 792 -274V-81Q792 -40 803.5 -26.0Q815 -12 849 -12Q852 -12 852.0 -6.0Q852 0 849 0Q830 0 805.0 -1.0Q780 -2 752 -2Q725 -2 699.5 -1.0Q674 0 655 0ZM386 0Q383 0 383.0 -6.0Q383 -12 386 -12Q420 -12 431.0 -26.0Q442 -40 442 -81V-272Q442 -304 435.0 -319.0Q428 -334 410 -334Q401 -334 388.0 -330.0Q375 -326 360 -319Q356 -318 353.5 -323.5Q351 -329 354 -330L485 -394Q490 -396 492 -396Q502 -396 512.5 -373.0Q523 -350 523 -306V-81Q523 -40 534.5 -26.0Q546 -12 580 -12Q583 -12 583.0 -6.0Q583 0 580 0Q561 0 536.0 -1.0Q511 -2 483 -2Q456 -2 430.5 -1.0Q405 0 386 0Z M903 0Q899 0 899.0 -6.0Q899 -12 903 -12Q942 -12 954.0 -25.0Q966 -38 966 -81V-306Q966 -329 960.5 -339.5Q955 -350 940.5 -353.5Q926 -357 899 -357Q896 -357 896.0 -365.5Q896 -374 899 -374Q936 -374 949.5 -383.5Q963 -393 964 -418Q969 -584 1026.0 -655.0Q1083 -726 1193 -726Q1248 -726 1279.0 -711.0Q1310 -696 1310 -669Q1310 -648 1296.0 -637.0Q1282 -626 1265 -626Q1243 -626 1233.0 -637.0Q1223 -648 1215 -663Q1206 -681 1193.5 -693.0Q1181 -705 1155 -705Q1108 -705 1077.5 -643.0Q1047 -581 1047 -439V-81Q1047 -52 1053.0 -37.0Q1059 -22 1079.0 -17.0Q1099 -12 1139 -12Q1143 -12 1143.0 -6.0Q1143 0 1139 0Q1105 0 1072.5 -1.0Q1040 -2 1005 -2Q977 -2 950.5 -1.0Q924 0 903 0ZM1160 -336Q1121 -345 1085.5 -348.5Q1050 -352 1010 -352V-376Q1049 -376 1085.5 -379.0Q1122 -382 1163 -386Q1166 -386 1168.0 -379.0Q1170 -372 1170 -362Q1170 -353 1167.0 -344.0Q1164 -335 1160 -336Z M1222 0Q1219 0 1219.0 -6.0Q1219 -12 1222 -12Q1255 -12 1267.0 -26.0Q1279 -40 1279 -81V-592Q1279 -627 1273.0 -642.5Q1267 -658 1250 -658Q1236 -658 1209 -646Q1206 -645 1203.0 -651.0Q1200 -657 1202 -658L1343 -724Q1345 -725 1347 -725Q1351 -725 1356.0 -721.0Q1361 -717 1361 -714V-81Q1361 -40 1372.5 -26.0Q1384 -12 1418 -12Q1421 -12 1421.0 -6.0Q1421 0 1418 0Q1399 0 1373.5 -1.0Q1348 -2 1320 -2Q1292 -2 1266.5 -1.0Q1241 0 1222 0Z M1691 13Q1629 13 1584.0 -16.0Q1539 -45 1514.0 -93.5Q1489 -142 1489 -198Q1489 -250 1509.0 -288.0Q1529 -326 1561.5 -350.5Q1594 -375 1632.5 -387.0Q1671 -399 1708 -399Q1771 -399 1816.0 -369.0Q1861 -339 1884.5 -292.0Q1908 -245 1908 -192Q1908 -130 1878.0 -84.0Q1848 -38 1799.0 -12.5Q1750 13 1691 13ZM1721 -7Q1765 -7 1789.0 -45.5Q1813 -84 1813 -160Q1813 -229 1793.5 -278.0Q1774 -327 1743.0 -353.0Q1712 -379 1675 -379Q1631 -379 1607.0 -342.5Q1583 -306 1583 -233Q1583 -167 1601.0 -116.0Q1619 -65 1650.5 -36.0Q1682 -7 1721 -7Z M2103 -271 2096 -283Q2134 -328 2160.5 -352.5Q2187 -377 2205.0 -386.5Q2223 -396 2239 -396Q2260 -396 2281.5 -381.5Q2303 -367 2303 -345Q2303 -327 2292.0 -315.0Q2281 -303 2261 -303Q2243 -303 2233.0 -313.0Q2223 -323 2214.0 -332.0Q2205 -341 2189 -341Q2181 -341 2172.0 -336.5Q2163 -332 2147.0 -317.0Q2131 -302 2103 -271ZM1989 0Q1986 0 1986.0 -6.0Q1986 -12 1989 -12Q2023 -12 2034.0 -26.0Q2045 -40 2045 -81V-272Q2045 -304 2038.0 -319.0Q2031 -334 2013 -334Q2004 -334 1991.0 -330.0Q1978 -326 1963 -319Q1959 -318 1956.5 -323.5Q1954 -329 1957 -330L2088 -394Q2093 -396 2095 -396Q2105 -396 2115.5 -373.0Q2126 -350 2126 -306V-81Q2126 -54 2134.0 -38.5Q2142 -23 2162.0 -17.5Q2182 -12 2218 -12Q2222 -12 2222.0 -6.0Q2222 0 2218 0Q2192 0 2158.5 -1.0Q2125 -2 2086 -2Q2059 -2 2033.5 -1.0Q2008 0 1989 0Z M2557 12Q2494 12 2450.0 -15.0Q2406 -42 2383.5 -86.5Q2361 -131 2361 -181Q2361 -241 2390.0 -289.0Q2419 -337 2469.0 -366.0Q2519 -395 2582 -395Q2641 -395 2674.0 -367.0Q2707 -339 2707 -280Q2707 -267 2705.0 -259.0Q2703 -251 2696 -251H2614Q2617 -309 2600.5 -342.0Q2584 -375 2546 -375Q2501 -375 2475.5 -333.5Q2450 -292 2450 -223Q2450 -165 2468.0 -122.5Q2486 -80 2521.0 -56.0Q2556 -32 2607 -32Q2638 -32 2659.0 -40.5Q2680 -49 2704 -62Q2706 -64 2709.5 -60.0Q2713 -56 2711 -53Q2675 -18 2637.5 -3.0Q2600 12 2557 12ZM2421 -250 2420 -267 2642 -271V-251Z M2860 -334Q2860 -311 2872.0 -294.0Q2884 -277 2903.0 -263.5Q2922 -250 2944 -238Q2969 -224 2992.5 -209.0Q3016 -194 3032.0 -172.5Q3048 -151 3048 -117Q3048 -85 3031.5 -55.5Q3015 -26 2982.5 -7.5Q2950 11 2901 11Q2876 11 2852.0 5.0Q2828 -1 2800 -17Q2798 -19 2796.0 -22.0Q2794 -25 2794 -29L2792 -121Q2792 -124 2797.5 -124.5Q2803 -125 2804 -122Q2815 -90 2834.5 -64.0Q2854 -38 2878.5 -23.5Q2903 -9 2929 -9Q2954 -9 2968.5 -22.5Q2983 -36 2982 -64Q2982 -92 2969.0 -110.5Q2956 -129 2936.5 -142.0Q2917 -155 2896 -166Q2872 -179 2849.5 -192.5Q2827 -206 2812.0 -227.5Q2797 -249 2797 -284Q2797 -325 2817.5 -349.5Q2838 -374 2871.0 -385.5Q2904 -397 2939 -397Q2960 -397 2978.5 -394.0Q2997 -391 3019 -382Q3028 -379 3028 -371Q3028 -352 3027.0 -332.0Q3026 -312 3026 -287Q3026 -285 3020.0 -285.0Q3014 -285 3014 -287Q3014 -307 2998.0 -328.0Q2982 -349 2957.5 -363.5Q2933 -378 2906 -378Q2888 -378 2874.0 -369.0Q2860 -360 2860 -334Z M3324 12Q3255 12 3211.0 -17.5Q3167 -47 3145.5 -93.0Q3124 -139 3124 -186Q3124 -236 3144.5 -275.0Q3165 -314 3199.0 -340.5Q3233 -367 3273.5 -381.0Q3314 -395 3354 -395Q3383 -395 3411.0 -387.0Q3439 -379 3457.5 -363.0Q3476 -347 3476 -325Q3476 -309 3464.0 -296.5Q3452 -284 3428 -284Q3406 -284 3393.5 -295.5Q3381 -307 3373 -328Q3365 -350 3354.0 -362.0Q3343 -374 3317 -374Q3269 -374 3242.0 -330.5Q3215 -287 3215 -218Q3215 -167 3230.5 -125.0Q3246 -83 3281.0 -57.5Q3316 -32 3374 -32Q3403 -32 3425.5 -39.0Q3448 -46 3472 -61Q3474 -63 3477.5 -59.0Q3481 -55 3479 -53Q3444 -21 3407.5 -4.5Q3371 12 3324 12Z M3746 12Q3683 12 3639.0 -15.0Q3595 -42 3572.5 -86.5Q3550 -131 3550 -181Q3550 -241 3579.0 -289.0Q3608 -337 3658.0 -366.0Q3708 -395 3771 -395Q3830 -395 3863.0 -367.0Q3896 -339 3896 -280Q3896 -267 3894.0 -259.0Q3892 -251 3885 -251H3803Q3806 -309 3789.5 -342.0Q3773 -375 3735 -375Q3690 -375 3664.5 -333.5Q3639 -292 3639 -223Q3639 -165 3657.0 -122.5Q3675 -80 3710.0 -56.0Q3745 -32 3796 -32Q3827 -32 3848.0 -40.5Q3869 -49 3893 -62Q3895 -64 3898.5 -60.0Q3902 -56 3900 -53Q3864 -18 3826.5 -3.0Q3789 12 3746 12ZM3610 -250 3609 -267 3831 -271V-251Z M4247 0Q4244 0 4244.0 -6.0Q4244 -12 4247 -12Q4281 -12 4292.0 -26.0Q4303 -40 4303 -81V-231Q4303 -287 4282.5 -313.5Q4262 -340 4218 -340Q4186 -340 4152.5 -322.5Q4119 -305 4097 -274L4092 -286Q4131 -339 4174.5 -368.5Q4218 -398 4268 -398Q4324 -398 4354.0 -364.5Q4384 -331 4384 -274V-81Q4384 -40 4395.5 -26.0Q4407 -12 4441 -12Q4444 -12 4444.0 -6.0Q4444 0 4441 0Q4422 0 4397.0 -1.0Q4372 -2 4344 -2Q4317 -2 4291.5 -1.0Q4266 0 4247 0ZM3978 0Q3975 0 3975.0 -6.0Q3975 -12 3978 -12Q4012 -12 4023.0 -26.0Q4034 -40 4034 -81V-272Q4034 -304 4027.0 -319.0Q4020 -334 4002 -334Q3993 -334 3980.0 -330.0Q3967 -326 3952 -319Q3948 -318 3945.5 -323.5Q3943 -329 3946 -330L4077 -394Q4082 -396 4084 -396Q4094 -396 4104.5 -373.0Q4115 -350 4115 -306V-81Q4115 -40 4126.5 -26.0Q4138 -12 4172 -12Q4175 -12 4175.0 -6.0Q4175 0 4172 0Q4153 0 4128.0 -1.0Q4103 -2 4075 -2Q4048 -2 4022.5 -1.0Q3997 0 3978 0Z M4699 12Q4630 12 4586.0 -17.5Q4542 -47 4520.5 -93.0Q4499 -139 4499 -186Q4499 -236 4519.5 -275.0Q4540 -314 4574.0 -340.5Q4608 -367 4648.5 -381.0Q4689 -395 4729 -395Q4758 -395 4786.0 -387.0Q4814 -379 4832.5 -363.0Q4851 -347 4851 -325Q4851 -309 4839.0 -296.5Q4827 -284 4803 -284Q4781 -284 4768.5 -295.5Q4756 -307 4748 -328Q4740 -350 4729.0 -362.0Q4718 -374 4692 -374Q4644 -374 4617.0 -330.5Q4590 -287 4590 -218Q4590 -167 4605.5 -125.0Q4621 -83 4656.0 -57.5Q4691 -32 4749 -32Q4778 -32 4800.5 -39.0Q4823 -46 4847 -61Q4849 -63 4852.5 -59.0Q4856 -55 4854 -53Q4819 -21 4782.5 -4.5Q4746 12 4699 12Z M5121 12Q5058 12 5014.0 -15.0Q4970 -42 4947.5 -86.5Q4925 -131 4925 -181Q4925 -241 4954.0 -289.0Q4983 -337 5033.0 -366.0Q5083 -395 5146 -395Q5205 -395 5238.0 -367.0Q5271 -339 5271 -280Q5271 -267 5269.0 -259.0Q5267 -251 5260 -251H5178Q5181 -309 5164.5 -342.0Q5148 -375 5110 -375Q5065 -375 5039.5 -333.5Q5014 -292 5014 -223Q5014 -165 5032.0 -122.5Q5050 -80 5085.0 -56.0Q5120 -32 5171 -32Q5202 -32 5223.0 -40.5Q5244 -49 5268 -62Q5270 -64 5273.5 -60.0Q5277 -56 5275 -53Q5239 -18 5201.5 -3.0Q5164 12 5121 12ZM4985 -250 4984 -267 5206 -271V-251Z", "width": 5312};

const workerCode="const binary=\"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\";\n'use strict';\n// Graph coordinates are local doubles. World addresses stay as decimal integer strings.\nconst N=1068, PI=Math.PI, {cos,sin,abs,min,max,hypot,atan2}=Math;\nconst palette=['red','white','sky','red','lilac','rose','orange','white','red','sky','lilac','rose'];\nconst buds=['bud','yellow','cream-tip','azure','bud','bud','yellow','azure'];\nfunction hash(s){\n  let v=2166136261;\n  for(let i=0;i<s.length;i++)v=Math.imul(v^s.charCodeAt(i),16777619);\n  v=Math.imul(v^(v>>>16),0x7feb352d);\n  return (v^(v>>>15))>>>0;\n}\nfunction random(seed){\n  let s=seed||23;\n  return function uniform(){s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296}\n}\nfunction clamp(v,a,b){return min(b,max(a,v))}\nfunction advance(p,a,l){return {x:p.x+l*cos(a),y:p.y+l*sin(a),a}}\nfunction border(p){return min(p.x,p.y,N-p.x,N-p.y)}\nfunction dist(a,b){return hypot(a.x-b.x,a.y-b.y)}\nfunction quant(v){return Math.round(v*100)/100}\nfunction point(p){return quant(p.x)+' '+quant(p.y)}\nfunction stamp(name,p,a,len,width=1){\n  return '<use xlink:href=\"#'+name+'\" transform=\"translate('+point(p)+') rotate('+quant(a*180/PI)+') scale('+quant(len)+' '+quant(len*width)+')\"/>';\n}\nfunction branch(points,base,tip,index){\n  const l=[],r=[],shine=[];\n  let bark='';\n  for(let j=0;j<points.length;j++){\n    const p=points[j],a=p.a+PI/2,t=j/(points.length-1);\n    const radius=j<2?base:tip+(base-tip)*(1-t)**1.24;\n    l.push(point(advance(p,a,radius)));\n    r.push(point(advance(p,a,-radius)));\n    shine.push(point(advance(p,a,-.34*radius)));\n    if(j>0&&(j+index)%6===0){\n      const b=advance(p,a,(j%4?.47:-.38)*radius);\n      bark+='M'+point(b)+'L'+point(points[j-1]);\n    }\n  }\n  return '<path fill=\"#b58551\" d=\"M'+l.join('L')+'L'+r.reverse().join('L')+'Z\"/><path stroke=\"#f3c680\" opacity=\".68\" stroke-width=\"'+quant(min(.76,.48*base))+'\" d=\"M'+shine.join('L')+'\"/><path stroke=\"#644127\" opacity=\".54\" stroke-width=\".53\" d=\"'+bark+'\"/>';\n}\n// An edge signature depends only on the address parallel to it. Every interior\n// decision uses both coordinates. No neighbour graph is read or modified.\nfunction signature(axis,id){\n  const rand=random(hash('Bay/v4/'+axis+'/'+id)), sites=[];\n  const n=5+Math.floor(rand()*2);\n  for(let i=0;i<n;i++){\n    const t=93+(i+.23+.54*rand())*(N-186)/n;\n    const a=(axis==='x'?0:PI/2)+(rand()-.5)*1.76;\n    const hue=rand(),face=rand()<.5?0:PI;\n    sites.push({t,a,depth:(i+1)%4,face,short:rand()<.58?(rand()<.5?1:-1):0,\n      width:1.32+rand()*1.43,style:hue<.28?palette[Math.floor(rand()*palette.length)]+(i%2):'l'+Math.floor(rand()*16),\n      angle:rand()*PI*2,length:hue<.28?17+rand()*14:50+rand()*25,shift:rand()*.46+.19,place:t+(rand()<.5?-1:1)*48});\n  }\n  return sites;\n}\nfunction scene(x,y,wasm){\n  const seed=hash('Inflorescence/'+x+'/'+y),rand=random(seed);\n  const home=x==='0'&&y==='0';\n  const layers=Array.from({length:12},function layer(){return {wood:[],leaves:[],tips:[]}});\n  const roots=[[],[],[],[]],heads=[],shared=[];\n  const {landscape,plane,mark,clearance,potential}=wasm;\n  landscape(seed);\n  function titleGap(p){\n    return home?max(abs(p.x-534)-454,abs(p.y-534)-137):2000;\n  }\n  function emit(l,part,id,p,a,length,width){\n    layers[l][part].push(stamp(id,p,a,length,width));\n  }\n  function protect(p,r){\n    heads.push({x:p.x,y:p.y,r});\n    mark(p.x,p.y,r,2);\n  }\n  function headroom(p){\n    let room=min(border(p)-3,titleGap(p)-2);\n    for(const b of heads)room=min(room,dist(p,b)-b.r-3);\n    return room;\n  }\n  function edges(axis,id){\n    for(const s of signature(axis,id)){\n      for(const end of [0,1]){\n        const e=end*N,dir=end?-1:1;\n        const p=axis==='x'?{x:e,y:s.t}:{x:s.t,y:e};\n        const place=clamp(s.place,91,N-91);\n        const q=axis==='x'?{x:e,y:place}:{x:place,y:e};\n        const a=s.a+end*PI;\n        // This short, two-sided internode is identical in both neighbours.\n        // Start independent growth inside the tile, beyond the coverage fringe.\n        const foot=advance(p,a,11);\n        const collar=[advance(p,s.a,-12),advance(p,s.a,0),advance(p,s.a,12)];\n        shared.push([s.depth*3,branch(collar,s.width,s.width,2)]);\n        roots[s.depth].push({p:foot,a,width:s.width,short:s.short===dir});\n        const leaf=s.style.startsWith('l');\n        const center=leaf?advance(q,s.angle,-s.shift*s.length):q;\n        const elem=stamp(s.style,center,s.angle,s.length);\n        shared.push([s.depth*3+1,elem]);\n        protect(q,leaf?s.length*.39:s.length);\n        // Shared leaf foot or flower is carried by a spur across the join.\n        const stem=leaf?center:advance(q,s.angle,-s.length*.32);\n        const mid={x:(stem.x+p.x)/2+cos(s.a+s.face)*9,y:(stem.y+p.y)/2+sin(s.a+s.face)*9};\n        shared.push([s.depth*3,'<path d=\"M'+point(p)+'Q'+point(mid)+' '+point(stem)+'\" stroke=\"#b9935d\" stroke-width=\"1.24\"/>']);\n      }\n    }\n  }\n  edges('x',y);edges('y',x);\n  const visited=[];\n  function sample(p,type){return clearance(p.x,p.y,type)}\n  function support(p){\n    let v=potential(p.x,p.y);\n    if(home)v-=clamp((45-titleGap(p))/44,0,2.5);\n    return v-.9*clamp((43-border(p))/43,0,2);\n  }\n  // Fixed-length links integrate the local support gradient. Bending compliance\n  // rises distally. End selection includes the requested flower's full footprint.\n  function shoot(start,a,span,radius,root){\n    const points=[{x:start.x,y:start.y,a}];\n    let p=start,turn=0,best=-1e6,last=0;\n    const count=Math.floor(span/7);\n    for(let j=0;j<count;j++){\n      let t=j/count;\n      if(j>=2){\n        const ahead=advance(p,a,25);\n        const gradient=support(advance(ahead,a+PI/2,34))-support(advance(ahead,a-PI/2,34));\n        const stiffness=.24+2.6*(1-t)**2;\n        turn=.86*turn+.14*clamp(.135*gradient/(.66+stiffness),-.089,.089);\n        a+=turn;\n      }\n      const next=advance(p,a,7);\n      if(border(next)<7||titleGap(next)<0)break;\n      if(j>6&&sample(next,2)<-4)break;\n      if(j>9&&sample(next,1)<1&&sample(p,1)<4)break;\n      p=next;points.push(p);\n      if(j<3||border(p)<radius+3||sample(p,2)<radius-3)continue;\n      const room=headroom(p);\n      if(room<radius)continue;\n      const score=(j+1)*7+min(48,room)*.74+min(sample(p,0),40)*.31;\n      if(score>best){last=j+1;best=score}\n    }\n    if(last<(root?4:8))return null;\n    points.length=last+1;\n    // Four local relaxation sweeps. The fixed first tangent is inherited,\n    // bending resistance falls with distance, and both ends stay attached.\n    for(let sweep=0;sweep<4;sweep++){\n      for(let j=2;j<last-1;j++){\n        const q=points[j],prev=points[j-1],next=points[j+1];\n        const a=atan2(next.y-prev.y,next.x-prev.x);\n        const left=advance(q,a+PI/2,13),right=advance(q,a-PI/2,13);\n        const force=clamp(support(left)-support(right),-1,1)*(.06+.26*j/last);\n        const x=q.x+.37*(prev.x+next.x-2*q.x)-sin(a)*force;\n        const y=q.y+.37*(prev.y+next.y-2*q.y)+cos(a)*force;\n        if(border({x,y})>4)points[j]={x,y,a};\n      }\n    }\n    return points;\n  }\n  function settle(points,w,l,rad,open){\n    const axis={points,w,nodes:[],depth:l};\n    const tip=points.at(-1);\n    for(const p of points)mark(p.x,p.y,w+3,1);\n    protect(tip,rad);\n    const flower=palette[Math.floor(rand()*palette.length)];\n    let name=open?(rand()<.41?'cup-'+flower:flower):buds[Math.floor(rand()*buds.length)];\n    if(name==='cup-rose')name='cup-red';\n    if(name==='rose'&&rand()<.5)name='red';\n    const orientation=name.startsWith('cup')||!open?tip.a:PI*2*rand();\n    const variant=name+Math.floor(rand()*2);\n    emit(l,'tips',variant,tip,orientation,rad*.91);\n    layers[l].wood.push(branch(points,w,max(.54,w*.39),visited.length));\n    let side=rand()<.5?-1:1;\n    for(let j=4+Math.floor(rand()*4);j<points.length-4;j+=4+Math.floor(rand()*4)){\n      const p=points[j];\n      if(border(p)<17||titleGap(p)<14)continue;\n      axis.nodes.push({p,side,j,paired:false,child:false});\n      side=-side;\n    }\n    visited.push(axis);\n    return axis;\n  }\n  function grow(start,a,w,span,l,root=false){\n    const open=rand()<(root ? .58 : .39);\n    const radius=open?22+rand()*19:8+rand()*8;\n    let chain=shoot(start,a,span,radius,root);\n    if(chain)return settle(chain,w,l,radius,open);\n    if(!root)return null;\n    chain=shoot(start,a,span,8,true);\n    if(chain)return settle(chain,w,l,8,false);\n    // A crowded entry disappears under its attached terminal, never a loose stub.\n    const pts=[start,advance(start,a,7),advance(start,a,15),advance(start,a,22)];\n    return settle(pts,w,l,7,false);\n  }\n  function foliage(axis,root){\n    for(const node of axis.nodes){\n      const {p,side}=node;\n      let size=(43+rand()*51)*(root?1:.91);\n      if(axis.points.length<17)size*=.72;\n      for(const hand of [side,-side]){\n        if(hand!==side&&(!root||rand()>.19))break;\n        const a=p.a+hand*(.72+rand()*.76);\n        let allowed=0;\n        for(let d=7;d<=size;d+=5){\n          const q=advance(p,a,d);\n          if(border(q)<.44*d+5||titleGap(q)<.3*d+4)break;\n          if(d>17&&sample(q,2)<.14*d)break;\n          if(d>33&&sample(q,0)<-3)break;\n          allowed=d;\n        }\n        if(allowed<13&&hand!==side)continue;\n        const length=max(9,allowed);\n        if(hand!==side)node.paired=true;\n        const width=.89+rand()*.32;\n        emit(axis.depth,'leaves','l'+Math.floor(rand()*16),p,a,length,width);\n        const q=advance(p,a,.52*length);\n        mark(q.x,q.y,length*.20,0);\n      }\n    }\n  }\n  function extend(parents,l,quota){\n    const proposals=[];\n    for(const axis of parents){\n      for(const node of axis.nodes){\n        if(node.child||node.paired||border(node.p)<38)continue;\n        const a=node.p.a-node.side*(.64+rand()*.54);\n        let value=0;\n        for(const d of [44,91,153,215]){\n          const q=advance(node.p,a,d);\n          if(border(q)>25&&titleGap(q)>16)value+=support(q)+min(50,sample(q,0))*.042;\n        }\n        proposals.push({axis,node,a,value:value*(.38+.62*rand())});\n      }\n    }\n    proposals.sort(function strongest(a,b){return b.value-a.value});\n    const kids=[];\n    for(const {axis,node,a,value} of proposals){\n      if(kids.length===quota||value<1)break;\n      let prev=null,next=null;\n      for(const n of axis.nodes){\n        if(!n.child)continue;\n        if(n.j<node.j)prev=n;else{next=n;break}\n      }\n      if(prev&&(node.j-prev.j<9||prev.side===node.side))continue;\n      if(next&&(next.j-node.j<9||next.side===node.side))continue;\n      const len=(90+min(value*14,200))*(.78+rand()*.3);\n      const shoot=grow(node.p,a,max(.8,axis.w*.72),len,l);\n      if(shoot){node.child=true;kids.push(shoot)}\n    }\n    return kids;\n  }\n  for(let depth=0;depth<4;depth++){\n    const l=depth*3;\n    plane(1);\n    const axes=[];\n    for(const entry of roots[depth]){\n      const span=entry.short?63+rand()*87:395+rand()*252;\n      axes.push(grow(entry.p,entry.a,entry.width,span,l,true));\n    }\n    for(const axis of axes)foliage(axis,true);\n    const first=extend(axes,l,5);\n    for(const axis of first)foliage(axis,false);\n    let parents=axes.concat(first);\n    for(let j=1;j<3;j++){\n      plane(0);\n      const next=extend(parents,l+j,8-depth);\n      for(const child of next)foliage(child,false);\n      const nested=extend(next,l+j,4-depth);\n      for(const child of nested)foliage(child,false);\n      parents=next.concat(nested);\n    }\n  }\n  for(const [l,elem] of shared)layers[l].wood.push(elem);\n  return {layers,seed,home,count:visited.length};\n}\n\n'use strict';\nfunction inlay(){\n  const rng=random(72716);\n  const out=[];\n  const letters='<path id=\"name\" transform=\"translate(74 571) scale('+920/lettering.width+')\" d=\"'+lettering.d+'\"/>';\n  out.push('<defs>'+letters+'<clipPath id=\"letterpress\"><use xlink:href=\"#name\"/></clipPath><linearGradient id=\"gilt\" x2=\"0\" y2=\"1\"><stop stop-color=\"#f4c078\"/><stop offset=\".45\" stop-color=\"#fff0bc\"/><stop offset=\"1\" stop-color=\"#d6954e\"/></linearGradient></defs>');\n  out.push('<use xlink:href=\"#name\" y=\"4\" fill=\"#081e22\" stroke=\"#061b20\" stroke-width=\"24\"/><use xlink:href=\"#name\" fill=\"url(#gilt)\" stroke=\"#ffe5aa\" stroke-width=\"12\"/>');\n  const vines=[];\n  for(let j=0;j<27;j++){\n    const angle=-1.12+rng()*.54;\n    let p={x:15+j*37,y:620,a:angle};\n    const pts=[p];\n    for(let n=1;n<=21;n++){\n      const a=angle+sin(n*.36+j)*.58;\n      p=advance(p,a,10.5);pts.push(p);\n      const h=a+(n%2?1:-1)*1.15;\n      vines.push(stamp('l'+Math.floor(rng()*16),p,h,13+rng()*12));\n      if(rng()<.39)vines.push(stamp(['red1','white1','sky0','orange0','rose0'][Math.floor(rng()*5)],advance(p,h,14),h,5+rng()*5));\n    }\n    vines.push(branch(pts,1,.32,j));\n  }\n  out.push('<g clip-path=\"url(#letterpress)\" opacity=\".70\">'+vines.join('')+'</g><use xlink:href=\"#name\" fill=\"none\" stroke=\"#ffe5aa\" stroke-width=\"7\"/>');\n  for(const dir of [1,-1]){\n    let p={x:534,y:421,a:dir===1?0:PI},z=[p];\n    for(let j=0;j<18;j++){\n      const a=(dir===1?0:PI)+dir*.38*cos(.44*j+.65);\n      p=advance(p,a,9);z.push(p);\n      if(j%2){\n        const h=a+dir*(j%4===1?.86:-.94);\n        out.push(stamp('l'+Math.floor(rng()*16),p,h,37-j));\n      }\n    }\n    out.push(branch(z,1.25,.33,1),stamp('yellow1',p,0,6));\n  }\n  out.push(stamp('red0',{x:534,y:418},-1,25),stamp('sky1',{x:503,y:426},.5,11),stamp('white0',{x:567,y:425},.5,13));\n  return '<g id=\"frontispiece\">'+out.join('')+'</g>';\n}\nfunction body(scene){\n  const parts=['<use xlink:href=\"#paper\" transform=\"scale(1068)\"/>'];\n  for(let i=3;i>=0;i--){\n    parts.push('<g id=\"plant-'+i+'\" opacity=\"'+[1,.61,.39,.23][i]+'\">');\n    for(let j=0;j<3;j++){\n      const l=scene.layers[i*3+j];\n      parts.push('<g id=\"plane-'+i+'-'+j+'\" opacity=\"'+[.85,.96,1][j]+'\">',...l.wood,...l.leaves,...l.tips,'</g>');\n    }\n    parts.push('</g>');\n  }\n  if(scene.home)parts.push(inlay());\n  return parts.join('');\n}\nfunction svg(markup,side,title,materials){\n  let defs='';\n  for(const [id,v] of Object.entries(materials)){\n    if(!markup.includes('#'+id+'\"'))continue;\n    defs+='<image id=\"'+id+'\" x=\"'+v[0]+'\" y=\"'+v[1]+'\" width=\"'+v[2]+'\" height=\"'+v[3]+'\" preserveAspectRatio=\"none\" xlink:href=\"data:image/png;base64,'+v[4]+'\"/>';\n  }\n  return '<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" width=\"'+side+'\" height=\"'+side+'\" viewBox=\"0 0 1068 1068\" fill=\"none\" stroke-linejoin=\"round\" stroke-linecap=\"round\"><title>'+title+'</title><defs>'+defs+'</defs><rect width=\"1068\" height=\"1068\" fill=\"#102e32\"/>'+markup+'</svg>';\n}\n\nconst lettering={\"d\": \"M217 -81Q217 -52 222.5 -37.0Q228 -22 244.0 -17.0Q260 -12 293 -12Q296 -12 296.0 -6.0Q296 0 293 0Q268 0 237.0 -1.0Q206 -2 168 -2Q133 -2 101.0 -1.0Q69 0 44 0Q41 0 41.0 -6.0Q41 -12 44 -12Q76 -12 93.0 -17.0Q110 -22 115.5 -37.0Q121 -52 121 -81V-544Q121 -573 115.5 -587.5Q110 -602 93.0 -607.5Q76 -613 44 -613Q41 -613 41.0 -619.0Q41 -625 44 -625Q69 -625 101.0 -623.5Q133 -622 168 -622Q206 -622 237.5 -623.5Q269 -625 293 -625Q296 -625 296.0 -619.0Q296 -613 293 -613Q261 -613 244.5 -607.0Q228 -601 222.5 -586.0Q217 -571 217 -542Z M655 0Q652 0 652.0 -6.0Q652 -12 655 -12Q689 -12 700.0 -26.0Q711 -40 711 -81V-231Q711 -287 690.5 -313.5Q670 -340 626 -340Q594 -340 560.5 -322.5Q527 -305 505 -274L500 -286Q539 -339 582.5 -368.5Q626 -398 676 -398Q732 -398 762.0 -364.5Q792 -331 792 -274V-81Q792 -40 803.5 -26.0Q815 -12 849 -12Q852 -12 852.0 -6.0Q852 0 849 0Q830 0 805.0 -1.0Q780 -2 752 -2Q725 -2 699.5 -1.0Q674 0 655 0ZM386 0Q383 0 383.0 -6.0Q383 -12 386 -12Q420 -12 431.0 -26.0Q442 -40 442 -81V-272Q442 -304 435.0 -319.0Q428 -334 410 -334Q401 -334 388.0 -330.0Q375 -326 360 -319Q356 -318 353.5 -323.5Q351 -329 354 -330L485 -394Q490 -396 492 -396Q502 -396 512.5 -373.0Q523 -350 523 -306V-81Q523 -40 534.5 -26.0Q546 -12 580 -12Q583 -12 583.0 -6.0Q583 0 580 0Q561 0 536.0 -1.0Q511 -2 483 -2Q456 -2 430.5 -1.0Q405 0 386 0Z M903 0Q899 0 899.0 -6.0Q899 -12 903 -12Q942 -12 954.0 -25.0Q966 -38 966 -81V-306Q966 -329 960.5 -339.5Q955 -350 940.5 -353.5Q926 -357 899 -357Q896 -357 896.0 -365.5Q896 -374 899 -374Q936 -374 949.5 -383.5Q963 -393 964 -418Q969 -584 1026.0 -655.0Q1083 -726 1193 -726Q1248 -726 1279.0 -711.0Q1310 -696 1310 -669Q1310 -648 1296.0 -637.0Q1282 -626 1265 -626Q1243 -626 1233.0 -637.0Q1223 -648 1215 -663Q1206 -681 1193.5 -693.0Q1181 -705 1155 -705Q1108 -705 1077.5 -643.0Q1047 -581 1047 -439V-81Q1047 -52 1053.0 -37.0Q1059 -22 1079.0 -17.0Q1099 -12 1139 -12Q1143 -12 1143.0 -6.0Q1143 0 1139 0Q1105 0 1072.5 -1.0Q1040 -2 1005 -2Q977 -2 950.5 -1.0Q924 0 903 0ZM1160 -336Q1121 -345 1085.5 -348.5Q1050 -352 1010 -352V-376Q1049 -376 1085.5 -379.0Q1122 -382 1163 -386Q1166 -386 1168.0 -379.0Q1170 -372 1170 -362Q1170 -353 1167.0 -344.0Q1164 -335 1160 -336Z M1222 0Q1219 0 1219.0 -6.0Q1219 -12 1222 -12Q1255 -12 1267.0 -26.0Q1279 -40 1279 -81V-592Q1279 -627 1273.0 -642.5Q1267 -658 1250 -658Q1236 -658 1209 -646Q1206 -645 1203.0 -651.0Q1200 -657 1202 -658L1343 -724Q1345 -725 1347 -725Q1351 -725 1356.0 -721.0Q1361 -717 1361 -714V-81Q1361 -40 1372.5 -26.0Q1384 -12 1418 -12Q1421 -12 1421.0 -6.0Q1421 0 1418 0Q1399 0 1373.5 -1.0Q1348 -2 1320 -2Q1292 -2 1266.5 -1.0Q1241 0 1222 0Z M1691 13Q1629 13 1584.0 -16.0Q1539 -45 1514.0 -93.5Q1489 -142 1489 -198Q1489 -250 1509.0 -288.0Q1529 -326 1561.5 -350.5Q1594 -375 1632.5 -387.0Q1671 -399 1708 -399Q1771 -399 1816.0 -369.0Q1861 -339 1884.5 -292.0Q1908 -245 1908 -192Q1908 -130 1878.0 -84.0Q1848 -38 1799.0 -12.5Q1750 13 1691 13ZM1721 -7Q1765 -7 1789.0 -45.5Q1813 -84 1813 -160Q1813 -229 1793.5 -278.0Q1774 -327 1743.0 -353.0Q1712 -379 1675 -379Q1631 -379 1607.0 -342.5Q1583 -306 1583 -233Q1583 -167 1601.0 -116.0Q1619 -65 1650.5 -36.0Q1682 -7 1721 -7Z M2103 -271 2096 -283Q2134 -328 2160.5 -352.5Q2187 -377 2205.0 -386.5Q2223 -396 2239 -396Q2260 -396 2281.5 -381.5Q2303 -367 2303 -345Q2303 -327 2292.0 -315.0Q2281 -303 2261 -303Q2243 -303 2233.0 -313.0Q2223 -323 2214.0 -332.0Q2205 -341 2189 -341Q2181 -341 2172.0 -336.5Q2163 -332 2147.0 -317.0Q2131 -302 2103 -271ZM1989 0Q1986 0 1986.0 -6.0Q1986 -12 1989 -12Q2023 -12 2034.0 -26.0Q2045 -40 2045 -81V-272Q2045 -304 2038.0 -319.0Q2031 -334 2013 -334Q2004 -334 1991.0 -330.0Q1978 -326 1963 -319Q1959 -318 1956.5 -323.5Q1954 -329 1957 -330L2088 -394Q2093 -396 2095 -396Q2105 -396 2115.5 -373.0Q2126 -350 2126 -306V-81Q2126 -54 2134.0 -38.5Q2142 -23 2162.0 -17.5Q2182 -12 2218 -12Q2222 -12 2222.0 -6.0Q2222 0 2218 0Q2192 0 2158.5 -1.0Q2125 -2 2086 -2Q2059 -2 2033.5 -1.0Q2008 0 1989 0Z M2557 12Q2494 12 2450.0 -15.0Q2406 -42 2383.5 -86.5Q2361 -131 2361 -181Q2361 -241 2390.0 -289.0Q2419 -337 2469.0 -366.0Q2519 -395 2582 -395Q2641 -395 2674.0 -367.0Q2707 -339 2707 -280Q2707 -267 2705.0 -259.0Q2703 -251 2696 -251H2614Q2617 -309 2600.5 -342.0Q2584 -375 2546 -375Q2501 -375 2475.5 -333.5Q2450 -292 2450 -223Q2450 -165 2468.0 -122.5Q2486 -80 2521.0 -56.0Q2556 -32 2607 -32Q2638 -32 2659.0 -40.5Q2680 -49 2704 -62Q2706 -64 2709.5 -60.0Q2713 -56 2711 -53Q2675 -18 2637.5 -3.0Q2600 12 2557 12ZM2421 -250 2420 -267 2642 -271V-251Z M2860 -334Q2860 -311 2872.0 -294.0Q2884 -277 2903.0 -263.5Q2922 -250 2944 -238Q2969 -224 2992.5 -209.0Q3016 -194 3032.0 -172.5Q3048 -151 3048 -117Q3048 -85 3031.5 -55.5Q3015 -26 2982.5 -7.5Q2950 11 2901 11Q2876 11 2852.0 5.0Q2828 -1 2800 -17Q2798 -19 2796.0 -22.0Q2794 -25 2794 -29L2792 -121Q2792 -124 2797.5 -124.5Q2803 -125 2804 -122Q2815 -90 2834.5 -64.0Q2854 -38 2878.5 -23.5Q2903 -9 2929 -9Q2954 -9 2968.5 -22.5Q2983 -36 2982 -64Q2982 -92 2969.0 -110.5Q2956 -129 2936.5 -142.0Q2917 -155 2896 -166Q2872 -179 2849.5 -192.5Q2827 -206 2812.0 -227.5Q2797 -249 2797 -284Q2797 -325 2817.5 -349.5Q2838 -374 2871.0 -385.5Q2904 -397 2939 -397Q2960 -397 2978.5 -394.0Q2997 -391 3019 -382Q3028 -379 3028 -371Q3028 -352 3027.0 -332.0Q3026 -312 3026 -287Q3026 -285 3020.0 -285.0Q3014 -285 3014 -287Q3014 -307 2998.0 -328.0Q2982 -349 2957.5 -363.5Q2933 -378 2906 -378Q2888 -378 2874.0 -369.0Q2860 -360 2860 -334Z M3324 12Q3255 12 3211.0 -17.5Q3167 -47 3145.5 -93.0Q3124 -139 3124 -186Q3124 -236 3144.5 -275.0Q3165 -314 3199.0 -340.5Q3233 -367 3273.5 -381.0Q3314 -395 3354 -395Q3383 -395 3411.0 -387.0Q3439 -379 3457.5 -363.0Q3476 -347 3476 -325Q3476 -309 3464.0 -296.5Q3452 -284 3428 -284Q3406 -284 3393.5 -295.5Q3381 -307 3373 -328Q3365 -350 3354.0 -362.0Q3343 -374 3317 -374Q3269 -374 3242.0 -330.5Q3215 -287 3215 -218Q3215 -167 3230.5 -125.0Q3246 -83 3281.0 -57.5Q3316 -32 3374 -32Q3403 -32 3425.5 -39.0Q3448 -46 3472 -61Q3474 -63 3477.5 -59.0Q3481 -55 3479 -53Q3444 -21 3407.5 -4.5Q3371 12 3324 12Z M3746 12Q3683 12 3639.0 -15.0Q3595 -42 3572.5 -86.5Q3550 -131 3550 -181Q3550 -241 3579.0 -289.0Q3608 -337 3658.0 -366.0Q3708 -395 3771 -395Q3830 -395 3863.0 -367.0Q3896 -339 3896 -280Q3896 -267 3894.0 -259.0Q3892 -251 3885 -251H3803Q3806 -309 3789.5 -342.0Q3773 -375 3735 -375Q3690 -375 3664.5 -333.5Q3639 -292 3639 -223Q3639 -165 3657.0 -122.5Q3675 -80 3710.0 -56.0Q3745 -32 3796 -32Q3827 -32 3848.0 -40.5Q3869 -49 3893 -62Q3895 -64 3898.5 -60.0Q3902 -56 3900 -53Q3864 -18 3826.5 -3.0Q3789 12 3746 12ZM3610 -250 3609 -267 3831 -271V-251Z M4247 0Q4244 0 4244.0 -6.0Q4244 -12 4247 -12Q4281 -12 4292.0 -26.0Q4303 -40 4303 -81V-231Q4303 -287 4282.5 -313.5Q4262 -340 4218 -340Q4186 -340 4152.5 -322.5Q4119 -305 4097 -274L4092 -286Q4131 -339 4174.5 -368.5Q4218 -398 4268 -398Q4324 -398 4354.0 -364.5Q4384 -331 4384 -274V-81Q4384 -40 4395.5 -26.0Q4407 -12 4441 -12Q4444 -12 4444.0 -6.0Q4444 0 4441 0Q4422 0 4397.0 -1.0Q4372 -2 4344 -2Q4317 -2 4291.5 -1.0Q4266 0 4247 0ZM3978 0Q3975 0 3975.0 -6.0Q3975 -12 3978 -12Q4012 -12 4023.0 -26.0Q4034 -40 4034 -81V-272Q4034 -304 4027.0 -319.0Q4020 -334 4002 -334Q3993 -334 3980.0 -330.0Q3967 -326 3952 -319Q3948 -318 3945.5 -323.5Q3943 -329 3946 -330L4077 -394Q4082 -396 4084 -396Q4094 -396 4104.5 -373.0Q4115 -350 4115 -306V-81Q4115 -40 4126.5 -26.0Q4138 -12 4172 -12Q4175 -12 4175.0 -6.0Q4175 0 4172 0Q4153 0 4128.0 -1.0Q4103 -2 4075 -2Q4048 -2 4022.5 -1.0Q3997 0 3978 0Z M4699 12Q4630 12 4586.0 -17.5Q4542 -47 4520.5 -93.0Q4499 -139 4499 -186Q4499 -236 4519.5 -275.0Q4540 -314 4574.0 -340.5Q4608 -367 4648.5 -381.0Q4689 -395 4729 -395Q4758 -395 4786.0 -387.0Q4814 -379 4832.5 -363.0Q4851 -347 4851 -325Q4851 -309 4839.0 -296.5Q4827 -284 4803 -284Q4781 -284 4768.5 -295.5Q4756 -307 4748 -328Q4740 -350 4729.0 -362.0Q4718 -374 4692 -374Q4644 -374 4617.0 -330.5Q4590 -287 4590 -218Q4590 -167 4605.5 -125.0Q4621 -83 4656.0 -57.5Q4691 -32 4749 -32Q4778 -32 4800.5 -39.0Q4823 -46 4847 -61Q4849 -63 4852.5 -59.0Q4856 -55 4854 -53Q4819 -21 4782.5 -4.5Q4746 12 4699 12Z M5121 12Q5058 12 5014.0 -15.0Q4970 -42 4947.5 -86.5Q4925 -131 4925 -181Q4925 -241 4954.0 -289.0Q4983 -337 5033.0 -366.0Q5083 -395 5146 -395Q5205 -395 5238.0 -367.0Q5271 -339 5271 -280Q5271 -267 5269.0 -259.0Q5267 -251 5260 -251H5178Q5181 -309 5164.5 -342.0Q5148 -375 5110 -375Q5065 -375 5039.5 -333.5Q5014 -292 5014 -223Q5014 -165 5032.0 -122.5Q5050 -80 5085.0 -56.0Q5120 -32 5171 -32Q5202 -32 5223.0 -40.5Q5244 -49 5268 -62Q5270 -64 5273.5 -60.0Q5277 -56 5275 -53Q5239 -18 5201.5 -3.0Q5164 12 5121 12ZM4985 -250 4984 -267 5206 -271V-251Z\", \"width\": 5312};\n\n'use strict';\nlet kernel;\nself.onmessage=function makeTile(event){\n  const [x,y]=event.data;\n  if(!kernel)kernel=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),function byte(s){return s.charCodeAt(0)}))).exports;\n  const garden=scene(x,y,kernel);\n  self.postMessage({key:x+','+y,markup:body(garden),count:garden.count});\n};\n";
