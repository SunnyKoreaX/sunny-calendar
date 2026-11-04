// Match the main calendar's Sunday-to-Saturday rows, using date-only arithmetic.
export function taskWeekDates(today){
  const date=new Date(today+'T00:00:00Z');
  const first=+date-date.getUTCDay()*86400000;
  return Array.from({length:7},(_,i)=>new Date(first+i*86400000).toISOString().slice(0,10));
}
