import React,{useState} from 'react';
import {useI18n} from './i18n';
import {ReminderDialog,DateChangeCalendar} from './ReminderDialog';
import {layerDocument} from './task-layers';

export function TaskPreview({owner,index,dateLabel,TaskCheck,onComplete,onClose,onEdit,onMove}){
  const {t}=useI18n();
  const [choosing,setChoosing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const task=layerDocument(owner,index);
  const repeating=Boolean(owner.repeatLayers?.[index]);
  async function submit(date){
    if(busy)return;
    setError('');
    setBusy(true);
    try{await onMove(owner,index,date);}
    catch(err){setError(err.message);setBusy(false);}
  }
  return <ReminderDialog title={t('Task')+' '+(index+1)} className="task-preview" onClose={onClose} busy={busy}>
    <div className="task-preview-meta">
      <time dateTime={owner.date}>{dateLabel}</time>
      <TaskCheck doc={owner} index={index} onChange={onComplete} enabled={!busy} showLabel/>
    </div>
    {task.teamDraft&&<small className="task-preview-team">++ {t('Team draft — local only')}</small>}
    <div className="task-preview-body task-status-text" style={{'--task-text-color':task.textColor}}
      dangerouslySetInnerHTML={{__html:task.html}}/>
    <div className="orderlist-reminder-actions">
      <button type="button" className="orderlist-shipped task-preview-edit" disabled={busy} onClick={onEdit}>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 13 10-10a2.8 2.8 0 0 1 4 4L7 17l-5 1zM11 5l4 4"/>
        </svg>{t('Edit')}
      </button>
      <label className="orderlist-shipped">
        <input type="checkbox" checked={choosing} disabled={busy}
          onChange={e=>{setChoosing(e.target.checked);setError('');}}/>
        {t('Change date')}
      </label>
    </div>
    {choosing&&<>
      {repeating&&<p className="task-preview-hint">{t('Only this task will move. The repeat schedule stays the same.')}</p>}
      <DateChangeCalendar date={owner.date} label={t('Change date')} busy={busy} onChoose={()=>setError('')} onSave={submit}/>
      {busy&&<small role="status">{t('Saving…')}</small>}
      {error&&<p role="alert" className="orderlist-error">{t(error)}</p>}
    </>}
  </ReminderDialog>;
}
