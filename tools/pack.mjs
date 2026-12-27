import fs from 'node:fs';
function read(path){return fs.readFileSync(path,'utf8')}
const header='const binary="'+fs.readFileSync('field.wasm').toString('base64')+'";\n';
const common=read('art.js')+'\n'+read('letters.js');
const bundle=read('garden.js')+'\n'+common;
const worker=header+bundle+'\n'+read('worker.js');
const earlier=read('legacy/garden.js');
fs.writeFileSync('bundle.js',bundle+'\nconst workerCode='+JSON.stringify(worker)+';\n'+
  'const originalGarden='+JSON.stringify(earlier)+';\n');
