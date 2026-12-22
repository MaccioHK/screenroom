import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';import vm from 'node:vm';
const html=fs.readFileSync('index.html','utf8'),source=JSON.parse(fs.readFileSync('icons/source.json','utf8'));
const hash=crypto.createHash('sha256').update(fs.readFileSync('icons/'+source.master)).digest('hex');assert.equal(hash,source.sha256,'Master differs from the approved artwork');
const expected={'icons/great-theatre-master.png':1254,'icons/icon-512.png':512,'icons/icon-192.png':192,'icons/apple-touch-icon.png':180,'icons/site-logo.png':128,'icons/favicon-32.png':32,'icons/favicon-16.png':16};
for(const [file,size] of Object.entries(expected)){
 const data=fs.readFileSync(file);assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a',file);assert.equal(data.readUInt32BE(16),size,file);assert.equal(data.readUInt32BE(20),size,file);
 if(file.includes('apple-touch'))assert.equal(data[25],2,'Apple touch icon must be opaque RGB');
}
const ico=fs.readFileSync('favicon.ico');assert.equal(ico.readUInt16LE(0),0);assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),3);assert.deepEqual([0,1,2].map(i=>ico[6+16*i]).sort((a,b)=>a-b),[16,32,48]);
const localFile=url=>{const u=new URL(url,'https://macciohk.github.io/screenroom/');assert.ok(u.pathname.startsWith('/screenroom/'));const path=decodeURIComponent(u.pathname.slice('/screenroom/'.length));assert.ok(fs.existsSync(path),path);return path;};
const links=[...html.matchAll(/<link\b[^>]*>/g)].map(m=>m[0]).filter(s=>/rel="(?:icon|shortcut icon|apple-touch-icon|manifest)"/.test(s));assert.equal(links.length,5);
for(const link of links){const href=link.match(/href="([^"]+)"/)[1];assert.match(href,/v=20261222-gt-icon/);localFile(href);}
const logos=[...html.matchAll(/<img\b[^>]*class="(?:logo|mini-logo)"[^>]*>/g)].map(m=>m[0]);assert.equal(logos.length,2);for(const img of logos)localFile(img.match(/src="([^"]+)"/)[1]);
assert.ok(html.indexOf('id="appManifest"')<html.indexOf('src="brand.js?'),'Manifest must exist when the synchronous language script runs');
for(const [file,name,language] of [['site.webmanifest','Great Theatre','en'],['site.zh.webmanifest','大把戲','zh-Hant']]){
 const manifest=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(manifest.name,name);assert.equal(manifest.short_name,name);assert.equal(manifest.lang,language);assert.equal(manifest.id,'./');assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.display,'browser');assert.equal(manifest.icons.length,2);
 for(const icon of manifest.icons){localFile(icon.src);assert.equal(icon.purpose,'any');assert.equal(icon.type,'image/png');}
}
function languageCase(languages,language){
 const elements=new Map(),events={};const element=()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v;}});
 const document={title:'',documentElement:{...element(),style:{setProperty(){}}},querySelector(selector){if(!elements.has(selector))elements.set(selector,element());return elements.get(selector);}};
 const navigator={languages,language},context=vm.createContext({document,navigator,window:{addEventListener(k,fn){events[k]=fn;}}});vm.runInContext(fs.readFileSync('brand.js','utf8'),context);return {document,elements,events,navigator};
}
const cases=[{languages:['en-US'],expected:'en'},{languages:['zh-HK'],expected:'zh'},{languages:['zh-Hant','en'],expected:'zh'},{languages:['en','zh-CN'],expected:'en'},{languages:['fr-FR'],expected:'en'},{language:'zh-TW',expected:'zh'}];
for(const item of cases){const r=languageCase(item.languages,item.language),chinese=item.expected==='zh';assert.equal(r.document.title,chinese?'大把戲':'Great Theatre');assert.equal(r.elements.get('#appManifest').attrs.href,(chinese?'site.zh.webmanifest':'site.webmanifest')+'?v=20261222-gt-icon');assert.equal(r.elements.get('meta[name="apple-mobile-web-app-title"]').attrs.content,r.document.title);}
const dynamic=languageCase(['en-US']);dynamic.navigator.languages=['zh-Hant-HK'];dynamic.events.languagechange();assert.equal(dynamic.document.title,'大把戲');assert.match(dynamic.elements.get('#appManifest').attrs.href,/^site\.zh\.webmanifest/);
console.log(JSON.stringify({passed:true,approvedMasterSHA256:hash,pngExports:Object.keys(expected).length,icoSizes:[16,32,48],pageLogoPlacements:logos.length,iconAndManifestLinks:links.length,languageCases:cases.length+1,browserQA:false}));
