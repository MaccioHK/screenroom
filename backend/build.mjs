import fs from 'node:fs';
const files=['filters.js','titles.js','api.js','markets.js','discovery.js','seasons.js','series-relations.js','series.js','index.js'];
const source=files.map(f=>fs.readFileSync('backend/'+f,'utf8').replace(/^export /gm,f==='index.js'?'export ':'').replace(/^import .*;\n/gm,'')).join('\n');
fs.mkdirSync('backend/dist/server',{recursive:true});fs.writeFileSync('backend/dist/server/index.js',source);
