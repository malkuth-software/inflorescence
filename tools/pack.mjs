import fs from 'node:fs';
const read=path=>fs.readFileSync(path,'utf8');
const bundle=read('garden.js')+'\n'+read('art.js')+'\n'+read('letters.js');
const worker='const binary="'+fs.readFileSync('field.wasm').toString('base64')+'";\n'+bundle+'\n'+read('worker.js');
fs.writeFileSync('bundle.js',bundle+'\nconst workerCode='+JSON.stringify(worker)+';\n');
