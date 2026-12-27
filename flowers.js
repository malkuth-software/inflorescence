'use strict';
// Look in every direction, including through a corner. A single nearest
// image misses runs where the two ends are copies of the same blossom.
function flowerRuns(sites,width){
  const reach=N*.73,limit=reach*reach;
  const edges=[],triples=[];
  for(const a of sites){
    const rays=[];
    for(const b of sites){
      if(a===b)continue;
      const x=wrap(b.x-a.x,width),y=wrap(b.y-a.y,width);
      for(let u=x;u>=-reach;u-=width){
        for(let v=y;v>=-reach;v-=width){
          const d2=u*u+v*v;
          if(d2>limit||d2===0)continue;
          const d=Math.sqrt(d2);
          rays.push({b,u,v,d});
          if(a.index<b.index&&d<.27*N)edges.push({a,b,cost:5*(1-d/(.27*N))**2});
        }
      }
    }
    for(let i=0;i<rays.length;i++)for(let j=0;j<i;j++){
      const p=rays[i],q=rays[j];
      if(p.u*q.u+p.v*q.v>=0)continue;
      const sine=(p.u*q.v-p.v*q.u)/(p.d*q.d);
      const angle=sine*sine;
      if(angle>.25)continue;
      const proximity=N/(p.d+q.d);
      const cost=Math.exp(-angle/.047)*proximity**2;
      triples.push({a,b:p.b,c:q.b,cost});
    }
  }
  return {edges,triples};
}

// Only exchange front-facing materials at comparable sizes. No branch,
// lamina, attachment, rotation, depth, or flower radius changes here.
function breakRuns(model,n,snapshot){
  const sites=[];
  for(const head of model.heads){
    const shape=snapshot.overrides.get(head)||head;
    if(head.l>=3||shape.length<15||shape.id.startsWith('cup-'))continue;
    const p=transform(head.axis,head.p);
    sites.push({index:sites.length,head,shape,x:p.x,y:p.y,id:shape.id,color:material(shape.id)});
  }
  const {edges,triples}=flowerRuns(sites,N*n);
  const counts=new Map();
  for(const s of sites)counts.set(s.color,1+(counts.get(s.color)||0));
  for(const s of sites){
    const [area,y]=moments[s.id];
    s.weight=area*y*3/counts.get(s.color);
    s.terms=[];
  }
  // A swap only changes incident terms. A term shared by the two sites
  // is zero before and after because the exchanged colors differ.
  for(const t of triples){
    t.a.terms.push(t);
    t.b.terms.push(t);
    if(t.b!==t.c)t.c.terms.push(t);
  }
  for(const e of edges){
    e.c=e.b;
    e.a.terms.push(e);
    e.b.terms.push(e);
  }
  function localScore(site){
    let value=0;
    for(const t of site.terms){
      if(t.a.color===t.b.color&&t.a.color===t.c.color)value+=t.cost*t.a.weight;
    }
    return value;
  }
  function score(){
    let total=0;
    for(const t of triples)if(t.a.color===t.b.color&&t.a.color===t.c.color)total+=t.cost*t.a.weight;
    for(const e of edges)if(e.a.color===e.b.color)total+=e.cost*e.a.weight;
    return total;
  }
  function exchange(a,b){
    const color=a.color,id=a.id,weight=a.weight;
    a.color=b.color;a.id=b.id;a.weight=b.weight;
    b.color=color;b.id=id;b.weight=weight;
  }
  const before=score();
  const candidates=[];
  for(let i=0;i<sites.length;i++)for(let j=0;j<i;j++){
    const a=sites[i],b=sites[j];
    const size=Math.log(a.shape.length/b.shape.length);
    if(abs(size)<=.25)candidates.push({a,b,penalty:3*size*size});
  }
  for(let step=0;step<2*n*n;step++){
    let best=.12,left,right;
    for(const site of sites)site.current=localScore(site);
    for(const {a,b,penalty} of candidates){
      if(a.color===b.color)continue;
      exchange(a,b);
      const gain=a.current+b.current-localScore(a)-localScore(b)-penalty;
      exchange(a,b);
      if(gain>best){best=gain;left=a;right=b}
    }
    if(!left)break;
    exchange(left,right);
  }
  const overrides=new Map(snapshot.overrides);
  for(const s of sites){
    if(s.id===s.shape.id)continue;
    const {a,length,width}=s.shape;
    overrides.set(s.head,{id:s.id,a,length,width});
  }
  return {...snapshot,overrides,before,energy:score()};
}
