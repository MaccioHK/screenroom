import {PROVIDER_OPTIONS} from '../provider-model.js';
import {detailAvailabilityKey,seasonLabel,validateSeasonList,officialVerificationLinks} from '../season-model.js';
import {buildWatchGuide} from '../watch-order.js';
import fs from 'node:fs';import vm from 'node:vm';
import {GENRES,matchesGenre,primaryRating} from '../filters.js';import {shuffle,interleave,escapeHTML} from '../catalog.js';import {mergeSeriesMembers,chronologicalSeries,seriesCounts} from '../series-model.js';
export const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
export const flush=async()=>{for(let i=0;i<5;i++)await new Promise(setImmediate);};
export function createApp({request=async()=>({items:[],trending:[],candidates:[],referenceMarkets:[]}),initialLibrary={},clipboard=null}={}){
 const nodes=new Map(),handlers={},storage=new Map([['screenroom-v2',JSON.stringify(initialLibrary)]]);
 const element=()=>({innerHTML:'',textContent:'',hidden:false,value:'',open:false,dataset:{},style:{},classList:{toggle(){},add(){},remove(){},contains(){return false}},addEventListener(){},setAttribute(){},querySelector(){return null},showModal(){this.open=true},close(){this.open=false}});
 const document={querySelector:s=>{if(!nodes.has(s))nodes.set(s,element());return nodes.get(s)},querySelectorAll:()=>[],addEventListener:(event,fn)=>{handlers[event]=fn}};document.querySelector('#sort').value='default';
 const context=vm.createContext({document,console,Intl,URLSearchParams,AbortController,navigator:{clipboard},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);t.unref();return t},clearTimeout,GENRES,matchesGenre,primaryRating,shuffle,interleave,esc:escapeHTML,legacy:[],mergeSeriesMembers,chronologicalSeries,seriesCounts,buildWatchGuide,detailAvailabilityKey,seasonLabel,validateSeasonList,officialVerificationLinks,PROVIDER_OPTIONS,requestJSON:request});
 vm.runInContext(fs.readFileSync(new URL('../app.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace(/startApp\(\);\s*$/,''),context);
 return {context,nodes,handlers,run:(code,bindings={})=>{Object.assign(context,bindings);return vm.runInContext(code,context)},value:code=>{const s=vm.runInContext('JSON.stringify('+code+')',context);return s===undefined?undefined:JSON.parse(s)},html:selector=>document.querySelector(selector).innerHTML,search:q=>{context.nextQuery=q;return vm.runInContext("query=nextQuery;view='all';loadCatalog()",context)},click:({id='',dataset={}})=>handlers.click({target:{closest:()=>({id,dataset,classList:{contains(){return false}}})}})};
}
