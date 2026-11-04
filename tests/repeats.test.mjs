import test from 'node:test';
import assert from 'node:assert/strict';
import {occursOn,repeatError,addDayRepeats,removeDayRepeats,syncDayRepeats} from '../src/repeats.js';
const rule=(changes={})=>({id:'memo:repeat-sample',kind:'repeat',html:'<p>XYZ SAMPLE</p>',repeat:{start:'2026-11-03',end:'2026-11-30',frequency:'daily',every:1,weekdays:[1,3,5],day:31,yearMonth:2,endMode:'never',count:3,active:true,...changes}});
test('daily intervals, inclusive end dates, and count limits',()=>{
 const r=rule({every:2,endMode:'count',count:3});
 for(const [date,expected] of [['2026-11-02',false],['2026-11-03',true],['2026-11-04',false],['2026-11-07',true],['2026-11-09',false]])assert.equal(occursOn(r,date),expected,date);
 const until=rule({endMode:'date',end:'2026-11-05'});assert.ok(occursOn(until,'2026-11-05'));assert.equal(occursOn(until,'2026-11-06'),false);
});
test('weekly intervals count the partial first week correctly',()=>{
 const r=rule({frequency:'weekly',every:2,endMode:'count',count:3});
 assert.equal(occursOn(r,'2026-11-02'),false);
 assert.ok(occursOn(r,'2026-11-04'));assert.ok(occursOn(r,'2026-11-06'));
 assert.equal(occursOn(r,'2026-11-09'),false);assert.ok(occursOn(r,'2026-11-16'));
 assert.equal(occursOn(r,'2026-11-18'),false);
});
test('monthly day 31 clamps to February, then returns to March 31',()=>{
 const r=rule({frequency:'monthly',start:'2027-01-31',endMode:'count',count:3});
 assert.ok(occursOn(r,'2027-01-31'));assert.ok(occursOn(r,'2027-02-28'));assert.ok(occursOn(r,'2027-03-31'));assert.equal(occursOn(r,'2027-04-30'),false);
});
test('monthly counts skip a requested day before the start date',()=>{
 const r=rule({frequency:'monthly',start:'2026-11-20',day:15,endMode:'count',count:1});
 assert.equal(occursOn(r,'2026-11-15'),false);assert.ok(occursOn(r,'2026-12-15'));assert.equal(occursOn(r,'2027-01-15'),false);
});
test('yearly leap-day tasks clamp and respect year intervals',()=>{
 const r=rule({frequency:'yearly',start:'2024-02-29',day:29,yearMonth:2,every:2,endMode:'count',count:3});
 assert.ok(occursOn(r,'2024-02-29'));assert.equal(occursOn(r,'2025-02-28'),false);assert.ok(occursOn(r,'2026-02-28'));assert.ok(occursOn(r,'2028-02-29'));assert.equal(occursOn(r,'2030-02-28'),false);
});
test('one-time, stopped and invalid repeats do not generate unexpected dates',()=>{
 assert.ok(occursOn(rule({frequency:'once'}),'2026-11-03'));assert.equal(occursOn(rule({frequency:'once'}),'2026-11-04'),false);
 assert.equal(occursOn(rule({active:false}),'2026-11-03'),false);
 assert.ok(repeatError(rule({start:'2026-02-30'})));assert.ok(repeatError(rule({frequency:'weekly',weekdays:[]})));assert.ok(repeatError(rule({endMode:'date',end:'2026-10-01'})));
});
test('materialization preserves manual tasks and never duplicates after reopen or task deletion',()=>{
 const owner={id:'work:2026-11-03',kind:'day',date:'2026-11-03',html:'Manual',completedLayers:[true],teamLayers:[true],taskColors:['#123456']};
 const added=addDayRepeats(owner,['Manual'],[rule()],'2026-11-03');
 assert.deepEqual(added.layers,['Manual',rule().html]);assert.deepEqual(added.completedLayers,[true,false]);assert.deepEqual(added.teamLayers,[true,false]);assert.equal(added.taskColors[0],'#123456');
 assert.equal(addDayRepeats(added,added.layers,[rule()],'2026-11-03'),null);
 const deleted={...added,layers:['Manual'],repeatLayers:[null]};
 assert.equal(addDayRepeats(deleted,deleted.layers,[rule()],'2026-11-03'),null);
});
test('a full day defers new repeats instead of overwriting or falsely marking them seen',()=>{
 assert.equal(addDayRepeats({repeatSeen:[]},Array(20).fill('Manual'),[rule()],'2026-11-03'),null);
 const later=addDayRepeats({repeatSeen:[]},Array(19).fill('Manual'),[rule()],'2026-11-03');assert.equal(later.layers.length,20);assert.equal(later.repeatSeen.length,1);
});
test('series deletion removes only its own layers and preserves other statuses',()=>{
 const owner={date:'2026-11-03',layers:['Manual','Repeat','Other repeat'],completedLayers:[true,true,false],teamLayers:[true,false,false],taskColors:['#123456',null,null],repeatLayers:[null,'memo:repeat-sample|2026-11-03','memo:other|2026-11-03'],repeatSeen:['memo:repeat-sample|2026-11-03','memo:other|2026-11-03']};
 const removed=removeDayRepeats(owner,owner.layers,'memo:repeat-sample','2026-11-03',true);
 assert.deepEqual(removed.layers,['Manual','Other repeat']);assert.deepEqual(removed.completedLayers,[true,false]);assert.deepEqual(removed.teamLayers,[true,false]);assert.deepEqual(removed.repeatSeen,['memo:other|2026-11-03']);
});

