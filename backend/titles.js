export const ENGLISH_NODE_FIELD='english:content(country:US,language:en){title}';
export function englishTitleValue(value){if(typeof value!=='string')return null;const title=value.trim();if(!title||title.length>400)return null;const letters=[...title].filter(c=>/\p{L}/u.test(c));return letters.length?letters.every(c=>/\p{Script=Latin}/u.test(c))?title:null:/[0-9]/.test(title)?title:null;}
export function englishTitleFields(value,source='JustWatch English title'){const title=englishTitleValue(value);return {englishTitle:title,englishTitleStatus:title?'ready':'missing',englishTitleSource:title?source:null};}
export function searchLanguages(q){
 for(const [pattern,language] of [[/\p{Script=Thai}/u,'th'],[/[\p{Script=Hiragana}\p{Script=Katakana}]/u,'ja'],[/\p{Script=Hangul}/u,'ko'],[/\p{Script=Arabic}/u,'ar'],[/\p{Script=Cyrillic}/u,'ru'],[/\p{Script=Devanagari}/u,'hi'],[/\p{Script=Hebrew}/u,'he'],[/\p{Script=Greek}/u,'el']])if(pattern.test(q))return [language,'en'];
 return /\p{Script=Han}/u.test(q)?['zh','ja','en']:['en','zh'];
}
export function validateEnglishTitleIds(ids){if(!Array.isArray(ids)||!ids.length||ids.length>8||new Set(ids).size!==ids.length||ids.some(id=>!/^(?:tm|ts)\d{1,15}$/.test(id)))throw Error('每批可核對 1 至 8 個作品 ID');}
export async function fetchEnglishTitles(ids,fetcher=fetch){
 validateEnglishTitleIds(ids);const variables=Object.fromEntries(ids.map((id,i)=>['i'+i,id]));const query=`query EnglishTitles(${ids.map((_,i)=>'$i'+i+':ID!').join(',')}){${ids.map((_,i)=>`e${i}:node(id:$i${i}){id ... on Movie{${ENGLISH_NODE_FIELD}} ... on Show{${ENGLISH_NODE_FIELD}}}`).join('\n')}}`;
 const response=await fetcher('https://apis.justwatch.com/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(18000)});if(!response.ok)throw Error('英文片名來源暫時無法連線');const data=await response.json();if(!data.data)throw Error('未能核對英文片名');
 return {items:ids.map((id,i)=>{const key='e'+i,node=data.data[key],failed=node?.id!==id||data.errors?.some(e=>!e.path||e.path.includes(key));return {id,...englishTitleFields(failed?null:node.english?.title),...(failed?{englishTitleStatus:'failed'}:{})};}),checkedAt:new Date().toISOString()};
}
