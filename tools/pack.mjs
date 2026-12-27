import fs from 'node:fs';
function read(path){return fs.readFileSync(path,'utf8')}
const header='const binary="'+fs.readFileSync('field.wasm').toString('base64')+'";\n';
const common=read('art.js')+'\n'+read('letters.js');
const bundle=read('garden.js')+'\n'+common;
const worker=header+bundle+'\n'+read('preview.js')+'\n'+read('worker.js');
const repeat=['moments.js','coverage.js','dispersal.js','echo.js','raster.js','growth.js','flowers.js','repeat.js'].map(read).join('\n');
const old=header+read('legacy/garden.js')+'\n'+read('legacy/art.js').replace('[1,.48,.29,.16]','[1,.61,.39,.23]')+'\n'+read('letters.js')+'\n'+read('legacy/worker.js');
fs.writeFileSync('bundle.js',bundle+'\nconst workerCode='+JSON.stringify(worker)+';\n'+
  'const repeatCode='+JSON.stringify(repeat)+';\n'+
  'const oldWorkerCode='+JSON.stringify(old)+';\n');