test('editing a definition updates linked copies while keeping manual tasks and checkmarks',()=>{
 const original=rule();
 const added=addDayRepeats({date:'2026-11-04',completedLayers:[true],teamLayers:[true]},['Manual'],[original],'2026-11-04');
 added.completedLayers[1]=true;
 const edited={...original,html:'Updated repeat'};
 const synced=syncDayRepeats(added,added.layers,[edited],'2026-11-03');
 assert.deepEqual(synced.layers,['Manual','Updated repeat']);
 assert.deepEqual(synced.completedLayers,[true,true]);assert.deepEqual(synced.teamLayers,[true,false]);
 assert.equal(syncDayRepeats(synced,synced.layers,[edited],'2026-11-03'),null);
 assert.equal(addDayRepeats(synced,synced.layers,[edited],'2026-11-04'),null);
});

test('individual edits and occurrence deletions survive reopen and stop/resume',()=>{
 const original=rule(),added=addDayRepeats({date:'2026-11-04'},[],[original],'2026-11-04');
 added.layers[0]='My one-off details';
 assert.equal(syncDayRepeats(added,added.layers,[original],'2026-11-03'),null);
 assert.equal(syncDayRepeats(added,added.layers,[rule({active:false})],'2026-11-03'),null);
 const deleted={...added,layers:[],repeatLayers:[]};
 assert.equal(syncDayRepeats(deleted,[],[{...original,html:'Changed'}],'2026-11-03'),null);
 assert.equal(addDayRepeats(deleted,[],[{...original,html:'Changed'}],'2026-11-04'),null);
});

test('date edits remove obsolete unfinished future copies and allow new dates without duplicates',()=>{
 const original=rule(),added=addDayRepeats({date:'2026-11-04'},['Manual'],[original],'2026-11-04');
 const changed=rule({frequency:'weekly',weekdays:[4]});
 const synced=syncDayRepeats(added,added.layers,[changed],'2026-11-03');
 assert.deepEqual(synced.layers,['Manual']);assert.deepEqual(synced.repeatSeen,[]);
 assert.equal(addDayRepeats(synced,synced.layers,[changed],'2026-11-04'),null);
 const thursday=addDayRepeats({date:'2026-11-05'},[],[changed],'2026-11-05');
 assert.equal(thursday.layers.length,1);
 const reverted=addDayRepeats(synced,synced.layers,[original],'2026-11-04');
 assert.equal(reverted.layers.length,2);
});

test('date edits preserve completed and past history and repair legacy stale copies',()=>{
 const original=rule(),future=addDayRepeats({date:'2026-11-04'},[],[original],'2026-11-04');
 const changed={...rule({frequency:'weekly',weekdays:[4]}),html:'New text'};
 future.completedLayers[0]=true;delete future.repeatVersions;
 const synced=syncDayRepeats(future,future.layers,[changed],'2026-11-03');
 assert.deepEqual(synced.layers,['New text']);assert.deepEqual(synced.completedLayers,[true]);
 const past={...future,date:'2026-11-02',completedLayers:[false],repeatLayers:['memo:repeat-sample|2026-11-02']};
 assert.equal(syncDayRepeats(past,past.layers,[changed],'2026-11-03').layers.length,1);
});
