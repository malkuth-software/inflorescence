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
