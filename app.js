'use strict';
const byId=id=>document.getElementById(id);
const view=byId('garden'),ctx=view.getContext('2d',{alpha:false});
const ants=byId('ants'),welcome=byId('welcome'),size=byId('size');
const menu=byId('menu'),settings=byId('settings'),guide=byId('guide');
const preview=byId('sample'),cache=new Map(),pending=new Set();
// Original, unsuffixed links keep the previous seed interpretation.
function isOriginal(){return /^#-?\d+,-?\d+(?:~[123])?$/.test(location.hash)}
const original=isOriginal();
const code=original?oldWorkerCode:workerCode;
const workerURL=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
const generator=new Worker(workerURL);
if(!original)generator.postMessage({atlas:ink});
// Keep the full print atlas off the first-paint path. Standalone builds
// already embed it. Retry a failed network load on the next explicit use.
let detailRequest;
function loadDetail(){
  if(typeof detailInk!=='undefined')return Promise.resolve(detailInk);
  if(!detailRequest){
    detailRequest=new Promise(function request(resolve,reject){
      const script=document.createElement('script');
      script.src='detail.js';
      script.onload=function loaded(){resolve(detailInk)};
      script.onerror=function failed(){
        script.remove();detailRequest=null;
        reject(new Error('Could not load the print textures. Please retry.'));
      };
      document.head.appendChild(script);
    });
  }
  return detailRequest;
}
const selection={x:0n,y:0n,dx:0,dy:0};
// A stationary, grid-free viewport retains the pixels from the last frame.
// A changed camera, grid overlay or high-resolution pass invalidates it.
let lastPaint=-1,paintedGrid=false,paintedDetail=false;
const arrivals=new Set();
let todo=[],selected='',cursor=null,drag=null,longPress=0,frameRequest=0;
let format=1,exporting=false,revision=0,sharp=null,settleTimer=0,refining=false;
let scale=1,extent=900,px=1,ready=false,moved=false,timer;
ants.innerHTML='<svg aria-hidden="true"><rect width="100%" height="100%"/></svg>';
function message(text){
  clearTimeout(timer);byId('message').textContent=text;byId('message').hidden=false;
  timer=setTimeout(function hide(){byId('message').hidden=true},2600);
}
// Rebind only the outer neighbours to the other side of the requested
// repeat. The selected plants and their internal joins do not move.
let proof=new Map(),proofNumber=0;
const gold=byId('gold'),flower=byId('home');
let marked='',repeat=null,lastRepeat=null;
let repeatURL;
const weaving=byId('weaving');
function signal(){
  const action=repeat?'Return to the garden':marked?'Preview this tile as a seamless repeat':'Return to the opening tile';
  flower.classList.toggle('lit',!!marked);
  flower.setAttribute('aria-pressed',String(!!repeat));
  flower.title=action;
  flower.setAttribute('aria-label',action);
  byId('garden').setAttribute('aria-busy',String(!!repeat&&!repeat.bitmap));
  outline();
}
function markAt(x,y){
  closeWelcome();
  if(repeat){leaveRepeat(true);return}
  const key=originKey(locate(x,y),format);
  marked=marked===key?'':key;
  signal();
}
function leaveRepeat(unmark){
  const old=repeat;
  repeat=null;
  if(unmark)marked='';
  if(old){
    if(old.worker)old.worker.terminate();
    if(old.bitmap&&!original)lastRepeat=old;
    weaving.hidden=true;
    clearPanels();
    extent=old.extent;
    adjust(old.zoom*100);
  }
  signal();
}
function startRepeat(){
  clearPanels();closeWelcome();
  if(lastRepeat&&lastRepeat.key===marked&&lastRepeat.n===format){
    repeat=lastRepeat;lastRepeat=null;
    repeat.zoom=scale;repeat.extent=extent;repeat.x=repeat.y=0;
    adjust(100);signal();return;
  }
  lastRepeat=null;
  const cells=members(marked,format);
  repeat={zoom:scale,extent,keys:cells,bitmap:null,x:0,y:0,key:marked,n:format};
  signal();
  if(original){assembleRepeat();repaint();return}
  // A cancelled proof must neither occupy the garden worker nor replace
  // a newer selection. Terminating this worker releases the plant model.
  const job=repeat;
  weaving.hidden=false;
  loadDetail().catch(function failed(){repeatFailed(job)});
  try{
    if(!repeatURL)repeatURL=URL.createObjectURL(new Blob([workerCode,'\n',repeatCode],{type:'text/javascript'}));
    job.worker=new Worker(repeatURL);
    job.worker.onerror=function failed(){repeatFailed(job)};
    job.worker.onmessage=function receive(event){receiveRepeat(job,event.data)};
    job.worker.postMessage({key:marked,n:format});
  }catch(error){repeatFailed(job)}
}
function repeatFailed(job){
  if(repeat!==job)return;
  leaveRepeat(false);
  message('Could not prepare the repeat. Click the flower to retry.');
}
async function receiveRepeat(job,data){
  if(repeat!==job)return;
  if(data.type==='ready'){
    job.worker.terminate();
    job.worker=null;
    assembleRepeat(data.records);
    return;
  }
  if(data.type!=='sample'){repeatFailed(job);return}
  try{
    // Sample exactly one periodic print at a fixed scale. The solver
    // sees the rendered canopy independently of pan, zoom and screen size.
    const n=job.n,side=Math.max(1500,960*n);
    const materials=await loadDetail();
    if(repeat!==job)return;
    const image=await decode(layout(data.records,n),side,job.key,materials,'0 0 '+N*n+' '+N*n);
    if(repeat!==job)return;
    const source=document.createElement('canvas');
    source.width=source.height=side;
    source.getContext('2d').drawImage(image,0,0);
    const sample=document.createElement('canvas');
    sample.width=sample.height=152*n;
    const context=sample.getContext('2d',{alpha:false});
    const pattern=context.createPattern(source,'repeat'),d=sample.width/side;
    pattern.setTransform(new DOMMatrix([d,0,0,d,0,0]));
    context.imageSmoothingQuality='high';
    context.fillStyle=pattern;
    context.fillRect(0,0,sample.width,sample.height);
    const proof=context.getImageData(0,0,sample.width,sample.height).data;
    source.width=0;
    job.worker.postMessage({proof},[proof.buffer]);
  }catch(error){repeatFailed(job)}
}
async function assembleRepeat(records){
  const current=repeat;
  if(!current||current.rendering||current.bitmap)return;
  if(original)records=current.keys.map(function lookup(k){return cache.get(k)});
  if(!records.every(Boolean))return;
  current.rendering=true;
  try{
    const side=Math.min(printPitch,Math.max(1500,format*960,Math.ceil(Math.min(innerWidth,innerHeight)*px*1.25)));
    const materials=await loadDetail();
    if(repeat!==current)return;
    const image=await decode(layout(records,format),side,marked,materials,'0 0 '+N*format+' '+N*format);
    if(repeat!==current)return;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=side;
    canvas.getContext('2d').drawImage(image,0,0);
    current.records=records;
    current.bitmap=canvas;
    current.pattern=ctx.createPattern(canvas,'repeat');
    weaving.hidden=true;
    ready=true;byId('loading').hidden=true;
    adjust(100);signal();
  }catch(error){repeatFailed(current)}
}
function paintRepeat(){
  const span=extent*format;
  const pattern=repeat.pattern;
  const step=span*px/repeat.bitmap.width;
  const x=(innerWidth/2+(repeat.x-.5)*span)*px;
  const y=(innerHeight/2+(repeat.y-.5)*span)*px;
  pattern.setTransform(new DOMMatrix([step,0,0,step,x,y]));
  ctx.imageSmoothingQuality='high';
  ctx.fillStyle=pattern;
  ctx.fillRect(0,0,view.width,view.height);
}

function prepareProof(){
  if(original||repeat)return;
  for(const key of members(selected,format))generator.postMessage([...key.split(','),format,proofNumber]);
}
function printRecords(){
  if(repeat?.records)return repeat.records;
  const source=original?cache:proof;
  return members(selected,format).map(function lookup(k){return source.get(k)});
}
function clearPanels(){
  proof.clear();proofNumber++;
  for(const panel of [menu,guide,settings])panel.hidden=true;
  for(const id of ['grid','help'])byId(id).setAttribute('aria-expanded','false');
  selected='';byId('copy').textContent='Copy tile link';
}
function closeWelcome(){moved=true;welcome.style.opacity='0'}
function normalize(){
  for(const k of ['x','y']){
    const p='d'+k;
    const d=Math.round(selection[p]/extent);
    selection[k]-=BigInt(d);selection[p]-=d*extent;
  }
}
function locate(a,b){
  const i=Math.floor((a-innerWidth/2-selection.dx)/extent+.5);
  const j=Math.floor((b-innerHeight/2-selection.dy)/extent+.5);
  return (selection.x+BigInt(i))+','+(selection.y+BigInt(j));
}
function position(key){
  const [x,y]=key.split(',').map(BigInt);
  return [innerWidth/2+selection.dx+(Number(x-selection.x)-.5)*extent,
          innerHeight/2+selection.dy+(Number(y-selection.y)-.5)*extent];
}
function outline(){
  ants.hidden=true;
  gold.hidden=!marked||!!repeat;
  if(!gold.hidden){
    const [x,y]=position(marked);
    const side=extent*format;
    gold.style.cssText='left:'+x+'px;top:'+y+'px;width:'+side+'px;height:'+side+'px';
  }
  if(repeat)return;
  if(!selected&&(!cursor||drag||!guide.hidden||!settings.hidden))return;
  const key=selected||originKey(locate(...cursor),format);
  if(key===marked)return;
  const [x,y]=position(key);
  ants.style.cssText='left:'+x+'px;top:'+y+'px;width:'+extent*format+'px;height:'+extent*format+'px';
  ants.hidden=false;
}
function repaint(){if(!frameRequest)frameRequest=requestAnimationFrame(paintVisible)}
function cameraChanged(){
  revision++;
  sharp=null;
  clearTimeout(settleTimer);settleTimer=0;
  repaint();
}
function chooseFormat(n){
  if(n!==format)leaveRepeat(true);
  format=n;
  const dimension=(n*printPitch).toLocaleString('en-US');
  byId('resolution').textContent=dimension+' × '+dimension;
  byId('dimensions').textContent=dimension+' px square';
  Array.from(byId('formats').children).forEach(function current(button,i){
    button.setAttribute('aria-pressed',String(i+1===n));
  });
  outline();repaint();
}
function adjust(n){
  const old=extent;scale=clamp(n,24,350)/100;
  // Keep the central square legible in portrait as well as in landscape.
  extent=Math.round(Math.max(280,Math.min(innerWidth*1.06,innerHeight*1.09))*scale);
  extent=Math.max(extent,Math.round(Math.max(innerWidth,innerHeight)/6));
  if(repeat?.bitmap){
    // Zoom the repeat independently. Keep its joins visible on initial entry.
    extent=Math.max(1,Math.round(.56*Math.min(innerWidth,innerHeight)*scale/format));
  }else{
    if(extent!==old){selection.dx*=extent/old;selection.dy*=extent/old;}
  }
  size.value=Math.round(scale*100);byId('measure').value=size.value+'%';
  px=Math.min(window.devicePixelRatio||1,Math.sqrt(14000000/(innerWidth*innerHeight)),8192/Math.max(innerWidth,innerHeight));
  const width=Math.round(innerWidth*px),height=Math.round(innerHeight*px);
  if(view.width!==width)view.width=width;
  if(view.height!==height)view.height=height;
  // Clear the descender of the f. In portrait the hint sits in the lower margin.
  const compact=extent<815;
  welcome.classList.toggle('compact',compact);
  welcome.style.left=(compact?innerWidth/2:innerWidth/2+extent*.055)+'px';
  welcome.style.top=compact?'auto':(innerHeight/2+extent*.087)+'px';
  cameraChanged();
}
function paintVisible(){
  frameRequest=0;
  if(repeat?.bitmap){paintRepeat();return}
  const w=innerWidth,h=innerHeight;
  const grid=byId('lines').checked;
  const full=revision!==lastPaint||grid||paintedGrid||!!sharp!==paintedDetail;
  if(full){
    ctx.fillStyle='#102e32';ctx.fillRect(0,0,view.width,view.height);
  }
  ctx.imageSmoothingQuality='high';
  const cells=[],edges=new Set(),wanted=new Set(selected?members(selected,format):[]);
  const jobs=[],near=new Set(),u=Math.ceil(w/extent/2)+1,v=Math.ceil(h/extent/2)+1;
  // A thin overscan band gives the next pan a head start. Far zooms
  // need many cells, so cap the number of off-screen pixels requested.
  const margin=Math.min(200,extent*.29);
  for(let j=-v;j<=v;j++)for(let i=-u;i<=u;i++){
    const key=(selection.x+BigInt(i))+','+(selection.y+BigInt(j));
    const [x,y]=position(key);
    const on=x<w&&y<h&&x+extent>0&&y+extent>0;
    if(!on&&(x>w+margin||y>h+margin||x+extent< -margin||y+extent< -margin))continue;
    near.add(key);
    if(on&&grid)edges.add(originKey(key,format));
    const tile=cache.get(key);
    if(!tile){
      if(!pending.has(key))jobs.push({key,cost:i*i+j*j+(on?0:200)-(key===selected?900:0)});
      continue;
    }
    if(!on)continue;
    cells.push({x,y,key,tile});
    const a=Math.round(x*px),b=Math.round(y*px);
    const c=Math.round((x+extent)*px),d=Math.round((y+extent)*px);
    if(!sharp&&(full||arrivals.has(key)))ctx.drawImage(tile.bitmap,a,b,c-a,d-b);

    if(!ready&&key===locate(w/2,h/2)){
      ready=true;byId('loading').hidden=true;
      if(!moved&&key==='0,0')welcome.style.opacity=1;
    }
  }
  if(sharp&&full)ctx.drawImage(sharp,0,0);
  lastPaint=revision;
  paintedGrid=grid;
  paintedDetail=!!sharp;
  arrivals.clear();
  for(const key of edges){
    const [x,y]=position(key);
    ctx.lineWidth=px;ctx.strokeStyle='#ffe8ae77';
    ctx.strokeRect(Math.round(x*px)+.5,Math.round(y*px)+.5,extent*format*px,extent*format*px);
  }
  const complete=!jobs.some(function onScreen(t){return t.cost<200})&&
    !Array.from(pending).some(function waiting(key){
      const [x,y]=position(key);
      return x<w&&y<h&&x+extent>0&&y+extent>0;
    });
  if(!repeat&&!sharp&&complete&&!refining&&cells.some(function enlarge(c){return c.tile.bitmap.width<extent*px*1.02})){
    if(!settleTimer){
      const stamp=revision;
      settleTimer=setTimeout(function refine(){settleTimer=0;renderDetail(cells,stamp)},110);
    }
  }
  if(original&&repeat)for(const key of repeat.keys)wanted.add(key);
  for(const key of wanted){
    if(!cache.has(key)&&!pending.has(key)&&!jobs.some(function scheduled(job){return job.key===key}))jobs.push({key,cost:0});
  }
  // Bound both image storage and markup. Keep the current working set,
  // including the overscan band. Do not reduce capacity when zooming in.
  for(const key of wanted)near.add(key);
  let bytes=0;
  for(const [key,tile] of cache){
    if(near.has(key))tile.lastSeen=revision;
    bytes+=tile.bitmap.width*tile.bitmap.height*4+tile.markup.length;
  }
  if(bytes>96*1024*1024||cache.size>56){
    const stale=[];
    for(const [key,tile] of cache)if(!near.has(key))stale.push({key,tile});
    stale.sort(function oldest(a,b){return a.tile.lastSeen-b.tile.lastSeen});
    for(const {key,tile} of stale){
      bytes-=tile.bitmap.width*tile.bitmap.height*4+tile.markup.length;
      if(tile.bitmap.close)tile.bitmap.close();
      cache.delete(key);
      if(bytes<=96*1024*1024&&cache.size<=56)break;
    }
  }
  jobs.sort(function order(a,b){return a.cost-b.cost});
  todo=jobs;
  pump();outline();
}
function pump(){
  if(repeat&&!original)return;
  while(pending.size<2&&todo.length){
    const {key}=todo.shift();
    if(cache.has(key)||pending.has(key))continue;
    pending.add(key);
    const side=Math.min(1160,Math.max(480,Math.round(extent*px*1.2)));
    generator.postMessage([...key.split(','),0,0,side]);
  }
}
// Rasterize the SVG in viewport coordinates when settled. The same camera
// stamp must still be current on completion. Never grow a giant world bitmap.
async function renderDetail(cells,stamp){
  if(stamp!==revision||refining)return;
  refining=true;
  try{
    const materials=await loadDetail();
    if(stamp!==revision)return;
    const w=view.width,h=view.height;
    const unit=N/extent;
    const box=[0,0,innerWidth*unit,innerHeight*unit].join(' ');
    const content=cells.map(function visibleCell(c,i){return cellSVG(c.tile,c.x*unit,c.y*unit,i)}).join('');
    const image=await decode(content,w,'detail',materials,box,h);
    if(stamp===revision){
      const surface=document.createElement('canvas');surface.width=w;surface.height=h;
      surface.getContext('2d').drawImage(image,0,0);sharp=surface;
    }
  }catch(err){message(err.message)}
  finally{refining=false;if(sharp||stamp!==revision)repaint()}
}
function decode(markup,side,key,materials=ink,box='0 0 1068 1068',height=side){
  const file=new Blob([svg(markup,side,'Inflorescence · '+key,materials,box,height)],{type:'image/svg+xml'});
  return new Promise(function openImage(resolve,reject){
    const im=new Image(),url=URL.createObjectURL(file);
    im.onload=function loaded(){URL.revokeObjectURL(url);resolve(im)};
    im.onerror=function invalid(){URL.revokeObjectURL(url);reject(Error('Could not render '+key))};
    im.src=url;
  });
}
generator.onmessage=async function receive(e){
  const {key,markup,count,repeat,version}=e.data;
  if(repeat&&version!==proofNumber)return;
  if(e.data.bitmap){
    cache.set(key,{markup,bitmap:e.data.bitmap,count,lastSeen:revision});
    pending.delete(key);arrivals.add(key);repaint();pump();
    return;
  }
  try{
    const side=repeat?408:Math.min(1160,Math.max(600,Math.round(extent*px*1.2)));
    const im=await decode(markup,side,key);
    const tile=document.createElement('canvas');tile.width=tile.height=side;
    tile.getContext('2d').drawImage(im,0,0);
    if(repeat){
      if(version!==proofNumber)return;
      proof.set(key,{markup,bitmap:tile,count});showSample();return;
    }
    cache.set(key,{markup,bitmap:tile,count,lastSeen:revision});
    arrivals.add(key);
    if(selected&&original)showSample();
    if(original)assembleRepeat();
  }catch(err){pending.delete(key);message(err.message);todo=[];return}
  pending.delete(key);repaint();pump();
};
generator.onerror=function failed(e){byId('loading').textContent='The garden could not load.';message(e.message)};
function showSample(){
  const records=printRecords();
  const ready=records.every(Boolean),g=preview.getContext('2d');
  byId('saveSVG').disabled=byId('savePNG').disabled=!ready||exporting;
  if(repeat?.bitmap){
    byId('layers').textContent=(records.length*12)+' layers · '+(original?'Original':'Decohered')+' repeat';
    const pattern=g.createPattern(repeat.bitmap,'repeat'),d=204/repeat.bitmap.width;
    pattern.setTransform(new DOMMatrix([d,0,0,d,108,0]));
    g.fillStyle=pattern;g.fillRect(0,0,420,204);
    return;
  }
  g.clearRect(0,0,420,204);
  byId('layers').textContent=ready?(records.length*12)+' layers · '+records.reduce(function sum(n,r){return n+r.count},0).toLocaleString('en-US')+' stem sections':'';
  if(!ready){g.fillStyle='#ebce93';g.fillText('Preparing print…',12,104);return}
  const surface=document.createElement('canvas');
  surface.width=surface.height=204;
  const h=surface.getContext('2d'),step=204/format;
  h.imageSmoothingQuality='high';
  records.forEach(function place(r,i){h.drawImage(r.bitmap,i%format*step,Math.floor(i/format)*step,step,step)});
  const pat=g.createPattern(surface,'repeat');
  pat.setTransform(new DOMMatrix().translate(108,0));
  g.fillStyle=pat;g.fillRect(0,0,420,204);
}
function choose(x,y){
  if(repeat&&!repeat.bitmap)return;
  clearPanels();closeWelcome();cursor=null;drag=null;
  selected=repeat?marked:originKey(locate(x,y),format);
  byId('address').textContent=selected==='0,0'&&format===1?'Opening tile':selected.split(',').join('  ·  ');
  menu.hidden=false;
  menu.style.left=clamp(x+9,8,innerWidth-menu.offsetWidth-8)+'px';
  menu.style.top=clamp(y+9,8,innerHeight-menu.offsetHeight-8)+'px';
  menu.style.right='auto';menu.focus();outline();showSample();prepareProof();repaint();
}
function download(blob,name){
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function release(){URL.revokeObjectURL(url)},15000);
}
async function save(event){
  const key=selected,n=format;
  const records=printRecords();
  if(exporting||!records.every(Boolean))return;
  const filename='Inflorescence_'+key.replace(',','_')+(n>1?'_'+n+'x'+n:'')+(repeat&&!original?'_repeat':'');
  const type=event.currentTarget.id;
  exporting=true;showSample();
  try{
    const materials=await loadDetail();
    if(type==='saveSVG'){
      const text=svg(layout(records,n),printPitch*n,'Inflorescence · '+key,materials,'0 0 '+N*n+' '+N*n);
      download(new Blob([text],{type:'image/svg+xml'}),filename+'.svg');
    }else{
      message('Rendering '+(printPitch*n).toLocaleString('en-US')+' px print…');
      const blob=await encodePrint(records,n,key,materials);
      download(blob,filename+'.png');
    }
  }catch(err){message(err.message)}
  finally{exporting=false;if(selected)showSample()}
}
function move(dx,dy){
  if(repeat?.bitmap){
    repeat.x=(repeat.x+dx/(extent*format))%1;
    repeat.y=(repeat.y+dy/(extent*format))%1;
    repaint();return;
  }
  if(repeat)return;
  closeWelcome();selection.dx+=dx;selection.dy+=dy;normalize();cameraChanged();
}
function go(key){
  leaveRepeat(true);clearPanels();cursor=null;drag=null;
  const [x,y]=key.split(',');Object.assign(selection,{x:BigInt(x),y:BigInt(y),dx:0,dy:0});
  ready=false;moved=key!=='0,0';welcome.style.opacity=0;adjust(100);
}
function fromLink(){
  if(original!==isOriginal()){location.reload();return}
  const hash=location.hash.slice(1);
  const parts=hash.match(/^(-?\d{1,80},-?\d{1,80})(?:[\/~]([123])(?:\/(repeat))?)?$/);
  chooseFormat(Number(parts?.[2]||1));
  go(parts?parts[1]:'0,0');
  if(format>1)fitTile();
  if(parts?.[3]){
    marked=originKey(parts[1],format);
    startRepeat();
  }
}
function toggle(id,control){
  const hidden=byId(id).hidden;clearPanels();closeWelcome();
  byId(id).hidden=!hidden;byId(control).setAttribute('aria-expanded',String(hidden));outline();
}
view.oncontextmenu=function collect(e){e.preventDefault();clearTimeout(longPress);choose(e.clientX,e.clientY)};
view.onpointerdown=function down(e){
  if(e.button!==0||!e.isPrimary)return;
  const dismiss=!menu.hidden||!guide.hidden||!settings.hidden;
  clearTimeout(longPress);clearPanels();outline();
  view.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moving:false,dismiss};
  if(e.pointerType!=='mouse')longPress=setTimeout(function hold(){if(drag&&!drag.moving)choose(e.clientX,e.clientY)},490);
};
view.onpointermove=function pointer(e){
  if(!drag||e.pointerId!==drag.id){if(e.pointerType==='mouse'){cursor=[e.clientX,e.clientY];outline()}return}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moving&&Math.hypot(dx,dy)<3)return;
  clearTimeout(longPress);drag.moving=true;
  drag.x=e.clientX;drag.y=e.clientY;move(dx,dy)
};
view.onpointerup=function up(e){
  if(!drag||drag.id!==e.pointerId)return;
  const tap=!drag.moving&&!drag.dismiss&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4;
  clearTimeout(longPress);drag=null;
  if(tap)markAt(e.clientX,e.clientY);
  outline();
};
view.onpointercancel=view.onlostpointercapture=function cancel(e){
  if(drag&&drag.id===e.pointerId){clearTimeout(longPress);drag=null;outline()}
};
view.onpointerleave=function leave(){cursor=null;outline()};
view.addEventListener('wheel',function wheel(e){
  e.preventDefault();clearPanels();if(e.ctrlKey){closeWelcome();adjust(scale*100-e.deltaY*.5)}else move(-e.deltaX,-e.deltaY)
},{passive:false});
byId('copy').onclick=async function copy(){
  const url=location.href.split('#')[0]+'#'+selected+(original?'~':'/')+format+(repeat&&!original?'/repeat':'');
  try{await navigator.clipboard.writeText(url);this.textContent='Copied'}catch{prompt('Tile link',url)}
};
flower.onclick=function home(){
  if(repeat){leaveRepeat(false);return}
  if(marked){startRepeat();return}
  if(location.hash)history.replaceState(null,'',location.href.split('#')[0]);
  if(original){location.reload();return}
  go('0,0');
};
byId('grid').onclick=function grid(){toggle('settings','grid')};
byId('help').onclick=function guidePanel(){toggle('guide','help')};
byId('done').onclick=byId('close').onclick=function close(){clearPanels();outline();view.focus()};
byId('lines').onchange=repaint;
function fitTile(){
  if(repeat){adjust(168);return}
  closeWelcome();
  const [x,y]=originKey(locate(innerWidth/2,innerHeight/2),format).split(',').map(BigInt);
  selection.x=x;selection.y=y;
  const fit=Math.min(innerWidth,innerHeight)*.94/format;
  adjust(100*fit/Math.max(280,Math.min(innerWidth*1.06,innerHeight*1.09)));
  selection.dx=selection.dy=-(format-1)*extent/2;
  normalize();cameraChanged();
}
byId('fit').onclick=function fit(){fitTile();clearPanels()};
Array.from(byId('formats').children).forEach(function attach(button,i){
  button.onclick=function set(){chooseFormat(i+1);byId('lines').checked=true;repaint()};
});
byId('savePNG').onclick=byId('saveSVG').onclick=save;
size.oninput=function zoom(){closeWelcome();adjust(+size.value)};
function zoomBy(factor){clearPanels();closeWelcome();adjust(Math.round(100*scale*factor))}
byId('smaller').onclick=function smaller(){zoomBy(.8)};
byId('larger').onclick=function larger(){zoomBy(1.25)};
window.onkeydown=function key(e){
  if(e.key==='Escape'){
    if(!guide.hidden||!settings.hidden||!menu.hidden)clearPanels();
    else leaveRepeat(!repeat);
    outline();return;
  }
  if(e.target.matches('button,input'))return;
  const steps={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowRight:[-1,0],ArrowLeft:[1,0]};
  if(steps[e.key]){e.preventDefault();clearPanels();const [x,y]=steps[e.key];move(x*extent,y*extent)}
  if(e.key===' '){e.preventDefault();markAt(innerWidth/2,innerHeight/2)}
  if(e.key==='Enter')choose(innerWidth/2,innerHeight/2);
  if(e.key==='+'||e.key==='=')zoomBy(1.25);
  if(e.key==='-')zoomBy(.8);
  if(e.key==='Home')go('0,0');
};
window.onresize=function resize(){clearPanels();adjust(scale*100)};
window.onhashchange=fromLink;
if(matchMedia('(pointer:coarse)').matches)welcome.textContent='Drag to explore　 ✧　 Hold to save';
fromLink();
