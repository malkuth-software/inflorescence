'use strict';
const printPitch=3204;
function address(key,i,j){
  const [x,y]=key.split(',').map(BigInt);
  return (x+BigInt(i))+','+(y+BigInt(j));
}
function originKey(key,n){
  const step=BigInt(n);
  function origin(s){
    const v=BigInt(s);
    return v-((v%step+step)%step);
  }
  return key.split(',').map(origin).join(',');
}
function members(key,n){
  const cells=[];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)cells.push(address(key,x,y));
  return cells;
}
// Separate nested viewports clip the two copies of each shared stem.
// Only the material definitions are reused across cells.
function cellSVG(record,x,y,id){
  const content=record.markup.replace(/id="(plant|plane)-/g,'id="cell'+id+'-$1-');
  return '<svg x="'+x+'" y="'+y+'" width="1068" height="1068" overflow="hidden" viewBox="0 0 1068 1068">'+content+'</svg>';
}
function layout(records,n){
  if(n===1)return records[0].markup;
  let markup='';
  for(let i=0;i<records.length;i++)markup+=cellSVG(records[i],i%n*N,Math.floor(i/n)*N,i);
  return markup;
}
// Each encoded row has filter byte zero. Keep one row of decoded cells,
// and stream scanline bands so a 9,612 square never needs a single canvas.
const crcTable=Uint32Array.from({length:256},function crcEntry(_,index){
  let c=index;
  for(let j=0;j<8;j++)c=(c&1)?(0xedb88320^(c>>>1)):c>>>1;
  return c;
});
function u32(n){
  const b=new Uint8Array(4);
  new DataView(b.buffer).setUint32(0,n);
  return b;
}
function chunk(name,data){
  const tag=new TextEncoder().encode(name);
  let crc=0xffffffff;
  for(const bytes of [tag,data]){
    for(let j=0;j<bytes.length;j++)crc=(crc>>>8)^crcTable[(crc^bytes[j])&255];
  }
  return new Blob([u32(data.length),tag,data,u32(~crc)]);
}
async function encodePrint(records,n,key,materials,pitch=printPitch){
  const dimension=pitch*n;
  const header=new Uint8Array([...u32(dimension),...u32(dimension),8,6,0,0,0]);
  const blocks=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',header)];
  const stream=new CompressionStream('deflate');
  const writer=stream.writable.getWriter();
  const finished=stream.readable.pipeTo(new WritableStream({
    write(bytes){blocks.push(chunk('IDAT',bytes))}
  }));
  const stride=dimension*4+1;
  const cells=Array.from({length:n},function surface(){
    const c=document.createElement('canvas');
    c.width=pitch;c.height=pitch;
    return c.getContext('2d',{willReadFrequently:true});
  });
  try{
    for(let row=0;row<n;row++){
      for(let col=0;col<n;col++){
        const image=await decode(records[row*n+col].markup,pitch,key,materials);
        cells[col].drawImage(image,0,0);
      }
      for(let line=0;line<pitch;line+=64){
        const count=Math.min(64,pitch-line);
        const bytes=new Uint8Array(count*stride);
        for(let col=0;col<n;col++){
          const pixels=cells[col].getImageData(0,line,pitch,count).data;
          for(let j=0;j<count;j++){
            bytes.set(pixels.subarray(j*pitch*4,(j+1)*pitch*4),j*stride+1+col*pitch*4);
          }
        }
        await writer.write(bytes);
      }
    }
    await writer.close();await finished;
  }finally{
    for(const g of cells)g.canvas.width=0;
  }
  blocks.push(chunk('IEND',new Uint8Array()));
  return new Blob(blocks,{type:'image/png'});
}
