import React,{useEffect,useRef,useState} from 'react';
import {useI18n} from './i18n';
import './orderlist.css';

export function ReminderDialog({title,onClose,children,busy=false,className=""}) {
  const {t} = useI18n();
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog className={("orderlist-dialog "+className).trim()} ref={dialog} aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <div className="orderlist-dialog-heading"><h2>{title}</h2><button type="button" className="icon-button" aria-label={t('Close')} disabled={busy} onClick={onClose}>×</button></div>
    {children}
  </dialog>;
}

export function DateChangeCalendar({date,busy,onSave,label,onChoose}) {
  const {t,language} = useI18n();
  const [selected,setSelected] = useState(date);
  const [month,setMonth] = useState(date.slice(0,7));
  const locale = language==='ko' ? 'ko-KR' : 'en-US';
  const [year,number] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year,number-1,1));
  const monthName = new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const dayName = new Intl.DateTimeFormat(locale,{dateStyle:'full',timeZone:'UTC'});
  const weekdays = language==='ko' ? ['일','월','화','수','목','금','토'] : ['Su','Mo','Tu','We','Th','Fr','Sa'];
  const days = new Date(Date.UTC(year,number,0)).getUTCDate();
  const turn = step => {
    setMonth(new Date(Date.UTC(year,number-1+step,1)).toISOString().slice(0,7));
    onChoose?.();
  };
  const chosen=selected.startsWith(month)&&selected!==date;
  return <div className="orderlist-etd-calendar" role="group" aria-label={label}>
    <div className="orderlist-etd-month">
      <button type="button" aria-label={t('Previous month')} onClick={()=>turn(-1)} disabled={busy||month<='2000-01'}>‹</button>
      <strong aria-live="polite">{monthName.format(first)}</strong>
      <button type="button" aria-label={t('Next month')} onClick={()=>turn(1)} disabled={busy||month>='2199-12'}>›</button>
    </div>
    <div className="orderlist-etd-days">
      {weekdays.map(day=><span key={day} aria-hidden="true">{day}</span>)}
      {Array.from({length:first.getUTCDay()},(_,index)=><span key={'blank'+index} aria-hidden="true"/>)}
      {Array.from({length:days},(_,index)=>{
        const day = new Date(Date.UTC(year,number-1,index+1));
        const key = day.toISOString().slice(0,10);
        return <button type="button" key={key} aria-label={dayName.format(day)}
          disabled={busy} aria-pressed={selected===key} onClick={()=>{setSelected(key);onChoose?.();}}>{index+1}</button>;
      })}
    </div>
    <div className="orderlist-etd-submit">
      <span aria-live="polite">{chosen&&<time dateTime={selected}>{selected}</time>}</span>
      <button type="button" className="primary-button" disabled={busy||!chosen}
      onClick={()=>onSave(selected)}>{t('Enter')}</button></div>
  </div>;
}
