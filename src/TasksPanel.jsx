import {PERSONAL_PENDING_COLOR,COMPLETED_COLOR} from './task-colors';
import {useI18n} from './i18n';
import React,{useState} from 'react';
import {taskLayers,isTaskComplete,isTeamTask,MAX_TASKS,PREVIEW_TASKS} from './task-layers';
import {plainText} from './local-store';
import {OrderListCards} from './OrderList';

export function TasksPanel({doc,weekDocs=[],orderListDates,onOrderListDetails,ready,today,tomorrow,onDate,onClose,onOpen,onAdd,onComplete,onDelete,TaskCheck}){
  const {t,language}=useI18n();
  const [view,setView]=useState('day');
  const weekly=view==='week';
  const layers=taskLayers(doc);
  const groups=(weekly?weekDocs:[doc]).map(owner=>({owner,layers:taskLayers(owner),reminders:orderListDates?.get(owner.date)||[]})).filter(group=>group.layers.length||group.reminders.length);
  const total=groups.reduce((n,group)=>n+group.layers.length,0);
  const completed=groups.reduce((n,group)=>n+group.layers.filter((_,index)=>isTaskComplete(group.owner,index)).length,0);
  const dateLabel=date=>new Date(date+'T00:00:00Z').toLocaleDateString(language==='ko'?'ko-KR':'en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
  const pickDate=date=>{setView('day');onDate(date);};
  return <aside className={`right-sidebar tasks-sidebar ${weekly?'week-task-view':''}`} aria-label={t("Tasks")}>
    <div className="notes-heading"><div><span>{t("TASKS")}</span><h2>{t("My Tasks")}</h2></div><button className="icon-button" aria-label={t("Close tasks panel")} title={t("Close tasks panel")} onClick={onClose}><img className="icon" src="/icons/close.svg" alt=""/></button></div>
    <label className="task-date-label">{t("Tasks for")}<input aria-label={t("Task date")} type="date" value={doc.date} onChange={e=>e.target.value&&pickDate(e.target.value)}/></label>
    <div className="task-date-shortcuts"><button aria-pressed={!weekly&&doc.date===today} onClick={()=>pickDate(today)}>{t("Today")}</button><button aria-pressed={!weekly&&doc.date===tomorrow} onClick={()=>pickDate(tomorrow)}>{t("Tomorrow")}</button><button aria-pressed={weekly} onClick={()=>{setView('week');onDate(today);}}>{t("This week")}</button></div>
    {weekly&&weekDocs.length>0&&<p className="task-week-range">{dateLabel(weekDocs[0].date)} – {dateLabel(weekDocs.at(-1).date)}</p>}
    <button className="take-note add-sidebar-task" title={t("Add a task")} disabled={!ready||layers.length>=MAX_TASKS} onClick={()=>onAdd(doc)}><img className="icon" src="/icons/add.svg" alt=""/>{t("Add a task")}</button>
    <div className="sidebar-task-list">{groups.map(({owner,layers:entries,reminders})=><section className="sidebar-task-day" key={owner.id} aria-label={dateLabel(owner.date)}>{weekly&&<h3><button onClick={()=>onDate(owner.date)} title={t('Select this date')}>{dateLabel(owner.date)}</button><small>{entries.length+reminders.length}</small></h3>}<OrderListCards reminders={reminders} onOpen={onOrderListDetails}/>{entries.map((html,index)=>{
      const lines=plainText(html).trim().split('\n').filter(Boolean);
      const done=isTaskComplete(owner,index);
      return <article className={`sidebar-task task-${index%PREVIEW_TASKS+1} ${done?'is-completed':'is-pending task-red-pending'} ${isTeamTask(owner,index)?'team-task-card':''}`} style={{'--task-text-color':done?COMPLETED_COLOR:PERSONAL_PENDING_COLOR}} key={index}>
        <TaskCheck doc={owner} index={index} onChange={onComplete} enabled={ready}/>
        <button className="sidebar-task-open" aria-label={t(`Open task ${index+1} for ${owner.date}`)} title={t(`Open task ${index+1} for ${owner.date}`)} onClick={()=>onOpen(owner,index)}>{isTeamTask(owner,index)&&<span className="sidebar-team-label">{t('Team draft — local only')}</span>}<strong>{lines[0]||t('Task')+' '+(index+1)}</strong>{lines.length>1&&<span>{lines.slice(1).join('\n')}</span>}<small>{t("More · Edit")}</small></button>
        <button className="sidebar-task-delete" title={t("Delete this task")} aria-label={t(`Delete task ${index+1} for ${owner.date}`)} disabled={!ready} onClick={()=>onDelete(owner,index)}><img className="icon" src="/icons/delete.svg" alt=""/></button>
      </article>;
    })}</section>)}{!groups.length&&<div className="empty-notes"><p>{t(weekly?"No tasks for this week.":"No tasks for this date.")}<br/>{t("Choose Add a task to start.")}</p></div>}</div>
    <p className="notes-hint">{total?t(`${completed} of ${total} completed. `):''}{t(weekly?"All tasks for this week, including completed tasks.":"These are the same tasks shown in the date box.")}</p>
  </aside>;
}
