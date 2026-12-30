import React,{useEffect,useMemo,useState} from 'react';
import {useI18n} from './i18n';
import {ReminderDialog,DateChangeCalendar} from './ReminderDialog';

const endpoint = '/local-api/orderlist';
const emptyReminders = new Map();

async function request(action, payload) {
  const response = await fetch(action ? endpoint + '/' + action : endpoint, payload === undefined
    ? {cache:'no-store'}
    : {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
  const content = await response.json();
  if (!response.ok) throw Error(content.error || 'Could not open OrderList settings.');
  return content;
}

export function useOrderList() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [openError, setOpenError] = useState('');
  useEffect(() => {
    let mounted = true;
    request().then(async saved => {
      if (!mounted || !Array.isArray(saved.reminders)) return;
      if (saved.daily) {
        try { saved = await request('startup', {}); }
        catch { saved = {...saved,error:'Could not refresh the OrderList.'}; }
      }
      if (mounted) setState(saved);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  async function action(name, payload = {}) {
    setBusy(true);
    setDetailError('');
    if (name === 'open' || name === 'choose') setOpenError('');
    try {
      if (name === 'choose') {
        const chosen = await request('choose', {});
        if (chosen.cancelled) return;
        setState(await request('link', {path:chosen.path}));
      } else if (name === 'open') {
        await request('open', {});
      } else {
        setState(await request(name, payload));
      }
      return true;
    } catch (error) {
      if (name === 'open') setOpenError(error.message === 'The linked OrderList could not be found.' ? error.message : 'Could not open the linked OrderList in Excel.');
      else if (name === 'shipped') setDetailError('Could not save the Shipped mark. Try again.');
      else if (name === 'change-etd') setDetailError(error.message === 'Could not open OrderList settings.' ? 'Could not save the ETD change. Try again.' : error.message);
      else setState(previous => ({...previous,error:'Could not refresh the OrderList.'}));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const reminders = state?.reminders;
  const byDate = useMemo(() => {
    if (!reminders) return emptyReminders;
    const dates = new Map();
    for (const reminder of reminders) {
      if (!dates.has(reminder.date)) dates.set(reminder.date, []);
      dates.get(reminder.date).push(reminder);
    }
    return dates;
  }, [reminders]);
  return {state, busy, action, byDate, detailError, openError, clearDetailError:()=>setDetailError('')};
}

export function OrderListBadge({orderList,onOpen,today}) {
  const {t} = useI18n();
  const {state,busy,action} = orderList;
  if (!state?.file) return null;
  const updated = state.lastSuccess?.startsWith(today);
  const label = state.error ? 'OrderList · Check file' : updated ? 'OrderList ✓ Updated today' : 'OrderList';
  return <div className="orderlist-shortcut">
    <button type="button" className="orderlist-badge orderlist-quick-open" title={state.file} aria-label={t('Open OrderList')} disabled={busy}
      onClick={async()=>{if (!await action('open')) onOpen();}}>
      <svg viewBox="0 0 20 20" className="icon" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="3"/><path d="M2 8h16M2 13h16M8 8v10"/></svg>
      <span>{t('Open OrderList')}</span>
    </button>
    <button type="button" className={'orderlist-badge orderlist-status '+(state.error?'warning':updated?'current':'')}
      title={t(label)} aria-label={t(label)} onClick={onOpen}>
      <span>{t(state.error?'Check file':updated?'Updated today':'OrderList')}</span>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
    </button>
  </div>;
}

export function OrderListSettings({orderList,onClose}) {
  const {t,language} = useI18n();
  const {state,busy,action,openError} = orderList;
  const last = state.lastSuccess && new Intl.DateTimeFormat(language==='ko'?'ko-KR':'en-US',{
    dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'
  }).format(new Date(state.lastSuccess));
  const invalidBalance = state.error?.match(/^Check the remaining quantity in column U, row (\d+)\.$/);
  return <ReminderDialog title={t('OrderList')} onClose={onClose}>
    <p>{t('Choose a saved Excel workbook. Sunny Calendar reads it without editing it.')}</p>
    <div className="orderlist-file-actions">
      <button type="button" className="outline-button" onClick={()=>action('choose')} disabled={busy}>{t('Choose OrderList')}</button>
      {state.file&&<button type="button" className="outline-button" onClick={()=>action('open')} disabled={busy}>{t('Open OrderList')}</button>}
    </div>
    {openError&&<p role="alert" className="orderlist-error">{t(openError)}</p>}
    {state.file&&<>
      <strong className="orderlist-filename">{state.file}</strong>
      <label className="orderlist-switch"><input type="checkbox" checked={state.daily} disabled={busy}
        onChange={event=>action('settings',{daily:event.target.checked})}/>{t('Refresh once a day when opened')}</label>
      {last&&<p>{t('Last successful refresh')} · {last}</p>}
      <p>{t('Shipping reminders')} · {state.reminders.length}</p>
      {state.skipped>0&&<p>{t('Open rows without a usable ETD')} · {state.skipped}</p>}
    </>}
    {state.error&&<p role="alert" className="orderlist-error">{invalidBalance ? t('Check the remaining quantity in column U, row')+' '+invalidBalance[1]+'.' : t(state.error)}</p>}
    <div className="orderlist-actions">
      {state.file&&<button type="button" className="primary-button" onClick={()=>action('refresh')} disabled={busy}>{t(busy?'Reading OrderList…':'Refresh now')}</button>}
      <button type="button" className="outline-button" onClick={onClose}>{t('Done')}</button>
    </div>
  </ReminderDialog>;
}

export function OrderListCards({reminders,onOpen,compact=false}) {
  const {t} = useI18n();
  if (!reminders?.length) return null;
  const first = reminders[0];
  const differentStatus = compact && reminders.find(row => Boolean(row.shipped) !== Boolean(first.shipped));
  const shown = compact ? (differentStatus ? [first,differentStatus] : [first]) : reminders;
  return <div className={'orderlist-cards'+(compact?' compact':'')}>
    {shown.map((reminder,index)=><button type="button" className={'orderlist-task'+(reminder.shipped?' is-shipped':'')} key={reminder.id}
      title={reminder.shipped ? reminder.company+' · '+t('Shipped') : reminder.company}
      aria-label={reminder.shipped ? reminder.title+' · '+t('Shipped') : undefined}
      onClick={()=>onOpen(compact?reminders:[reminder])}>
      <span>{reminder.title}</span>{index===shown.length-1&&shown.length<reminders.length&&<small>+{reminders.length-shown.length}</small>}
    </button>)}
  </div>;
}

export function OrderListDetails({selection,orderList,onClose,onMoved}) {
  const {t} = useI18n();
  const {byDate,busy,action,detailError,clearDetailError} = orderList;
  const [editing,setEditing] = useState(null);
  const reminders = selection.map(item=>byDate.get(item.date)?.find(current=>current.id===item.id)).filter(Boolean);
  const close = () => { clearDetailError(); onClose(); };
  async function saveNewDate(row,newDate) {
    if (await action('change-etd',{id:row.id,date:row.date,newDate})) {
      close();
      onMoved(newDate);
    }
  }
  return <ReminderDialog title={t('Shipping reminders')} onClose={close}>
    <p>{t('Update ETDs and remaining quantities in Excel, then refresh the OrderList.')}</p>
    {detailError&&<p role="alert" className="orderlist-error">{t(detailError)}</p>}
    {!reminders.length&&<p>{t('This shipping reminder is no longer on the calendar.')}</p>}
    <ul className="orderlist-dates">{reminders.map(row=><li key={row.id}><strong>{row.title}</strong>
      <span>{row.company}</span><span>{t(row.sourceDate?'Calendar ETD':'Earliest ETD')} · {row.date}</span>
      {row.sourceDate&&<span>{t('OrderList ETD')} · {row.sourceDate}</span>}
      {row.dates.length>1&&<span>{t('Other open ETDs')} · {row.dates.slice(1).join(', ')}</span>}
      <div className="orderlist-reminder-actions">
        <label className="orderlist-shipped">
          <input type="checkbox" checked={Boolean(row.shipped)} disabled={busy}
            aria-label={t('Shipped')+' · '+row.title}
            onChange={event=>action('shipped',{id:row.id,date:row.date,shipped:event.target.checked})}/>
          {t('Shipped')}
        </label>
        <label className="orderlist-shipped">
          <input type="checkbox" checked={editing===row.id} disabled={busy}
            aria-label={t('Change ETD')+' · '+row.title}
            onChange={event=>{clearDetailError();setEditing(event.target.checked?row.id:null);}}/>
          {t('Change ETD')}
        </label>
      </div>
      {editing===row.id&&<DateChangeCalendar label={t('Choose new ETD')} date={row.date} busy={busy} onChoose={clearDetailError} onSave={newDate=>saveNewDate(row,newDate)}/>}
    </li>)}</ul>
  </ReminderDialog>;
}
