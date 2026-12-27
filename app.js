'use strict';
const byId=id=>document.getElementById(id);
const view=byId('garden'),ctx=view.getContext('2d',{alpha:false});
const ants=byId('ants'),welcome=byId('welcome'),size=byId('size');
const menu=byId('menu'),settings=byId('settings'),guide=byId('guide');
const preview=byId('sample'),cache=new Map(),pending=new Set();
const workerURL=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
const generator=new Worker(workerURL);
const selection={x:0n,y:0n,dx:0,dy:0};
let todo=[],selected='',cursor=null,drag=null,longPress=0,frameRequest=0;
let scale=1,extent=900,px=1,ready=false,moved=false,timer;
ants.innerHTML='<svg aria-hidden="true"><rect width="100%" height="100%"/></svg>';
function message(text){
  clearTimeout(timer);byId('message').textContent=text;byId('message').hidden=false;
  timer=setTimeout(function hide(){byId('message').hidden=true},2600);
}
function clearPanels(){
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
  if(!selected&&(!cursor||drag||!guide.hidden||!settings.hidden))return;
  const key=selected||locate(...cursor);
  const [x,y]=position(key);
  ants.style.cssText='left:'+x+'px;top:'+y+'px;width:'+extent+'px;height:'+extent+'px';
  ants.hidden=false;
}
function repaint(){if(!frameRequest)frameRequest=requestAnimationFrame(paintVisible)}
function adjust(n){
  const old=extent;scale=clamp(n,34,250)/100;
  // Keep the central square legible in portrait as well as in landscape.
  extent=Math.round(Math.max(280,Math.min(innerWidth*1.06,innerHeight*1.09))*scale);
  extent=Math.max(extent,Math.round(Math.max(innerWidth,innerHeight)/6));
  selection.dx*=extent/old;selection.dy*=extent/old;
  size.value=Math.round(scale*100);byId('measure').value=size.value+'%';
  px=Math.min(window.devicePixelRatio||1,2);
  view.width=Math.round(innerWidth*px);view.height=Math.round(innerHeight*px);
  // Clear the descender of the f. In portrait the hint sits in the lower margin.
  const compact=extent<815;
  welcome.classList.toggle('compact',compact);
  welcome.style.left=(compact?innerWidth/2:innerWidth/2+extent*.055)+'px';
  welcome.style.top=compact?'auto':(innerHeight/2+extent*.087)+'px';
  repaint();
}
function paintVisible(){
  frameRequest=0;
  const w=innerWidth,h=innerHeight;
  ctx.fillStyle='#102e32';ctx.fillRect(0,0,view.width,view.height);
  const jobs=[],visible=new Set(),u=Math.ceil(w/extent/2)+1,v=Math.ceil(h/extent/2)+1;
  for(let j=-v;j<=v;j++)for(let i=-u;i<=u;i++){
    const key=(selection.x+BigInt(i))+','+(selection.y+BigInt(j));
    const [x,y]=position(key);
    const on=x<w&&y<h&&x+extent>0&&y+extent>0;
    if(!on&&(x>w+extent*.65||y>h+extent*.65||x+extent<-.65*extent||y+extent<-.65*extent))continue;
    const tile=cache.get(key);
    if(!tile){
      if(!pending.has(key))jobs.push({key,cost:i*i+j*j+(on?0:200)-(key===selected?900:0)});
      continue;
    }
    if(!on)continue;
    visible.add(key);
    const a=Math.round(x*px),b=Math.round(y*px);
    const c=Math.round((x+extent)*px),d=Math.round((y+extent)*px);
    ctx.drawImage(tile.bitmap,a,b,c-a,d-b);
    if(byId('lines').checked){
      ctx.lineWidth=px;ctx.strokeStyle='#ffe8ae77';ctx.strokeRect(a+.5,b+.5,c-a,d-b);
    }
    if(!ready&&key===locate(w/2,h/2)){
      ready=true;byId('loading').hidden=true;
      if(!moved&&key==='0,0')welcome.style.opacity=1;
    }
  }
  const capacity=Math.max(18,visible.size+jobs.filter(function active(t){return t.cost<200}).length+10);
  if(cache.size>capacity){
    for(const [key,tile] of cache){
      if(visible.has(key)||key===selected)continue;
      if(tile.bitmap.close)tile.bitmap.close();
      cache.delete(key);if(cache.size<=capacity)break;
    }
  }
  jobs.sort(function order(a,b){return a.cost-b.cost});
  todo=jobs.filter(function preload(t){return t.cost<200||cache.size+pending.size<capacity-2});
  pump();outline();
}
function pump(){
  while(pending.size<2&&todo.length){
    const {key}=todo.shift();
    if(cache.has(key)||pending.has(key))continue;
    pending.add(key);
    generator.postMessage(key.split(','));
  }
}
function decode(markup,side,key){
  const file=new Blob([svg(markup,side,'Inflorescence · '+key,ink)],{type:'image/svg+xml'});
  return new Promise(function openImage(resolve,reject){
    const im=new Image(),url=URL.createObjectURL(file);
    im.onload=function loaded(){URL.revokeObjectURL(url);resolve(im)};
    im.onerror=function invalid(){URL.revokeObjectURL(url);reject(Error('Could not render '+key))};
    im.src=url;
  });
}
generator.onmessage=async function receive(e){
  const {key,markup,count}=e.data;
  try{
    const side=Math.min(1440,Math.max(640,Math.round(extent*px*1.18)));
    const im=await decode(markup,side,key);
    const tile=document.createElement('canvas');tile.width=tile.height=side;
    tile.getContext('2d').drawImage(im,0,0);
    cache.set(key,{markup,bitmap:tile,count});
    if(selected===key)showSample();
  }catch(err){pending.delete(key);message(err.message);todo=[];return}
  pending.delete(key);repaint();pump();
};
generator.onerror=function failed(e){byId('loading').textContent='The garden could not load.';message(e.message)};
function showSample(){
  const pic=cache.get(selected),g=preview.getContext('2d');
  byId('saveSVG').disabled=byId('savePNG').disabled=!pic;
  g.clearRect(0,0,420,204);
  if(!pic)return;
  const pat=g.createPattern(pic.bitmap,'repeat');
  pat.setTransform(new DOMMatrix().translate(108,0).scale(204/pic.bitmap.width));
  g.fillStyle=pat;g.fillRect(0,0,420,204);
}
function choose(x,y){
  clearPanels();closeWelcome();cursor=null;drag=null;
  selected=locate(x,y);
  byId('address').textContent=selected==='0,0'?'Opening tile':selected.split(',').join('  ·  ');
  menu.hidden=false;
  menu.style.left=clamp(x+9,8,innerWidth-menu.offsetWidth-8)+'px';
  menu.style.top=clamp(y+9,8,innerHeight-menu.offsetHeight-8)+'px';
  menu.style.right='auto';menu.focus();outline();showSample();repaint();
}
function download(blob,name){
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function release(){URL.revokeObjectURL(url)},15000);
}
async function save(event){
  const key=selected,record=cache.get(key);
  if(!record)return;
  const filename='Inflorescence_'+key.replace(',','_');
  if(event.currentTarget.id==='saveSVG'){
    const text=svg(record.markup,3204,'Inflorescence · '+key,ink);
    download(new Blob([text],{type:'image/svg+xml'}),filename+'.svg');
  }else{
    try{
      const im=await decode(record.markup,3204,key);
      const hi=document.createElement('canvas');hi.width=hi.height=3204;
      hi.getContext('2d').drawImage(im,0,0);
      hi.toBlob(function write(b){if(b)download(b,filename+'.png')},'image/png');
    }catch(err){message(err.message)}
  }
}
function move(dx,dy){
  closeWelcome();selection.dx+=dx;selection.dy+=dy;normalize();repaint();
}
function go(key){
  clearPanels();cursor=null;drag=null;
  const [x,y]=key.split(',');Object.assign(selection,{x:BigInt(x),y:BigInt(y),dx:0,dy:0});
  ready=false;moved=key!=='0,0';welcome.style.opacity=0;adjust(100);
}
function fromLink(){
  const hash=location.hash.slice(1);
  go(/^-?\d{1,80},-?\d{1,80}$/.test(hash)?hash:'0,0');
}
function toggle(id,control){
  const hidden=byId(id).hidden;clearPanels();closeWelcome();
  byId(id).hidden=!hidden;byId(control).setAttribute('aria-expanded',String(hidden));outline();
}
view.oncontextmenu=function collect(e){e.preventDefault();clearTimeout(longPress);choose(e.clientX,e.clientY)};
view.onpointerdown=function down(e){
  if(e.button!==0)return;
  clearTimeout(longPress);clearPanels();outline();
  view.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moving:false};
  if(e.pointerType!=='mouse')longPress=setTimeout(function hold(){if(drag&&!drag.moving)choose(e.clientX,e.clientY)},490);
};
view.onpointermove=function pointer(e){
  if(!drag||e.pointerId!==drag.id){if(e.pointerType==='mouse'){cursor=[e.clientX,e.clientY];outline()}return}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moving&&Math.hypot(dx,dy)<3)return;
  clearTimeout(longPress);drag.moving=true;
  drag.x=e.clientX;drag.y=e.clientY;move(dx,dy)
};
view.onpointerup=view.onpointercancel=function end(){clearTimeout(longPress);drag=null;outline()};
view.onpointerleave=function leave(){cursor=null;outline()};
view.addEventListener('wheel',function wheel(e){
  e.preventDefault();clearPanels();if(e.ctrlKey){closeWelcome();adjust(scale*100-e.deltaY*.5)}else move(-e.deltaX,-e.deltaY)
},{passive:false});
byId('copy').onclick=async function copy(){
  const url=location.href.split('#')[0]+'#'+selected;
  try{await navigator.clipboard.writeText(url);this.textContent='Copied'}catch{prompt('Tile link',url)}
};
byId('home').onclick=function home(){if(location.hash)history.replaceState(null,'',location.href.split('#')[0]);go('0,0')};
byId('grid').onclick=function grid(){toggle('settings','grid')};
byId('help').onclick=function guidePanel(){toggle('guide','help')};
byId('done').onclick=byId('close').onclick=function close(){clearPanels();outline();view.focus()};
byId('lines').onchange=repaint;
byId('savePNG').onclick=byId('saveSVG').onclick=save;
size.oninput=function zoom(){closeWelcome();adjust(+size.value)};
function zoomBy(factor){clearPanels();closeWelcome();adjust(Math.round(100*scale*factor))}
byId('smaller').onclick=function smaller(){zoomBy(.8)};
byId('larger').onclick=function larger(){zoomBy(1.25)};
window.onkeydown=function key(e){
  if(e.key==='Escape'){clearPanels();outline();return}
  if(e.target.matches('button,input'))return;
  const steps={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowRight:[-1,0],ArrowLeft:[1,0]};
  if(steps[e.key]){e.preventDefault();clearPanels();const [x,y]=steps[e.key];move(x*extent,y*extent)}
  if(e.key==='Enter')choose(innerWidth/2,innerHeight/2);
  if(e.key==='+'||e.key==='=')zoomBy(1.25);
  if(e.key==='-')zoomBy(.8);
  if(e.key==='Home')go('0,0');
};
window.onresize=function resize(){clearPanels();adjust(scale*100)};
window.onhashchange=fromLink;
if(matchMedia('(pointer:coarse)').matches)welcome.textContent='Drag to explore　 ✧　 Hold to save';
fromLink();
