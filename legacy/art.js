'use strict';
function inlay(){
  // Map the original leaf shading to bronze, gold and pale highlights.
  // Only the lettering's leaf group goes through this filter.
  return `<g id="living-letters" transform="translate(53.4 360) scale(.9)">
    <defs>
      <filter id="leaf-gold" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values="
          .25 .70 .05 0 0
          .25 .70 .05 0 0
          .25 .70 .05 0 0
            0   0   0 1 0"/>
        <feComponentTransfer>
          <feFuncR type="table" tableValues=".42 .72 .93 1 1 1 1 1 1"/>
          <feFuncG type="table" tableValues=".20 .41 .63 .78 .87 .93 .96 .98 1"/>
          <feFuncB type="table" tableValues=".03 .07 .13 .26 .47 .63 .76 .84 .90"/>
        </feComponentTransfer>
      </filter>
    </defs>
    <g id="letter-stems">${lettering.stems}</g>
    <g id="letter-leaves" filter="url(#leaf-gold)">${lettering.leaves}</g>
    <g id="letter-flowers">${lettering.flowers}</g>
  </g>`;
}
function body(scene){
  const parts=['<use xlink:href="#paper" transform="scale(1068)"/>'];
  for(let i=3;i>=0;i--){
    parts.push('<g id="plant-'+i+'" opacity="'+[1,.48,.29,.16][i]+'">');
    for(let j=0;j<3;j++){
      const l=scene.layers[i*3+j];
      parts.push('<g id="plane-'+i+'-'+j+'" opacity="'+[.85,.96,1][j]+'">',...l.wood,...l.leaves,...l.tips,'</g>');
    }
    parts.push('</g>');
  }
  if(scene.home)parts.push(inlay());
  return parts.join('');
}
function svg(markup,side,title,materials,box="0 0 1068 1068",height=side){
  let defs='';
  for(const [id,v] of Object.entries(materials)){
    if(!markup.includes('#'+id+'"'))continue;
    defs+='<image id="'+id+'" x="'+v[0]+'" y="'+v[1]+'" width="'+v[2]+'" height="'+v[3]+'" preserveAspectRatio="none" xlink:href="data:image/png;base64,'+v[4]+'"/>';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+side+'" height="'+height+'" viewBox="'+box+'" fill="none" stroke-linejoin="round" stroke-linecap="round"><title>'+title+'</title><defs>'+defs+'</defs><rect width="1068" height="1068" fill="#102e32"/>'+markup+'</svg>';
}
