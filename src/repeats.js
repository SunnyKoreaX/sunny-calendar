// Calendar dates only: UTC arithmetic avoids daylight-saving shifts.
const DAY=86400000;
export const dateKey=d=>d.toISOString().slice(0,10);
const asDate=k=>new Date(k+'T00:00:00Z');
export function validDate(k){return typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&Number.isFinite(+asDate(k))&&dateKey(asDate(k))===k&&k>='1900-01-01'&&k<='2199-12-31';}
const lastDay=(y,m)=>new Date(Date.UTC(y,m+1,0)).getUTCDate();
const inMonth=(y,m,day)=>dateKey(new Date(Date.UTC(y,m,Math.min(day,lastDay(y,m)))));
export function repeatError(doc){
  const r=doc?.repeat;
  if(!r||!validDate(r.start)||!['once','daily','weekly','monthly','yearly'].includes(r.frequency))return 'Choose a valid start date.';
  if(!Number.isInteger(r.every)||r.every<1||r.every>366)return 'Choose a repeat interval.';
  if(r.frequency==='weekly'&&(!Array.isArray(r.weekdays)||!r.weekdays.length||r.weekdays.some(d=>!Number.isInteger(d)||d<0||d>6)))return 'Choose at least one weekday.';
  if(['monthly','yearly'].includes(r.frequency)&&(!Number.isInteger(r.day)||r.day<1||r.day>31))return 'Choose a day of the month.';
  if(r.frequency==='yearly'&&(!Number.isInteger(r.yearMonth)||r.yearMonth<1||r.yearMonth>12))return 'Choose a month.';
  if(!['never','date','count'].includes(r.endMode))return 'Choose how the repeat ends.';
  if(r.endMode==='date'&&(!validDate(r.end)||r.end<r.start))return 'End date must be on or after start date.';
  if(r.endMode==='count'&&(!Number.isInteger(r.count)||r.count<1||r.count>10000))return 'Choose between 1 and 10000 repeats.';
  return '';
}
export function occursOn(doc,key){
  if(doc.deleted||doc.repeat?.active===false||repeatError(doc)||!validDate(key))return false;
  const r=doc.repeat;if(key<r.start||r.endMode==='date'&&key>r.end)return false;
  const start=asDate(r.start),date=asDate(key),days=Math.round((date-start)/DAY),every=r.every;
  let ordinal=0;
  if(r.frequency==='once'){if(key!==r.start)return false;ordinal=1;}
  if(r.frequency==='daily'){if(days%every)return false;ordinal=days/every+1;}
  if(r.frequency==='weekly'){
    const selected=[...new Set(r.weekdays)].sort(),week=Math.floor((days+start.getUTCDay())/7);
    if(week%every||!selected.includes(date.getUTCDay()))return false;
    ordinal=(week/every)*selected.length-selected.filter(d=>d<start.getUTCDay()).length+selected.filter(d=>d<=date.getUTCDay()).length;
  }
  if(r.frequency==='monthly'){
    const months=(date.getUTCFullYear()-start.getUTCFullYear())*12+date.getUTCMonth()-start.getUTCMonth();
    if(months%every||key!==inMonth(date.getUTCFullYear(),date.getUTCMonth(),r.day))return false;
    ordinal=months/every+1-(inMonth(start.getUTCFullYear(),start.getUTCMonth(),r.day)<r.start?1:0);
  }
  if(r.frequency==='yearly'){
    const years=date.getUTCFullYear()-start.getUTCFullYear();
    if(years%every||key!==inMonth(date.getUTCFullYear(),r.yearMonth-1,r.day))return false;
    ordinal=years/every+1-(inMonth(start.getUTCFullYear(),r.yearMonth-1,r.day)<r.start?1:0);
  }
  return ordinal>0&&(r.endMode!=='count'||ordinal<=r.count);
}
// Track the last applied definition, so ordinary single-task edits survive rerenders.
export const repeatVersion=rule=>JSON.stringify([rule.html,Object.fromEntries(Object.entries(rule.repeat||{}).filter(([key])=>key!=='active').sort(([a],[b])=>a.localeCompare(b)))]);
export function syncDayRepeats(owner,layers,rules,today){
  const changed=rules.filter(rule=>!repeatError(rule)&&owner.repeatVersions?.[rule.id]!==repeatVersion(rule));
  const byId=new Map(changed.map(rule=>[rule.id,rule]));
  if(!byId.size)return null;
  const keep=[],next=[],removed=new Set(),versions={...owner.repeatVersions};let touched=false;
  layers.forEach((html,i)=>{
    const instance=owner.repeatLayers?.[i],rule=typeof instance==='string'?byId.get(instance.split('|')[0]):null;
    if(!rule){keep.push(i);next.push(html);return;}
    touched=true;versions[rule.id]=repeatVersion(rule);
    // Preserve completed/past history when dates change. Pausing never removes copies.
    if(owner.date>=today&&owner.completedLayers?.[i]!==true&&!occursOn({...rule,repeat:{...rule.repeat,active:true}},owner.date)){removed.add(instance);return;}
    keep.push(i);next.push(rule.html);
  });
  if(!touched)return null;
  const result={...owner,layers:next,repeatVersions:versions,html:next.join('<br><br>')};
  for(const [field,fallback] of [['completedLayers',false],['teamLayers',false],['taskColors',null],['repeatLayers',null]])result[field]=keep.map(i=>owner[field]?.[i]??fallback);
  result.repeatSeen=(owner.repeatSeen||[]).filter(key=>!removed.has(key));return result;
}
export function addDayRepeats(owner,layers,rules,key,max=20){
  const seen=new Set(owner.repeatSeen||[]),due=rules.filter(r=>occursOn(r,key)&&!seen.has(r.id+'|'+key));
  if(!due.length)return null;
  const result={...owner,layers:[...layers],completedLayers:layers.map((_,i)=>owner.completedLayers?.[i]===true),teamLayers:layers.map((_,i)=>owner.teamLayers?.[i]===true),taskColors:layers.map((_,i)=>owner.taskColors?.[i]||null),repeatLayers:layers.map((_,i)=>owner.repeatLayers?.[i]||null)};
  for(const rule of due){
    if(result.layers.length>=max)break;
    const instance=rule.id+'|'+key;
    result.repeatVersions={...result.repeatVersions,[rule.id]:repeatVersion(rule)};
    result.layers.push(rule.html);result.completedLayers.push(false);result.teamLayers.push(false);result.taskColors.push(null);result.repeatLayers.push(instance);seen.add(instance);
  }
  if(result.layers.length===layers.length)return null;
  result.repeatSeen=[...seen];result.html=result.layers.join('<br><br>');return result;
}
export function removeDayRepeats(owner,layers,ruleId,today,all=false){
  if(!all&&owner.date<today)return null;
  const removed=new Set(),keep=[];
  layers.forEach((_,i)=>{const key=owner.repeatLayers?.[i];if(key?.startsWith(ruleId+'|')&&(all||owner.completedLayers?.[i]!==true))removed.add(key);else keep.push(i);});
  if(!removed.size)return null;
  const result={...owner,layers:keep.map(i=>layers[i])};
  for(const [field,fallback] of [['completedLayers',false],['teamLayers',false],['taskColors',null],['repeatLayers',null]])result[field]=keep.map(i=>owner[field]?.[i]??fallback);
  result.repeatSeen=(owner.repeatSeen||[]).filter(key=>!removed.has(key));result.html=result.layers.join('<br><br>');return result;
}
