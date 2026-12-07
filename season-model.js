export const detailAvailabilityKey=(id,seasonId=null)=>seasonId?id+'|'+seasonId:id;
export const seasonLabel=s=>s.number===0?'特別篇／Specials':`第 ${s.number} 季／Season ${s.number}`;
export function validateSeasonList(data,id){
 if(data?.id!==id||!Array.isArray(data.seasons))throw Error('季度資料未能核對，請重試');
 const ids=new Set(),numbers=new Set();
 for(const s of data.seasons){if(!/^tss\d{1,15}$/.test(s?.id)||!Number.isInteger(s.number)||s.number<0||ids.has(s.id)||numbers.has(s.number))throw Error('季度 ID 或季數資料未能核對');ids.add(s.id);numbers.add(s.number);}
 return data;
}
const officialDomains={Netflix:['netflix.com'],'Disney+':['disneyplus.com'],'Prime Video':['primevideo.com','amazon.com','amazon.co.uk','amazon.co.jp','amazon.de','amazon.fr','amazon.it','amazon.es','amazon.com.au','amazon.ca'],'HBO Max':['hbomax.com','max.com']};
export function officialVerificationLinks(results,provider='all'){
 const links=new Map();
 for(const row of results||[])for(const o of row.offers||[]){
  if(provider!=='all'&&o.provider!==provider)continue;
  const domains=officialDomains[o.provider];if(!domains||!o.url)continue;
  let u;try{u=new URL(o.url);}catch{continue;}
  if(u.protocol!=='https:'||u.username||u.password||!domains.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))continue;
  // One representative show/episode entry, never evidence for the selected season.
  let link=links.get(o.provider);if(!link){link={provider:o.provider,url:u.href,countries:[],kind:'show-entry'};links.set(o.provider,link);}
  if(!link.countries.includes(row.country))link.countries.push(row.country);
 }
 if((provider==='all'||provider==='HBO Max')&&!links.has('HBO Max'))links.set('HBO Max',{provider:'HBO Max',url:'https://www.hbomax.com/',countries:[],kind:'homepage'});
 return [...links.values()];
}
