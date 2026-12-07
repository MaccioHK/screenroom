import {validateAvailability,normalizeCountryOffers} from './discovery.js';

export function validateSeasonParams(id,seasonId,countries){
 if(!/^ts\d{1,15}$/.test(id))throw Error('逐季查詢需要有效的劇集 ID');
 if(seasonId!==undefined&&!/^tss\d{1,15}$/.test(seasonId))throw Error('無效的季度 ID');
 if(countries!==undefined)validateAvailability(id,countries);
}
async function seasonSourceJSON(payload,fetcher){
 const response=await fetcher('https://apis.justwatch.com/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw Error('季度資料來源暫時無法連線');
 return response.json();
}
export async function fetchSeasons(id,fetcher=fetch){
 validateSeasonParams(id);
 const body=await seasonSourceJSON({query:`query Seasons($id:ID!){node(id:$id){id ... on Show{totalSeasonCount seasons{id content(country:US,language:en){title seasonNumber originalReleaseYear}}}}}`,variables:{id}},fetcher),node=body.data?.node;
 if(node?.id!==id||!Array.isArray(node.seasons)||body.errors?.some(e=>!e.path||e.path.length<2))throw Error('未能核對劇集季度資料，請重試');
 const seenIds=new Set(),seenNumbers=new Set(),seasons=[];let partial=!!body.errors?.length;
 for(const raw of node.seasons){
  const c=raw?.content;
  if(!/^tss\d{1,15}$/.test(raw?.id)||!Number.isInteger(c?.seasonNumber)||c.seasonNumber<0||seenIds.has(raw.id)||seenNumbers.has(c.seasonNumber)){partial=true;continue;}
  seenIds.add(raw.id);seenNumbers.add(c.seasonNumber);
  seasons.push({id:raw.id,number:c.seasonNumber,year:Number.isInteger(c.originalReleaseYear)?c.originalReleaseYear:null,englishTitle:typeof c.title==='string'?c.title:null});
 }
 const total=Number.isInteger(node.totalSeasonCount)?node.totalSeasonCount:null;
 if(total!==null&&total>seasons.filter(s=>s.number>0).length)partial=true;
 return {id,queriedAt:new Date().toISOString(),source:'JustWatch',totalSeasonCount:total,seasons:seasons.sort((a,b)=>a.number-b.number),partial};
}
export function seasonAvailabilityQuery(id,seasonId,countries){
 validateSeasonParams(id,seasonId,countries);
 return {query:`query SeasonAvailability($season:ID!){
  node(id:$season){
   id
   ... on Season{
    show{id}
    ${countries.map(c=>`c_${c}:offers(country:${c},platform:WEB){standardWebURL monetizationType package{clearName shortName}}`).join('\n')}
   }
  }
 }`,variables:{season:seasonId}};
}
export async function fetchSeasonAvailability(id,seasonId,countries,fetcher=fetch){
 const body=await seasonSourceJSON(seasonAvailabilityQuery(id,seasonId,countries),fetcher),node=body.data?.node;
 if(node?.id!==seasonId||node.show?.id!==id)throw Error('季度與劇集 ID 未能核對，未採用觀看資料');
 const globalError=body.errors?.some(e=>!e.path||e.path.length<2||e.path.includes('show'));
 return {id:seasonId,showId:id,source:'JustWatch',queriedAt:new Date().toISOString(),requestedCountries:countries,results:countries.map(country=>{
  const key='c_'+country,failed=globalError||body.errors?.some(e=>e.path?.includes(key))||!Array.isArray(node[key]);
  if(failed)return {country,status:'failed',offers:[]};
  const offers=normalizeCountryOffers(node[key]);return {country,status:offers.length?'listed':'not_listed',offers};
 })};
}
