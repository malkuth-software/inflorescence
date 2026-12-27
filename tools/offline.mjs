import fs from 'node:fs';
function read(file){return fs.readFileSync(file,'utf8')}
let html=read('index.html').replace(/\?v=\d+"/g,'"').replace('<!-- detail atlas -->','<script src="detail.js"></script>');
for(const icon of ['bloom.svg','grid.svg']){
  const url='data:image/svg+xml;base64,'+fs.readFileSync(icon).toString('base64');
  html=html.replaceAll('"'+icon+'"','"'+url+'"').replaceAll('"./'+icon+'"','"'+url+'"');
}
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+read('style.css')+'</style>');
for(const script of ['materials.js','bundle.js','detail.js','export.js','app.js']){
  function inlineScript(){return '<script>'+read(script).replaceAll('</script','<\\/script')+'</script>'}
  html=html.replace('<script src="'+script+'"></script>',inlineScript);
}
fs.writeFileSync(process.argv[2]||'Inflorescence.html',html);
