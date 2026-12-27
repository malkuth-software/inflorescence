'use strict';
// A worker decodes the shared atlas once. SVG remains the source of the
// lettering, close-up views and print exports. Missing APIs use SVG too.
let previewAtlas=null;
let previewSurfaces=null;
function surface(side){
  const canvas=new OffscreenCanvas(side,side);
  return canvas.getContext('2d');
}
async function loadAtlas(materials){
  if(typeof OffscreenCanvas==='undefined'||typeof Path2D==='undefined'||typeof createImageBitmap==='undefined')return null;
  try{
    const probe=surface(1);
    if(!probe||!('filter' in probe)||!probe.canvas.transferToImageBitmap)return null;
    const atlas={};
    async function decodeMaterial([id,[x,y,w,h,text]]){
      const bytes=typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(text):
        Uint8Array.from(atob(text),function byte(s){return s.charCodeAt(0)});
      const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
      atlas[id]={x,y,w,h,image};
    }
    await Promise.all(Object.entries(materials).map(decodeMaterial));
    return atlas;
  }catch(error){return null}
}
function paintBranch(ctx,item){
  ctx.fillStyle='#b58551';
  ctx.fill(new Path2D(item.outline));
  ctx.strokeStyle='rgba(243,198,128,.68)';
  ctx.lineWidth=item.width;
  ctx.stroke(new Path2D(item.shine));
  ctx.strokeStyle='rgba(100,65,39,.54)';
  ctx.lineWidth=.42;
  ctx.stroke(new Path2D(item.bark));
  ctx.strokeStyle='rgba(255,226,157,.43)';
  ctx.lineWidth=.4;
  ctx.stroke(new Path2D(item.flecks));
}
function paintLayer(ctx,sources,index,atlas,pixel){
  ctx.lineCap=ctx.lineJoin='round';
  for(const part of ['wood','leaves','tips']){
    for(const {dx,dy,patch} of sources){
      const items=patch[index][part];
      if(part==='wood'){
        ctx.setTransform(pixel,0,0,pixel,pixel*dx,pixel*dy);
        for(const item of items)paintBranch(ctx,item);
      }else{
        for(const item of items){
          const brush=atlas[item.id];
          const c=pixel*cos(item.angle),s=pixel*sin(item.angle);
          ctx.setTransform(c*item.w,s*item.w,-s*item.h,c*item.h,pixel*(dx+item.x),pixel*(dy+item.y));
          ctx.drawImage(brush.image,brush.x,brush.y,brush.w,brush.h);
        }
      }
    }
  }
  ctx.resetTransform();
}
function paintPreview(atlas,sources,side){
  if(!previewSurfaces||previewSurfaces.side!==side){
    previewSurfaces={side,output:surface(side),group:surface(side),plane:surface(side)};
  }
  const {output,group,plane}=previewSurfaces;
  const pixel=side/N;
  output.fillStyle='#102e32';
  output.fillRect(0,0,side,side);
  output.drawImage(atlas.paper.image,0,0,side,side);
  for(let i=3;i>=0;i--){
    group.clearRect(0,0,side,side);
    for(let j=0;j<3;j++){
      plane.clearRect(0,0,side,side);
      paintLayer(plane,sources,i*3+j,atlas,pixel);
      group.globalAlpha=[.87,.98,1][j];
      group.drawImage(plane.canvas,0,0);
    }
    output.globalAlpha=[1,.32,.085,.028][i];
    output.filter=i?'brightness('+[1,.94,.88,.81][i]+') blur('+[0,.22,1.25,2.7][i]*pixel+'px)':'none';
    output.drawImage(group.canvas,0,0);
  }
  return output.canvas.transferToImageBitmap();
}
