import {chronologicalSeries} from './series-model.js?v=20261205-watch-order';

// Editorial guidance is keyed to verified identities, never to a search string.
const TERMINATOR_FILMS = [
 ['Q162255','The Terminator',1984],
 ['Q170564','Terminator 2: Judgment Day',1991],
 ['Q29054009','Terminator 3: Rise of the Machines',2003],
 ['Q191543','Terminator Salvation',2009],
 ['Q15140437','Terminator Genisys',2015],
 ['Q39072454','Terminator: Dark Fate',2019]
];
const TERMINATOR_SOURCES = [
 {label:'Space.com · 電影上映次序',url:'https://www.space.com/the-terminator-movies-in-order'},
 {label:'GamesRadar+ · 時間線分支（內含劇透）',url:'https://www.gamesradar.com/terminator-timeline-explained/'}
];
const usableYear=f=>Number.isInteger(f.year)&&f.year>0;
export function buildWatchGuide(root,items){
 if(!items.length)return null;
 const members=new Map(items.map(f=>[f.seriesMemberId,f]));
 if(['Q620588','Q98063049'].includes(root?.id)){
  const steps=TERMINATOR_FILMS.map(([memberId,englishTitle,year],i)=>({memberId,englishTitle,year,number:i+1,film:members.get(memberId)||null}));
  const mainIds=new Set(steps.map(s=>s.memberId));
  return {kind:'terminator',heading:'觀看次序 · 初次看建議按電影上映次序',
   note:'以下六部按上映先後編號。T2 之後有不同故事分支，唔係一條連續時間線。',
   steps,extras:chronologicalSeries(items.filter(f=>!mainIds.has(f.seriesMemberId))),incomplete:steps.some(s=>!s.film),
   branches:[
    {label:'T3／Salvation 分支',ids:['Q162255','Q170564','Q29054009','Q191543'],note:'由頭兩部接續到 T3，再看 Salvation。'},
    {label:'Dark Fate 分支',ids:['Q162255','Q170564','Q39072454'],note:'直接接續 T2，略過 T3、Salvation 及 Genisys 的事件。'},
    {label:'Genisys 重啟分支',ids:['Q15140437'],note:'改寫既有事件；建議熟悉頭兩部後再看。'}
   ],sources:TERMINATOR_SOURCES};
 }
 const dated=chronologicalSeries(items.filter(usableYear));
 const years=new Map();for(const f of dated)years.set(f.year,(years.get(f.year)||0)+1);
 return {kind:'release',heading:root?.kind==='companion-works'?'參考觀看次序 · 上映次序':'觀看次序 · 建議由上映／首播次序開始',
  note:root?.kind==='companion-works'?'姊妹作沒有必須先後；以下只列上映先後，並非續集順序。':'按已載入作品的上映／首播年份編排，並非已核實的故事時間線；劇集由第一季開始。',
  steps:dated.map((film,i)=>({memberId:film.seriesMemberId,englishTitle:film.englishTitle||null,year:film.year,number:i+1,film,sameYear:years.get(film.year)>1})),
  extras:items.filter(f=>!usableYear(f)),incomplete:false,branches:[],
  sources:root?.sourceUrl?[{label:'作品及系列來源',url:root.sourceUrl}]:[]};
}
