import {matchesProvider,providerFamily} from './provider-model.js?v=20261216-apple-tv';
export const KIND_LABELS={subscription:'訂閱',free:'免費',ads:'免費・含廣告',rent:'租借',buy:'購買'};
export function countryBatches(countries,size=12){const unique=[...new Set(countries)];return Array.from({length:Math.ceil(unique.length/size)},(_,i)=>unique.slice(i*size,(i+1)*size));}
export function availabilityGroups(results,provider='all',mode='subscription'){
 const groups=new Map();const allowed=mode==='all'?['subscription','free','ads','rent','buy']:['subscription','free','ads'];
 for(const result of results){if(result.status!=='listed')continue;for(const offer of result.offers){if(!matchesProvider(offer,provider)||!allowed.includes(offer.kind))continue;const key=offer.provider+'|'+offer.kind;if(!groups.has(key))groups.set(key,{provider:offer.provider,kind:offer.kind,countries:[]});const group=groups.get(key);let country=group.countries.find(c=>c.country===result.country);if(!country){country={country:result.country,offers:[]};group.countries.push(country);}if(!country.offers.some(o=>o.url===offer.url&&o.packageName===offer.packageName))country.offers.push(offer);}}
 const priority={'Netflix':0,'Disney+':1,'Prime Video':2,'HBO Max':3,'Apple TV':4};return [...groups.values()].sort((a,b)=>(priority[providerFamily(a.provider)]??5)-(priority[providerFamily(b.provider)]??5)||a.provider.localeCompare(b.provider)||allowed.indexOf(a.kind)-allowed.indexOf(b.kind));
}
export function coverageSummary(countries,results){const data=new Map(results.map(r=>[r.country,r]));let checked=0,failed=0;for(const c of countries){const r=data.get(c);if(r?.status==='failed')failed++;else if(r)checked++;}return {total:countries.length,checked,failed,pending:countries.length-checked-failed};}
export async function scanAvailability({id,countries,request,signal,onUpdate=()=>{},concurrency=3}){
 const batches=countryBatches(countries);let index=0;const results=new Map();
 async function worker(){while(index<batches.length){if(signal?.aborted)return;const batch=batches[index++];let response;try{response=await request(id,batch,signal);if(response.id!==id)throw Error('作品 ID 不一致');}catch(error){if(signal?.aborted||error.name==='AbortError')return;response={results:[]};}if(signal?.aborted)return;for(const country of batch){const raw=response.results?.find(r=>r.country===country);results.set(country,raw&&['listed','not_listed','failed'].includes(raw.status)&&Array.isArray(raw.offers)?raw:{country,status:'failed',offers:[]});}onUpdate([...results.values()]);}}
 await Promise.all(Array.from({length:Math.min(concurrency,batches.length)},worker));return [...results.values()];
}
