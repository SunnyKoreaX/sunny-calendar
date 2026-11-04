import test from 'node:test';
import assert from 'node:assert/strict';
import {taskWeekDates} from '../src/task-week.js';
test('this week includes Sunday through Saturday around today',()=>{
 assert.deepEqual(taskWeekDates('2026-11-03'),['2026-11-01','2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-07']);
 assert.deepEqual(taskWeekDates('2026-11-01'),taskWeekDates('2026-11-07'));
});
test('week date lists cross months and years without losing dates',()=>{
 const dates=taskWeekDates('2027-01-01');assert.equal(dates[0],'2026-12-27');assert.equal(dates.at(-1),'2027-01-02');assert.equal(new Set(dates).size,7);
 assert.equal(taskWeekDates('2026-03-01')[0],'2026-03-01');
});
