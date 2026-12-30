import {Icon,MonthBar,useDismiss,usePanels} from './CalendarChrome';
import {ShipmentsPanel} from './ShipmentsPanel';
import {OrderListBadge,OrderListCards,OrderListDetails,OrderListSettings,useOrderList} from './OrderList';
import {shipmentError,invoiceNumber} from './shipments';
import {RepeatsPanel} from './RepeatsPanel';
import {addDayRepeats,removeDayRepeats,syncDayRepeats,occursOn} from './repeats';
import {UpdateControl} from './UpdateControl';
import {taskTextColor,savedTaskColor,TASK_COLORS} from './task-colors';
import {TeamTaskToggle,TeamDraftNotice,TeamModeDialog} from './TeamTasks';
import {DesktopToolsProvider,QuickLinks,FileSearchLauncher,useDesktopTools} from './DesktopTools';
import {useI18n,LanguageProvider,LanguageSwitch} from './i18n';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import seed from './seed.json';
import {ColorPalette} from './ColorPalette';
import {TasksPanel} from './TasksPanel';
import {TaskPreview} from './TaskPreview';
import {taskWeekDates} from './task-week';
import {DeleteTaskDialog} from './DeleteTaskDialog';
import {PageCorners,TurningPage} from './PageCorners';
import {pageSnapshot,playPaperTurn} from './page-turn';
import {isoWeek} from './week-numbers';
import {WeekNumber} from './WeekNumber';
import {taskLayers,layerDocument,isTaskComplete,isTeamTask,moveTask,MAX_TASKS,PREVIEW_TASKS} from './task-layers';
const uiPreference=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('sunny-calendar-clean-ui')||'{}')[key]??fallback;}catch{return fallback;}};
import {loadDocuments,saveDocument,saveTaskMove,sanitizeHTML,taskHTML,plainText,imageCount,imageHTML,escapeHTML} from './local-store';
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const TODAY=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const keyOf=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dateOf=k=>new Date(+k.slice(0,4),+k.slice(5,7)-1,+k.slice(8,10));
const formatMonth=(m,language)=>language==='ko'?`${m.slice(0,4)}년 ${+m.slice(5,7)}월`:`${MONTHS[+m.slice(5,7)-1]} ${m.slice(0,4)}`;
const formatFullDate=(k,language)=>new Intl.DateTimeFormat(language==='ko'?'ko-KR':'en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'}).format(dateOf(k));
function monthDays(m){const d=dateOf(m+'-01'),first=new Date(d.getFullYear(),d.getMonth(),1-d.getDay()),count=Math.ceil((d.getDay()+new Date(d.getFullYear(),d.getMonth()+1,0).getDate())/7)*7;return Array.from({length:count},(_,i)=>new Date(first.getFullYear(),first.getMonth(),first.getDate()+i));}
function IB({icon,label,onClick,...props}){
  const {t,language}=useI18n();return <button className="icon-button" title={t(label)} aria-label={t(label)} onClick={onClick} {...props}><Icon name={icon}/></button>;}
function TaskCheck({doc,index,onChange,enabled=true,showLabel=false}){
  const {t,language}=useI18n();
  const checked=isTaskComplete(doc,index);
  return <label className={`task-check ${checked?'checked':''}`} style={{color:taskTextColor(doc,index)}} title={t(checked?'Completed — uncheck to reopen':'Not completed — check when done')} onMouseDown={e=>e.stopPropagation()}>
    <input type="checkbox" checked={checked} disabled={!enabled} aria-label={t(`Mark task ${index+1} for ${doc.date} ${checked?'not completed':'completed'}`)} onChange={e=>onChange(doc,index,e.target.checked)}/>
    {showLabel&&<span>{t(checked?'Completed':'Not completed')}</span>}
  </label>;
}
function Editor({doc,compact=false,onChange,onActive,onTransfer,enabled=true,placeholder='Type or paste here…'}){
  const {t,language}=useI18n();
  const ref=useRef(null),current=useRef(doc),draggingHere=useRef(false);current.current=doc;
  useLayoutEffect(()=>{const el=ref.current;if(el!==document.activeElement&&el.innerHTML!==doc.html)el.innerHTML=sanitizeHTML(doc.html);},[doc.id,doc.html]);
  useEffect(()=>{const el=ref.current,observer=new ResizeObserver(()=>{if(el===document.activeElement||el.contains(document.activeElement))onChange(current.current,el.innerHTML);});const watch=()=>el.querySelectorAll('.photo').forEach(n=>observer.observe(n));watch();const changes=new MutationObserver(watch);changes.observe(el,{childList:true,subtree:true});return()=>{observer.disconnect();changes.disconnect();};},[doc.id]);
  const remember=()=>onActive(current.current,ref.current);
  return <div ref={ref} className={`rich-editor ${compact?'compact':''} ${doc.ownerId?`task-status-text ${doc.completed?'task-completed':'task-pending'} ${!doc.completed&&doc.textColor==='#b3261e'?'task-red-pending':''}`:''}`} style={doc.ownerId?{'--task-text-color':doc.textColor}:undefined} contentEditable={enabled} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={t(doc.kind==='day'?(Number.isInteger(doc.layerIndex)?`Task ${doc.layerIndex+1} for ${doc.date}`:`Notes for ${doc.date}`):`Memo ${doc.title||'Untitled'}`)}  data-placeholder={t(placeholder)} data-doc-id={doc.id} spellCheck={false}
    onFocus={remember} onMouseUp={remember} onKeyUp={remember} onInput={()=>onChange(current.current,ref.current.innerHTML)}
    onPaste={e=>onTransfer(e,current.current,ref.current)} onPointerUp={()=>onChange(current.current,ref.current.innerHTML)}
    onDragStart={()=>{draggingHere.current=true;}} onDragEnd={()=>{draggingHere.current=false;}}
    onDragOver={e=>{if(enabled&&!draggingHere.current)e.preventDefault();}}
    onDrop={e=>{if(!enabled)e.preventDefault();else if(!draggingHere.current)onTransfer(e,current.current,ref.current);}}
    onClick={e=>{if(e.target.tagName==='IMG'){ref.current.querySelectorAll('.selected-photo').forEach(n=>n.classList.remove('selected-photo'));e.target.closest('.photo')?.classList.add('selected-photo');remember();}}}
    onBlur={()=>{onChange(current.current,ref.current.innerHTML);if(compact)ref.current.scrollTop=0;}}/>;
}
function DayCell({date,doc,selected,today,month,holiday,visible,reminders,onOrderListDetails,onSelect,onOpen,onAdd,onComplete,onDelete,editorProps}){
  const {t,language}=useI18n();
  const key=keyOf(date),layers=taskLayers(doc),shown=layers.length?layers.slice(0,PREVIEW_TASKS):[''];
  return <section role="gridcell" aria-label={t(`Date ${key}`)} className={`date-cell layered ${key.slice(0,7)!==month?'adjacent':''} ${key===selected?'selected-cell':''} ${date.getDay()===0||date.getDay()===6?'weekend':''}`} onMouseDown={()=>onSelect(key)}>
    <div className="date-top"><div className="date-heading"><button className={`date-number ${key===today?'today-number':''}`} aria-label={t(`Open full day ${key}`)} title={t("Open all tasks for this day")} onClick={()=>onOpen(doc)}>{date.getDate()===1?(language==='ko'?`${date.getMonth()+1}월 1일`:`${MONTHS[date.getMonth()].slice(0,3)} 1`):date.getDate()}</button>{visible&&layers.length>PREVIEW_TASKS&&<button className="day-more-tasks" aria-label={t(`View all tasks for ${key}`)} title={t(`View all tasks for ${key}`)} onClick={()=>onOpen(doc)}>+{layers.length-PREVIEW_TASKS}</button>}</div><button disabled={!visible||!editorProps.enabled||layers.length>=MAX_TASKS} className="add-team-task" aria-label={t('Add a team draft')+' · '+key} title={t('Add a team draft — local only for now')} onClick={()=>onAdd(doc,true)}>++</button>{visible&&<button disabled={!editorProps.enabled||layers.length>=MAX_TASKS} className="add-task" aria-label={t(`Add task for ${key}`)} title={t("Add a task")} onClick={()=>onAdd(doc)}><Icon name="add"/></button>}</div>
    {holiday&&<div className="holiday-chip" title={t(holiday)}>{holiday}</div>}
    {visible&&<OrderListCards reminders={reminders} onOpen={onOrderListDetails} compact/>}
    {visible&&<div className="task-stack" data-task-count={layers.length}>{shown.map((html,index)=><div className={`task-card task-${index%PREVIEW_TASKS+1} ${!html?'empty-task':''} ${isTaskComplete(doc,index)?'is-completed':'is-pending'} ${isTeamTask(doc,index)?'team-task-card':''}`} style={{'--task-text-color':taskTextColor(doc,index)}} key={index}>
      {layers.length>0&&<TaskCheck doc={doc} index={index} onChange={onComplete} enabled={editorProps.enabled}/>}
      {isTeamTask(doc,index)&&<span className="team-task-marker" title={t('Team draft — local only')}>++</span>}
      <Editor doc={layerDocument(doc,index)} compact {...editorProps} placeholder={t("Type or paste…")}/>
      {layers.length>0&&<button className="task-delete" title={t("Delete this task")} aria-label={t(`Delete task ${index+1} for ${key}`)} disabled={!editorProps.enabled} onClick={()=>onDelete(doc,index)}><Icon name="delete"/></button>}
      <button className="task-more" onClick={()=>onOpen(doc,index)} aria-label={t(`More task ${index+1} for ${key}`)} title={t(`More task ${index+1} for ${key}`)}>{t("More")}<Icon name="open_in_full"/></button>
      {imageCount(html)>0&&<span className="task-picture-count"><Icon name="image"/>{imageCount(html)}</span>}
    </div>)}</div>}
  </section>;
}
function CalendarApp(){
  const {open:openDesktop}=useDesktopTools();
  const orderList=useOrderList();
  const [orderListSettings,setOrderListSettings]=useState(false),[orderListDetails,setOrderListDetails]=useState(null);
  const [preview,setPreview]=useState(null);
  const {t,language}=useI18n();
  const monthName=m=>formatMonth(m,language),fullDate=k=>formatFullDate(k,language),weekdays=language==='ko'?['일','월','화','수','목','금','토']:DAYS;
  const [docs,setDocs]=useState(()=>Object.fromEntries(seed.docs.map(d=>[d.id,{...d,html:sanitizeHTML(d.html)}]))),dr=useRef(docs);
  const [ready,setReady]=useState(false),[status,setStatus]=useState('Opening your local copy…');
  const [month,setMonth]=useState(TODAY.slice(0,7)),[selected,setSelected]=useState(TODAY);
  const [teamMode,setTeamMode]=useState(()=>uiPreference('teamMode',false)),[teamSetup,setTeamSetup]=useState(null);
  const [panel,setPanel]=useState(()=>uiPreference('panel','notes'));
  const [pageSound,setPageSound]=useState(()=>uiPreference('pageSound',true)),[turn,setTurn]=useState(null);
  const monthGrid=useRef(null),turning=useRef(false);
  useEffect(()=>{if(!turn)return;const timer=setTimeout(()=>{setTurn(null);turning.current=false;},turn.reduced?120:1650);return()=>clearTimeout(timer);},[turn]);
  const [leftPref,saveLeft]=useState(()=>uiPreference('left',true)),[rightPref,saveRight]=useState(()=>uiPreference('right',true)),[large,setLarge]=useState(()=>uiPreference('large',false)),[work,setWork]=useState(true),[holidaysOn,setHolidaysOn]=useState(true);
  const panels=usePanels(leftPref,rightPref,saveLeft,saveRight);
  const {left,right,setLeft,setRight}=panels;
  const [format,setFormat]=useState(false);
  const [query,setQuery]=useState(''),[scope,setScope]=useState('month'),[modal,setModal]=useState(null),[settings,setSettings]=useState(false),[help,setHelp]=useState(false),[review,setReview]=useState(false),[removedMemo,setRemovedMemo]=useState(null);
  const menuRef=useDismiss(settings,()=>setSettings(false));
  useEffect(()=>{
    if(!panels.drawer&&!panels.focused)return;
    const escape=e=>{
      if(e.key!=='Escape'||settings||modal||help||review||document.querySelector('dialog[open], [aria-expanded=true].shortcut-settings'))return;
      if(panels.drawer)panels.dismiss();
      else panels.toggleFocus();
    };
    document.addEventListener('keydown',escape);
    return ()=>document.removeEventListener('keydown',escape);
  },[panels,settings,modal,help,review]);
  const [deleteRequest,setDeleteRequest]=useState(null),[removedTask,setRemovedTask]=useState(null);
  const [savingEditor,setSavingEditor]=useState(false);
  const [activeLabel,setActiveLabel]=useState('Click a date box to type'),[photoSelected,setPhotoSelected]=useState(false),[fontSize,setFontSize]=useState('12'),[color,setColor]=useState('#202124');
  const active=useRef(null),selection=useRef(null),pending=useRef(0),failed=useRef(new Set()),queue=useRef(Promise.resolve()),picInput=useRef(null),backupInput=useRef(null),dialog=useRef(null);
  const imageInsertions=useRef(new Set()),closingEditor=useRef(false);
  useEffect(()=>{let alive=true;loadDocuments().then(saved=>{if(!alive)return;const merged={...dr.current};for(const d of saved)if(d.id&&typeof d.html==='string')merged[d.id]={...d,html:sanitizeHTML(d.html)};dr.current=merged;setDocs(merged);setReady(true);setStatus('Saved on this computer');}).catch(()=>setStatus('Local saving is unavailable. Reopen in Chrome or Edge.'));return()=>{alive=false;};},[]);
  useEffect(()=>{const f=e=>{if(pending.current||failed.current.size){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',f);return()=>window.removeEventListener('beforeunload',f);},[]);
  useEffect(()=>{if(modal&&dialog.current&&!dialog.current.open){dialog.current.showModal();dialog.current.querySelector(":scope > .rich-editor:empty")?.focus({preventScroll:true});}},[modal]);
  useEffect(()=>{try{localStorage.setItem('sunny-calendar-clean-ui',JSON.stringify({left:leftPref,right:rightPref,large,panel,pageSound,teamMode}));}catch{}},[leftPref,rightPref,large,panel,pageSound,teamMode]);
  function persist(doc,retry=false){if(!ready)return;const v={...doc,html:sanitizeHTML(doc.html),updatedAt:new Date().toISOString()},old=dr.current[v.id];if(!retry&&old?.html===v.html&&old?.title===v.title&&old?.pinned===v.pinned&&old?.deleted===v.deleted&&JSON.stringify(old?.layers)===JSON.stringify(v.layers)&&JSON.stringify(old?.completedLayers)===JSON.stringify(v.completedLayers)&&JSON.stringify(old?.teamLayers)===JSON.stringify(v.teamLayers)&&JSON.stringify(old?.taskColors)===JSON.stringify(v.taskColors)&&JSON.stringify(old?.repeat)===JSON.stringify(v.repeat)&&old?.text===v.text&&JSON.stringify(old?.repeatLayers)===JSON.stringify(v.repeatLayers)&&JSON.stringify(old?.repeatSeen)===JSON.stringify(v.repeatSeen)&&JSON.stringify(old?.repeatVersions)===JSON.stringify(v.repeatVersions)&&JSON.stringify(old?.shipment)===JSON.stringify(v.shipment))return;dr.current={...dr.current,[v.id]:v};setDocs(dr.current);pending.current++;setStatus('Saving…');queue.current=queue.current.catch(()=>{}).then(()=>saveDocument(v)).then(()=>{pending.current--;failed.current.delete(v.id);if(!pending.current)setStatus(failed.current.size?'Could not save every note. Keep this window open and export a backup.':'Saved on this computer');}).catch(()=>{pending.current--;failed.current.add(v.id);setStatus('Could not save. Keep this window open and use Export backup.');});}
  function completeTask(doc,index,completed){const owner=dr.current[doc.id]||doc,layers=taskLayers(owner);if(index<0||index>=layers.length)return;const completedLayers=layers.map((_,i)=>i===index?completed:isTaskComplete(owner,i));persist({...owner,layers,completedLayers});}
  function saveTeamFlag(doc,index,team){const owner=dr.current[doc.id]||doc,layers=taskLayers(owner);if(!ready||index<0||index>=layers.length)return;const teamLayers=layers.map((_,i)=>i===index?team:isTeamTask(owner,i));persist({...owner,layers,teamLayers});}
  function markTeamTask(doc,index,team){if(team&&!teamMode){setTeamSetup({doc,index});return;}saveTeamFlag(doc,index,team);}
  function requestTeamTask(doc){if(!teamMode){setTeamSetup({doc});return;}addTask(doc,true);}
  function enableTeamMode(){const request=teamSetup;setTeamMode(true);setTeamSetup(null);if(!request?.doc)return;if(Number.isInteger(request.index))saveTeamFlag(request.doc,request.index,true);else addTask(request.doc,true);}
  function clearTaskSelection(){active.current=null;selection.current=null;setPhotoSelected(false);setActiveLabel('Click a date box to type');}
  function requestTaskDelete(doc,index){
    if(!ready)return;const owner=dr.current[doc.id]||doc,layers=taskLayers(owner);if(index<0||index>=layers.length)return;
    setDeleteRequest({ownerId:owner.id,index,date:owner.date,dateLabel:fullDate(owner.date),preview:plainText(layers[index]).trim().slice(0,160)});
  }
  function confirmTaskDelete(){
    const request=deleteRequest;if(!request)return;const owner=dr.current[request.ownerId],layers=owner?[...taskLayers(owner)]:[];
    if(!owner||request.index>=layers.length){setDeleteRequest(null);return;}
    const completedLayers=layers.map((_,i)=>isTaskComplete(owner,i)),teamLayers=layers.map((_,i)=>isTeamTask(owner,i)),taskColors=layers.map((_,i)=>savedTaskColor(owner,i));
    setRemovedTask({ownerId:owner.id,date:owner.date,index:request.index,html:layers[request.index],completed:completedLayers[request.index],teamDraft:teamLayers[request.index],taskColor:taskColors[request.index],repeatKey:owner.repeatLayers?.[request.index]||null});
    const repeatLayers=layers.map((_,i)=>owner.repeatLayers?.[i]||null);repeatLayers.splice(request.index,1);
    layers.splice(request.index,1);completedLayers.splice(request.index,1);teamLayers.splice(request.index,1);taskColors.splice(request.index,1);
    clearTaskSelection();if(modal?.id===owner.id)setModal(null);setDeleteRequest(null);
    persist({...owner,layers,completedLayers,teamLayers,taskColors,repeatLayers,html:layers.join('<br><br>')});
  }
  function undoTaskDelete(){
    if(!removedTask)return;const owner=dr.current[removedTask.ownerId];if(!owner)return;
    const layers=[...taskLayers(owner)],completedLayers=layers.map((_,i)=>isTaskComplete(owner,i)),teamLayers=layers.map((_,i)=>isTeamTask(owner,i)),taskColors=layers.map((_,i)=>savedTaskColor(owner,i));
    if(layers.length>=MAX_TASKS){setStatus('This date is full. Remove a task before using Undo.');return;}
    const repeatLayers=layers.map((_,i)=>owner.repeatLayers?.[i]||null);
    const index=Math.min(removedTask.index,layers.length);repeatLayers.splice(index,0,removedTask.repeatKey||null);layers.splice(index,0,removedTask.html);completedLayers.splice(index,0,removedTask.completed);teamLayers.splice(index,0,removedTask.teamDraft===true);taskColors.splice(index,0,removedTask.taskColor);
    clearTaskSelection();if(modal?.id===owner.id)setModal(null);setSelected(owner.date);setMonth(owner.date.slice(0,7));
    persist({...owner,layers,completedLayers,teamLayers,taskColors,repeatLayers,html:layers.join('<br><br>')});setRemovedTask(null);
  }
  function update(doc,html){
    if(!doc)return;const clean=doc.ownerId?taskHTML(html):sanitizeHTML(html);
    if(doc.ownerId){const original=dr.current[doc.ownerId]||{id:doc.ownerId,kind:'day',date:doc.date,calendar:'work',html:''};const layers=[...taskLayers(original)];while(layers.length<=doc.layerIndex)layers.push('');if(layers[doc.layerIndex]===clean)return;layers[doc.layerIndex]=clean;persist({...original,layers,html:layers.join('<br><br>')});}
    else{const original={...doc,...dr.current[doc.id]};if(original.html===clean)return;persist({...original,html:clean,...(original.kind==='day'?{layers:undefined}:{})});}
  }
  function remember(doc,el){active.current={id:doc.id,doc,el};setActiveLabel(doc.date?`${Number.isInteger(doc.layerIndex)?'Task '+(doc.layerIndex+1)+' · ':''}${fullDate(doc.date)}`:(doc.title||'Memo'));const s=window.getSelection();if(s?.rangeCount&&el.contains(s.anchorNode))selection.current=s.getRangeAt(0).cloneRange();setPhotoSelected(!!el.querySelector('.selected-photo'));}
  function restore(){const a=active.current;if(!a?.el?.isConnected)return null;a.el.focus();const s=window.getSelection();s.removeAllRanges();if(selection.current&&a.el.contains(selection.current.commonAncestorContainer))s.addRange(selection.current);else{const r=document.createRange();r.selectNodeContents(a.el);r.collapse(false);s.addRange(r);}return a;}
  function command(name,value){const a=restore();if(!a)return;document.execCommand(name,false,value);update(a.doc,a.el.innerHTML);remember(a.doc,a.el);}
  function chooseTextColor(value){
    const a=active.current,task=modal&&Number.isInteger(modal.layerIndex)?{ownerId:modal.id,layerIndex:modal.layerIndex}:a?.doc;
    if(task?.ownerId){
      if(!Number.isInteger(modal?.layerIndex)&&(!a?.el?.isConnected||(dialog.current?.open&&!dialog.current.contains(a.el))))return;
      const owner=dr.current[task.ownerId],index=task.layerIndex;
      if(!ready||!owner||!isTeamTask(owner,index)||isTaskComplete(owner,index)||!TASK_COLORS.includes(value))return;
      const layers=taskLayers(owner),taskColors=layers.map((_,i)=>i===index?value:savedTaskColor(owner,i));
      persist({...owner,layers,taskColors});
    }else if(a?.el?.isConnected&&(!dialog.current?.open||dialog.current.contains(a.el))){setColor(value);command('foreColor',value);}
  }
  function sizeText(value){const a=restore();if(!a)return;document.execCommand('fontSize',false,'7');a.el.querySelectorAll('font[size="7"]').forEach(n=>{n.style.fontSize=value+'px';n.removeAttribute('size');});update(a.doc,a.el.innerHTML);remember(a.doc,a.el);}
  function insert(html,doc,el){if(!el.isConnected)return;active.current={id:doc.id,doc,el};restore();document.execCommand('insertHTML',false,sanitizeHTML(html));update(doc,el.innerHTML);remember(doc,el);}
  function insertImages(files,doc,el){
    const job=(async()=>{
      try{for(const file of files)insert(await imageHTML(file),doc,el);return true;}
      catch(error){setStatus(error.message);return false;}
    })();
    imageInsertions.current.add(job);
    job.then(()=>imageInsertions.current.delete(job));
    return job;
  }
  function transfer(e,doc,el){
    e.preventDefault();e.stopPropagation();
    const data=e.clipboardData||e.dataTransfer;
    if(!data)return;
    const files=[...data.files].filter(file=>file.type.startsWith('image/'));
    if(e.type==='drop'){
      el.focus();
      const range=document.caretRangeFromPoint?.(e.clientX,e.clientY);
      const dropRange=range&&el.contains(range.startContainer)?range:document.createRange();
      if(dropRange!==range){dropRange.selectNodeContents(el);dropRange.collapse(false);}
      const caret=window.getSelection();caret.removeAllRanges();caret.addRange(dropRange);
    }
    remember(doc,el);
    if(files.length){insertImages(files,doc,el);return;}
    const clean=doc.ownerId?taskHTML:sanitizeHTML;
    const rich=clean(data.getData('text/html'));
    const text=escapeHTML(data.getData('text/plain')).replace(/\r\n?|\n/g,'<br>');
    const html=rich||clean(text);
    if(html)insert(html,doc,el);
  }
  function chooseImage(e){const a=active.current;if(!a?.el?.isConnected){setStatus('Click a date box or memo before adding a picture.');return;}insertImages([...e.target.files],a.doc,a.el);e.target.value='';}
  function closeEditor(){if(!closingEditor.current){clearTaskSelection();setModal(null);}}
  async function saveAndCloseEditor(){
    if(!ready||!modal||closingEditor.current)return;
    closingEditor.current=true;
    setSavingEditor(true);
    try{
      const editor=active.current;
      if(editor?.el===document.activeElement&&dialog.current?.contains(editor.el))update(editor.doc,editor.el.innerHTML);
      let retried=false;
      for(;;){
        const images=await Promise.all(imageInsertions.current);
        if(images.includes(false))return;
        const saves=queue.current;
        await saves;
        if(saves!==queue.current||imageInsertions.current.size)continue;
        const doc=dr.current[modal.id];
        if(!retried&&doc&&failed.current.has(doc.id)){
          retried=true;
          persist(doc,true);
          continue;
        }
        break;
      }
      if(!failed.current.has(modal.id)){
        clearTaskSelection();
        setModal(current=>current===modal?null:current);
      }
    }finally{
      closingEditor.current=false;
      setSavingEditor(false);
    }
  }
  function pictureSize(size){const a=active.current;if(!a)return;const p=a.el.querySelector('.selected-photo')||a.el.querySelector('.photo');if(p){p.style.width=size+'px';update(a.doc,a.el.innerHTML);}}
  function removePicture(){const a=active.current;if(!a)return;a.el.querySelector('.selected-photo')?.remove();update(a.doc,a.el.innerHTML);setPhotoSelected(false);}
  const dayDoc=k=>docs['work:'+k]||{id:'work:'+k,date:k,kind:'day',calendar:'work',html:''};
  function jumpMonth(value){
    if(!value||turning.current)return;
    const d=dateOf(value+'-01'),last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
    const next=value+'-'+String(Math.min(last,+selected.slice(-2))).padStart(2,'0');
    setMonth(value);setSelected(next);
    monthGrid.current?.scrollTo(0,0);
  }
  function stepMonth(delta){
    const d=dateOf(month+'-01');
    d.setMonth(d.getMonth()+delta);
    jumpMonth(keyOf(d).slice(0,7));
  }
  function changeMonth(delta){if(turning.current)return;const d=dateOf(month+'-01');d.setMonth(d.getMonth()+delta);const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;const html=reduced?'':pageSnapshot(monthGrid.current);jumpMonth(keyOf(d).slice(0,7));turning.current=true;setTurn({html,forward:delta>0,reduced});if(pageSound)playPaperTurn();}
  function openNote(doc,layerIndex){if(!dr.current[doc.id]){dr.current={...dr.current,[doc.id]:doc};setDocs(dr.current);}setModal({id:doc.id,layerIndex:Number.isInteger(layerIndex)?layerIndex:null});}
  function viewTask(doc,index){
    const owner=dr.current[doc.id]||doc;
    if(!Number.isInteger(index)||index>=taskLayers(owner).length)return openNote(owner,index);
    clearTaskSelection();
    setModal(null);
    setPreview({id:owner.id,index});
  }
  async function changeTaskDate(owner,index,date){
    const images=await Promise.all(imageInsertions.current);
    await queue.current;
    const source=dr.current[owner.id];
    if(!ready||images.includes(false)||imageInsertions.current.size||pending.current||failed.current.size||source!==owner){
      throw Error('Finish saving your changes before moving this task.');
    }
    const target=dr.current['work:'+date]||dayDoc(date);
    const [from,to]=moveTask(source,index,target);
    const previousStatus=status;
    pending.current++;
    setStatus('Saving…');
    try{
      const save=saveTaskMove(from,to);
      queue.current=save.catch(()=>{});
      await save;
      dr.current={...dr.current,[from.id]:from,[to.id]:to};
      setDocs(dr.current);
      setPreview(null);
      clearTaskSelection();
      panels.dismiss();
      setSelected(date);
      setMonth(date.slice(0,7));
      setStatus('Saved on this computer');
      requestAnimationFrame(()=>monthGrid.current?.querySelector('.selected-cell')?.scrollIntoView({block:'nearest'}));
    }catch(err){
      setStatus(previousStatus==='Saving…'?'Saved on this computer':previousStatus);
      throw Error(err.message.startsWith('These dates changed')?err.message:'Could not save the move. Reopen the calendar to check both dates.');
    }finally{
      pending.current--;
    }
  }
  function addTask(doc,team=false){const owner=dr.current[doc.id]||doc,layers=[...taskLayers(owner)];if(layers.length>=MAX_TASKS){setStatus('This date is full. Open a task to add more details.');return;}const teamLayers=layers.map((_,i)=>isTeamTask(owner,i)),taskColors=layers.map((_,i)=>savedTaskColor(owner,i));layers.push('');teamLayers.push(team===true);taskColors.push(null);const updated={...owner,layers,teamLayers,taskColors,html:layers.join('<br><br>')};persist(updated);openNote(updated,layers.length-1);}
  function clearRepeatTasks(ruleId,all=false){
    clearTaskSelection();setModal(null);
    for(const owner of Object.values(dr.current)){if(owner.kind!=='day')continue;const updated=removeDayRepeats(owner,taskLayers(owner),ruleId,TODAY,all);if(updated)persist(updated);}
    setRemovedTask(null);
  }
  function saveRepeat(doc,text){
    setRemovedTask(null);
    persist({...doc,text,html:escapeHTML(text).replaceAll('\n','<br>')});
  }
  function stopRepeat(doc,stopped){
    const rule=dr.current[doc.id]||doc;
    persist({...rule,repeat:{...rule.repeat,active:!stopped}});
  }
  function deleteRepeat(doc){
    const rule=dr.current[doc.id]||doc;
    persist({...rule,deleted:true,repeat:{...rule.repeat,active:false}});clearRepeatTasks(rule.id,true);
  }
  async function flushShipmentSaves(){await queue.current;if(pending.current||failed.current.size||!ready)throw Error('Finish saving before the Excel test.');}
  async function saveShipment(id,shipment){
    const others=Object.values(dr.current).filter(d=>d.kind==='shipment');const problem=shipmentError(shipment,others,id);if(problem)throw Error(problem);
    const key=id||'memo:shipment-'+crypto.randomUUID();
    persist({...dr.current[key],id:key,kind:'shipment',month:shipment.month,title:invoiceNumber(shipment),html:escapeHTML(invoiceNumber(shipment)+' '+shipment.company),shipment:{...shipment}});
    await flushShipmentSaves();
  }
  function newMemo(){const d={id:'memo:'+crypto.randomUUID(),kind:'memo',month,pinned:scope==='permanent',title:t('New note'),html:''};persist(d);openNote(d);}
  async function beforeUpdateDownload(){await queue.current;if(pending.current||failed.current.size||!ready)throw Error('Finish saving before updating');}
  async function exportBackup(){await queue.current;const b={format:'sunny-calendar-backup',version:1,exportedAt:new Date().toISOString(),sourceSavedAt:seed.savedAt,docs:Object.values(dr.current)},url=URL.createObjectURL(new Blob([JSON.stringify(b)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`Sunny-Calendar-backup-${TODAY}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);setStatus('Backup downloaded. Keep it somewhere safe.');}
  async function importBackup(e){const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>100*1024*1024)throw Error('Backup is too large for this test.');const b=JSON.parse(await f.text());if(b.format!=='sunny-calendar-backup'||b.version!==1||!Array.isArray(b.docs))throw Error('Choose a Sunny Calendar backup.');const conflicts=b.docs.filter(d=>dr.current[d.id]?.updatedAt).length;if(conflicts&&!window.confirm(t(`Replace ${conflicts} locally edited notes with this backup? Export your current backup first if needed.`)))return;for(const d of b.docs)if(/^(work:\d{4}-\d{2}-\d{2}|reference:\d{4}-\d{2}|memo:[a-zA-Z0-9-]+)$/.test(d.id)&&typeof d.html==='string')persist({...d,html:sanitizeHTML(d.html)});await queue.current;setStatus('Backup restored on this computer.');}catch(error){setStatus(error.message);}}
  const colorTarget=modal&&Number.isInteger(modal.layerIndex)?{ownerId:modal.id,layerIndex:modal.layerIndex}:active.current?.doc;
  const activeOwner=docs[colorTarget?.ownerId],activeIndex=colorTarget?.layerIndex;
  const activeColorMode=colorTarget?.ownerId?(activeOwner&&isTeamTask(activeOwner,activeIndex)?(isTaskComplete(activeOwner,activeIndex)?'completed-team':'team'):'personal'):'note';
  const paletteColor=activeOwner?taskTextColor(activeOwner,activeIndex):color;
  const currentWeek=isoWeek(dateOf(TODAY));
  const cells=monthDays(month),holidayMap=new Map(seed.holidays.map(h=>[h.date,h.name]));
  const repeatRules=Object.values(docs).filter(d=>d.kind==='repeat'&&!d.deleted);
  const weekDates=taskWeekDates(TODAY);
  const repeatDates=[...new Set([...cells.map(keyOf),selected,...(panel==='tasks'&&right?weekDates:[])])];
  useEffect(()=>{
    if(!ready||!repeatRules.length)return;
    for(const owner of Object.values(dr.current)){if(owner.kind!=='day')continue;const updated=syncDayRepeats(owner,taskLayers(owner),repeatRules,TODAY);if(updated)persist(updated);}
    for(const key of repeatDates){const owner=dr.current['work:'+key]||{id:'work:'+key,date:key,kind:'day',calendar:'work',html:''};const updated=addDayRepeats(owner,taskLayers(owner),repeatRules,key,MAX_TASKS);if(updated)persist(updated);}
  },[ready,month,selected,docs,panel,right]);
  const fullRepeatDays=repeatDates.some(key=>{const owner=dayDoc(key);return taskLayers(owner).length>=MAX_TASKS&&repeatRules.some(r=>occursOn(r,key)&&!(owner.repeatSeen||[]).includes(r.id+'|'+key));});
  const memos=Object.values(docs).filter(d=>d.kind==='memo'&&!d.deleted&&(scope==='permanent'?d.pinned:!d.pinned&&d.month===month));
  const networkQuery=query.trim().startsWith('\\\\');
  const results=query.trim()&&!networkQuery?Object.values(docs).filter(d=>plainText(d.html).toLowerCase().includes(query.toLowerCase())||d.title?.toLowerCase().includes(query.toLowerCase())).slice(0,40):[];
  const modalOwner=modal?docs[modal.id]:null,modalDoc=modalOwner?(Number.isInteger(modal.layerIndex)?layerDocument(modalOwner,modal.layerIndex):modalOwner):null,editorProps={onChange:update,onActive:remember,onTransfer:transfer,enabled:ready};
  return <div lang={language} className={`app ${left?'':'hide-left'} ${right?'':'hide-right'}`}>
    <header className="app-header">
      <div className="brand">
        <IB icon="leftPanel" label="Toggle left sidebar" aria-expanded={left} onClick={()=>setLeft(!left)}/>
        <span className="brand-icon"><img className="brand-logo" src="/sunny-calendar-logo.svg" alt=""/></span>
        <span className="brand-name">{t('Sunny Calendar')}</span>

      </div>
      <QuickLinks/>
      <div className="header-actions">
        <OrderListBadge orderList={orderList} today={TODAY} onOpen={()=>setOrderListSettings(true)}/>
        <IB icon="search" label="Search notes or network computer" onClick={()=>{setLeft(true);requestAnimationFrame(()=>document.getElementById('search-notes')?.focus());}}/>
        <IB icon="help_outline" label="Help" onClick={()=>setHelp(true)}/>
        <div className="menu-anchor" ref={menuRef}>
          <IB icon="settings" label="Display settings" aria-expanded={settings} onClick={()=>setSettings(!settings)}/>
          {settings&&<div className="settings-menu"><label><input type="checkbox" checked={large} onChange={e=>setLarge(e.target.checked)}/>{t("Taller date boxes")}</label><label><input type="checkbox" checked={left} onChange={e=>setLeft(e.target.checked)}/>{t("Left sidebar")}</label><label><input type="checkbox" checked={right} onChange={e=>setRight(e.target.checked)}/>{t("Right notes panel")}</label><label><input type="checkbox" checked={teamMode} onChange={e=>e.target.checked?setTeamSetup({}):setTeamMode(false)}/>{t("Sunny team draft mode")}</label><small className="sharing-setting-status">{t("Coworker sync: Not connected")}</small><button className="sharing-setup-link" onClick={()=>{setSettings(false);setTeamSetup({});}}>{t("Sharing setup")}</button>{orderList.state&&<button onClick={()=>{setSettings(false);setOrderListSettings(true);}}>{t('OrderList')}</button>}<button onClick={()=>setSettings(false)}>{t("Done")}</button></div>}</div><LanguageSwitch/>
        <IB icon="rightPanel" label="Toggle right notes panel" aria-expanded={right} onClick={()=>setRight(!right)}/>
      </div>
    </header>
    {panels.drawer&&<button className="drawer-shade" onClick={panels.dismiss} aria-label={t('Close')}/>}
    <aside className="left-sidebar" aria-label={t("Calendar navigation")}><button className="create-button" disabled={!ready} onClick={()=>addTask(dayDoc(selected))}><Icon name="add"/>{t("Add a task")}</button><div className="mini-heading"><b>{monthName(month)}</b><div><IB icon="chevron_left" label={t("Previous month in mini calendar")} onClick={()=>stepMonth(-1)}/><IB icon="chevron_right" label={t("Next month in mini calendar")} onClick={()=>stepMonth(1)}/></div></div><div className="mini-calendar"><div className="mini-days">{weekdays.map(d=><span key={d}>{d[0]}</span>)}</div><div className="mini-grid">{cells.map(d=>{const k=keyOf(d);return <button key={k} className={`${k===TODAY?'today':''} ${k===selected?'selected':''} ${k.slice(0,7)!==month?'muted':''} ${work&&(dayDoc(k).html||orderList.byDate.has(k))?'has-events':''}`} aria-label={t(`Select ${k}`)} title={t(`Select ${k}`)} onClick={()=>{setSelected(k);if(k.slice(0,7)!==month)setMonth(k.slice(0,7));panels.dismiss();}}>{d.getDate()}</button>;})}</div></div><div className="current-week-badge" title={language==='ko'?`${currentWeek.year}년 ${currentWeek.week}주차 (ISO 기준)`: `Current ISO week ${currentWeek.week} of ${currentWeek.year}`}><span>{t("This week")}</span><strong>{language==='ko'?`${currentWeek.week}주차`:`Week ${currentWeek.week}`}</strong></div><form className="sidebar-search" onSubmit={e=>{e.preventDefault();if(networkQuery)openDesktop({kind:'network-address',address:query.trim()});}}><label className="search-field"><Icon name="search"/><input id="search-notes" aria-label={t("Search notes or network computer")} placeholder={t("Search notes")} title={t("Search notes or network computer")} value={query} onChange={e=>setQuery(e.target.value)}/></label>{networkQuery?<><button className="sidebar-network-open" type="submit">{t("Open network computer")} ↗</button><small className="sidebar-search-hint">{t("Press Enter to open this computer in File Explorer. Windows uses your existing network access.")}</small></>:<small className="sidebar-search-hint">{t("Search notes, or type two backslashes and a computer name, then press Enter.")}</small>}</form>{query&&!networkQuery&&<div className="search-results"><b>{results.length} {t("results")}</b>{results.map(d=><button key={d.id} onClick={()=>{if(d.date){setMonth(d.date.slice(0,7));setSelected(d.date);}if(d.kind==='repeat'){setPanel('repeats');setRight(true);}else openNote(d);}}><small>{d.date||d.title}</small><span>{plainText(d.html).trim().slice(0,75)}</span></button>)}{!results.length&&<p>{t("No matching notes.")}</p>}</div>}<details className="sidebar-section" open><summary>{t("My calendars")}<Icon name="expand_more"/></summary><label className="calendar-toggle"><input type="checkbox" checked={work} onChange={e=>setWork(e.target.checked)}/><span>{t("Work notes")}</span><small>{Object.values(docs).filter(d=>d.kind==='day'&&taskLayers(d).length).length}</small></label><label className="calendar-toggle holiday-toggle"><input type="checkbox" checked={holidaysOn} onChange={e=>setHolidaysOn(e.target.checked)}/><span>{t("Holidays in South Korea")}</span></label><small className="coverage">{t("Holiday dates: 2026–2027")}</small></details>{seed.review.length>0&&<button className="review-link" onClick={()=>setReview(true)}><Icon name="folder_open"/>{t("Imported notes to check")}<small>{seed.review.length}</small></button>}<FileSearchLauncher/><div className="local-info"><Icon name="check_circle"/><div><strong>{t("Only on this computer")}</strong><span>{t("No Google account connection")}</span></div></div><div className="backup-actions"><button onClick={exportBackup} disabled={!ready}><Icon name="download"/>{t("Export backup")}</button><button onClick={()=>backupInput.current.click()} disabled={!ready}><Icon name="upload"/>{t("Restore backup")}</button></div></aside>
    <section className="calendar-workspace" aria-label={t("Monthly calendar")}>
      <MonthBar month={month} title={monthName(month)} onMonth={jumpMonth} onStep={stepMonth} panels={panels}
        onToday={()=>{setMonth(TODAY.slice(0,7));setSelected(TODAY);requestAnimationFrame(()=>monthGrid.current?.querySelector('.today-number')?.scrollIntoView({block:'nearest'}));}}
        format={format} onFormat={()=>setFormat(!format)}/>
      <div className="format-toolbar" hidden={!format} aria-label={t("Text formatting")}><div className="toolbar-buttons">{[['format_bold','Bold selected text','bold'],['format_italic','Italic selected text','italic'],['format_underlined','Underline selected text','underline']].map(([icon,label,cmd])=><button key={cmd} title={t(label)} aria-label={t(label)} onMouseDown={e=>e.preventDefault()} onClick={()=>command(cmd)}><Icon name={icon}/></button>)}</div><select aria-label={t("Font size")} title={t("Font size")} value={fontSize} onChange={e=>{setFontSize(e.target.value);sizeText(e.target.value);}}>{[10,12,14,16,18,22,28].map(n=><option key={n}>{n}</option>)}</select><ColorPalette value={paletteColor} mode={activeColorMode} onChange={chooseTextColor}/><button title={t("Add picture")} aria-label={t("Add picture")} onMouseDown={e=>e.preventDefault()} onClick={()=>picInput.current.click()}><Icon name="image"/></button><button title={t("Insert a table")} aria-label={t("Insert a table")} onMouseDown={e=>e.preventDefault()} onClick={()=>{const a=restore();if(a)insert(`<table><tbody><tr><td>${t('Item')}</td><td>${t('Details')}</td></tr><tr><td><br></td><td><br></td></tr></tbody></table><p><br></p>`,a.doc,a.el);}}><Icon name="table_chart"/></button>{photoSelected&&<div className="picture-controls"><span>{t("Picture:")}</span>{[['S',100],['M',240],['L',480]].map(([s,w])=><button key={s} onMouseDown={e=>e.preventDefault()} onClick={()=>pictureSize(w)}>{t(s)}</button>)}<button aria-label={t("Remove selected picture")} title={t("Remove selected picture")} onMouseDown={e=>e.preventDefault()} onClick={removePicture}><Icon name="delete"/></button></div>}<span className="editing-label">{active.current?.doc?.date?`${Number.isInteger(active.current.doc.layerIndex)?t('Task')+' '+(active.current.doc.layerIndex+1)+' · ':''}${fullDate(active.current.doc.date)}`:active.current?.doc?.title||t(activeLabel)}</span></div>
      <div className="month-paper"><div ref={monthGrid} key={month} className={`month-grid ${large?'large-cells':''}`} role="grid" aria-label={t(monthName(month))} style={{'--weeks':cells.length/7}}><div className="weekday week-column-title" role="columnheader" title={t("ISO week numbers")}>{t("WK")}</div>{weekdays.map(d=><div key={d} className="weekday" role="columnheader">{d.toUpperCase()}</div>)}{cells.map((d,index)=>{const k=keyOf(d);return <React.Fragment key={k}>{index%7===0&&<WeekNumber start={d} current={currentWeek}/>}<DayCell date={d} doc={dayDoc(k)} selected={selected} today={TODAY} month={month} holiday={holidaysOn?holidayMap.get(k):null} visible={work} reminders={orderList.byDate.get(k)} onOrderListDetails={setOrderListDetails} onSelect={setSelected} onOpen={viewTask} onAdd={(doc,team)=>team===true?requestTeamTask(doc):addTask(doc)} onComplete={completeTask} onDelete={requestTaskDelete} editorProps={editorProps}/></React.Fragment>;})}</div><TurningPage turn={turn}/><PageCorners onTurn={changeMonth} busy={!!turn}/></div><footer className="save-bar" data-save-status={status} role="status" aria-live="polite"><span className={status.startsWith('Could')?'save-error':''}><Icon name={status.startsWith('Could')?'warning_amber':'check_circle'}/>{t(status)}</span><span className="test-tag">{t("DEMO TEST")}</span><span className="native-save-guard" aria-hidden="true">{status==='Saving…'||status.startsWith('Could not save')?'Saving':''}</span><UpdateControl ready={ready} beforeDownload={beforeUpdateDownload}/><button className="page-sound-toggle" aria-label={t(pageSound?'Turn page sound off':'Turn page sound on')} title={t(pageSound?'Paper sound on':'Paper sound off')} aria-pressed={pageSound} onClick={()=>setPageSound(!pageSound)}><Icon name={pageSound?'volume_up':'volume_off'}/></button>{removedTask&&<button onClick={undoTaskDelete}>{t("Undo task deletion")}</button>}{removedMemo&&<button onClick={()=>{persist({...removedMemo,deleted:false});setRemovedMemo(null);}}>{t("Undo removed note")}</button>}</footer></section>
    {panel==='shipments'?<ShipmentsPanel documents={Object.values(docs).filter(d=>d.kind==='shipment'&&d.shipment)} month={month} selected={selected} ready={ready} onSave={saveShipment} onDelete={doc=>persist({...doc,deleted:true})} onFlush={flushShipmentSaves} onClose={()=>setRight(false)}/>:panel==='repeats'?<RepeatsPanel rules={repeatRules} selected={selected} ready={ready} onClose={()=>setRight(false)} onSave={saveRepeat} onStop={stopRepeat} onDelete={deleteRepeat} fullDays={fullRepeatDays}/>:panel==='notes'?<aside className="right-sidebar" aria-label={t("Reference notes")}><div className="notes-heading"><div><h2>{t("Notes")}</h2></div><IB icon="close" label={t("Close notes panel")} onClick={()=>setRight(false)}/></div><div className="note-tabs"><button className={scope==='month'?'active':''} onClick={()=>setScope('month')}>{t("This month")}</button><button className={scope==='permanent'?'active':''} onClick={()=>setScope('permanent')}><Icon name="push_pin"/>{t("Permanent")}</button></div><button className="take-note" onClick={newMemo} disabled={!ready}><Icon name="add"/>{t("New note")}</button><div className="memo-list">{memos.map(doc=><article className="memo-card" key={doc.id}><div className="memo-card-title"><input aria-label={t(`Title for ${doc.id}`)} value={doc.title||''} onChange={e=>persist({...doc,title:e.target.value})}/><IB icon="push_pin" label={t(doc.pinned?'Unpin note':'Keep this note in every month')} onClick={()=>persist({...doc,pinned:!doc.pinned})}/></div><Editor doc={doc} compact {...editorProps}/><div className="memo-card-footer"><span>{imageCount(doc.html)?t(`${imageCount(doc.html)} pictures`):''}</span><IB icon="delete" label={t(`Delete ${doc.title||'note'}`)} onClick={()=>{setRemovedMemo(doc);persist({...doc,deleted:true});}}/><button onClick={()=>openNote(doc)} aria-label={t(`Expand ${doc.title}`)} title={t(`Expand ${doc.title}`)}>{t("Open note")}<Icon name="open_in_full"/></button></div></article>)}{!memos.length&&<div className="empty-notes"><div className="note-art" aria-hidden="true"><i/><b/><span/></div><strong>{t(scope==='permanent'?'No pinned notes':'No notes this month')}</strong><p>{t(scope==='permanent'?'Pinned reference notes stay here in every month.':'Keep reminders, reference tables and screenshots beside this month.')}</p></div>}</div><p className="notes-hint">{t("Paste with Ctrl+V. Open a note for more room.")}</p></aside>:<TasksPanel doc={dayDoc(selected)} weekDocs={weekDates.map(dayDoc)} orderListDates={orderList.byDate} onOrderListDetails={setOrderListDetails} ready={ready} today={TODAY} tomorrow={keyOf(new Date(dateOf(TODAY).getTime()+86400000))} onDate={value=>{setSelected(value);setMonth(value.slice(0,7));}} onClose={()=>setRight(false)} onOpen={viewTask} onAdd={(doc,team)=>team===true?requestTeamTask(doc):addTask(doc)} onComplete={completeTask} onDelete={requestTaskDelete} TaskCheck={TaskCheck}/>}
    <nav className="right-rail" aria-label={t("Workspace panels")}><IB icon="sticky_note_2" label={t("Show notes")} aria-pressed={right&&panel==='notes'} onClick={()=>{setRight(panel!=='notes'||!right);setPanel('notes');}}/><IB icon="check_circle" label={t("Show tasks")} aria-pressed={right&&panel==='tasks'} onClick={()=>{setRight(panel!=='tasks'||!right);setPanel('tasks');}}/><button className={`icon-button ${panel==='repeats'&&right?'selected':''}`} aria-label={t('Show repeats')} title={t('Cron jobs · Repeating tasks')} aria-pressed={panel==='repeats'&&right} onClick={()=>{if(panel==='repeats')setRight(!right);else{setPanel('repeats');setRight(true);}}}><Icon name="repeat"/></button><button className={`icon-button ${panel==='shipments'&&right?'selected':''}`} aria-label={t('Show shipments')} title={t('Shipments')} aria-pressed={panel==='shipments'&&right} onClick={()=>{setRight(panel!=='shipments'||!right);setPanel('shipments');}}><Icon name="local_shipping"/></button></nav>
    <input ref={picInput} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden aria-label={t("Choose picture file")} onChange={chooseImage}/><input ref={backupInput} type="file" accept="application/json,.json" hidden aria-label={t("Choose backup file")} onChange={importBackup}/>
    {modalDoc&&<dialog ref={dialog} className="note-dialog" onKeyDown={e=>{if(e.ctrlKey&&e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();saveAndCloseEditor();}}} aria-label={t("Full note")} onCancel={e=>{e.preventDefault();closeEditor();}}><div className="dialog-title"><div><span>{modalDoc.kind==='day'?(Number.isInteger(modalDoc.layerIndex)?t('TASK')+' '+(modalDoc.layerIndex+1):t('FULL DAY')):t('REFERENCE NOTE')}</span><h2>{modalDoc.date?fullDate(modalDoc.date):modalDoc.title||t('New note')}</h2><p>{t("Autosaved on this computer")}</p></div><div className="dialog-title-actions">{modalDoc.kind==='day'&&Number.isInteger(modalDoc.layerIndex)&&<><TeamTaskToggle doc={modalOwner} index={modalDoc.layerIndex} onChange={markTeamTask} enabled={ready}/><TaskCheck doc={modalOwner} index={modalDoc.layerIndex} onChange={completeTask} enabled={ready} showLabel/></>}<IB icon="close" label={t("Close full note")} onClick={closeEditor} disabled={savingEditor}/></div></div>{modalDoc.kind==='day'&&(Number.isInteger(modalDoc.layerIndex)?isTeamTask(modalOwner,modalDoc.layerIndex):taskLayers(modalOwner).some((_,i)=>isTeamTask(modalOwner,i)))&&<TeamDraftNotice/>}<div className="dialog-tip">{t("Type here or paste a screenshot with Ctrl+V. Drag a picture’s bottom-right corner to resize.")}</div>
      <div className="format-toolbar" aria-label={t("Full note formatting")}>{[['format_bold','Bold selected text','bold'],['format_italic','Italic selected text','italic'],['format_underlined','Underline selected text','underline']].map(([icon,label,cmd])=><button key={cmd} aria-label={t(label)} title={t(label)} onMouseDown={e=>e.preventDefault()} onClick={()=>command(cmd)}><Icon name={icon}/></button>)}<select aria-label={t("Font size")} title={t("Font size")} value={fontSize} onChange={e=>{setFontSize(e.target.value);sizeText(e.target.value);}}>{[10,12,14,16,18,22,28].map(n=><option key={n}>{n}</option>)}</select><ColorPalette value={paletteColor} mode={activeColorMode} onChange={chooseTextColor}/><button aria-label={t("Add picture")} title={t("Add picture")} onMouseDown={e=>e.preventDefault()} onClick={()=>picInput.current.click()}><Icon name="image"/></button><button aria-label={t("Insert a table")} title={t("Insert a table")} onMouseDown={e=>e.preventDefault()} onClick={()=>{const a=restore();if(a)insert(`<table><tbody><tr><td>${t('Item')}</td><td>${t('Details')}</td></tr><tr><td><br></td><td><br></td></tr></tbody></table><p><br></p>`,a.doc,a.el);}}><Icon name="table_chart"/></button>{photoSelected&&<div className="picture-controls"><span>{t("Picture:")}</span>{[['Small',100],['Medium',240],['Large',480]].map(([s,w])=><button key={s} onMouseDown={e=>e.preventDefault()} onClick={()=>pictureSize(w)}>{t(s)}</button>)}<button aria-label={t("Remove selected picture")} title={t("Remove selected picture")} onMouseDown={e=>e.preventDefault()} onClick={removePicture}><Icon name="delete"/></button></div>}</div>
      {modalDoc.kind==='day'&&!Number.isInteger(modalDoc.layerIndex)?<div className="full-day-tasks">{(taskLayers(modalOwner).length?taskLayers(modalOwner):['']).map((_,index)=><section className={`full-day-task task-${index%PREVIEW_TASKS+1} ${isTeamTask(modalOwner,index)?'team-task-card':''}`} style={{'--task-text-color':taskTextColor(modalOwner,index)}} key={index}><div className="full-day-task-heading">{taskLayers(modalOwner).length>index?<button className="full-day-preview" disabled={savingEditor} title={t("More")} onClick={()=>viewTask(modalOwner,index)}><strong>{t("Task")} {index+1}</strong><Icon name="open_in_full"/></button>:<strong>{t("Task")} {index+1}</strong>}<div className="full-day-task-actions"><TeamTaskToggle doc={modalOwner} index={index} onChange={markTeamTask} enabled={ready&&taskLayers(modalOwner).length>index}/>{taskLayers(modalOwner).length>0&&<><TaskCheck doc={modalOwner} index={index} onChange={completeTask} enabled={ready} showLabel/><button className="delete-task-button" aria-label={t(`Delete task ${index+1} for ${modalOwner.date}`)} title={t(`Delete task ${index+1} for ${modalOwner.date}`)} onClick={()=>requestTaskDelete(modalOwner,index)}><Icon name="delete"/>{t("Delete")}</button></>}</div></div><Editor doc={layerDocument(modalOwner,index)} {...editorProps} placeholder={t("Type your task or paste a screen capture…")}/></section>)}</div>:<Editor key={modalDoc.id+'-full'} doc={modalDoc} {...editorProps} placeholder={t("Type your note, paste a table, or paste a screen capture…")}/>}{modalDoc.source&&<div className="source-label">{t("Original Excel box:")} {modalDoc.source}</div>}<div className="dialog-bottom"><div className="dialog-save-actions">{modalDoc.kind==='day'&&Number.isInteger(modalDoc.layerIndex)&&taskLayers(modalOwner).length>modalDoc.layerIndex&&<button className="delete-task-button" onClick={()=>requestTaskDelete(modalOwner,modalDoc.layerIndex)}><Icon name="delete"/>{t("Delete task")}</button>}<span>{t(status)}</span></div><div className="dialog-close-actions"><button className="primary-button" disabled={!ready||savingEditor} title={t("Save & Close")+" (Ctrl+Enter)"} aria-keyshortcuts="Control+Enter" onClick={saveAndCloseEditor}>{t(savingEditor?"Saving…":"Save & Close")}</button><button className="primary-button editor-close-button" disabled={savingEditor} onClick={closeEditor}>{t("Close")}</button></div></div></dialog>}
    {preview&&<TaskPreview owner={docs[preview.id]} index={preview.index} dateLabel={fullDate(docs[preview.id].date)}
      TaskCheck={TaskCheck} onComplete={completeTask} onClose={()=>setPreview(null)}
      onEdit={()=>{setPreview(null);openNote(docs[preview.id],preview.index);}} onMove={changeTaskDate}/>}
    {teamSetup&&<TeamModeDialog enabled={teamMode} onEnable={enableTeamMode} onClose={()=>setTeamSetup(null)}/>}
    {orderListSettings&&orderList.state&&<OrderListSettings orderList={orderList} onClose={()=>setOrderListSettings(false)}/>}
    {orderListDetails&&<OrderListDetails selection={orderListDetails} orderList={orderList} onClose={()=>setOrderListDetails(null)} onMoved={date=>{setSelected(date);setMonth(date.slice(0,7));}}/>}
    {deleteRequest&&<DeleteTaskDialog request={deleteRequest} onCancel={()=>setDeleteRequest(null)} onConfirm={confirmTaskDelete}/>}
    {help&&<div className="modal-backdrop"><section className="info-dialog" role="dialog" aria-label={t("How to use Sunny Calendar")}><IB icon="close" label={t("Close help")} onClick={()=>setHelp(false)}/><h2>{t("Your own calendar workspace")}</h2><ol><li>{t("Click a card and type, just like a spreadsheet. Use the always-visible + on the date to add a task. The date box previews four cards. Click the date number or more tasks to see and edit the full day.")}</li><li>{t("Personal tasks start red; team drafts start green. Check a task when finished to turn it black. Uncheck to reopen it in its previous color. Each task saves its own status.")}</li><li>{t("Use Bold or Size for selected text. For an unfinished team draft, click inside it and choose a color for the whole task. Completed tasks stay black. Personal tasks keep red/black colors; reference notes allow selected-text colors.")}</li><li>{t("Copy a screen capture, click a date or note, and press Ctrl+V.")}</li><li>{t("Click a picture, then drag its bottom-right corner to resize. Each card shows two lines. Use its More button to see the full task, or click the date number to see the whole day.")}</li><li>{t("Use the right Notes panel for monthly or permanent references.")}</li><li>{t("Use the trash button on a task or Delete task inside More. Confirm Delete this task?, or choose Cancel. Undo task deletion restores the most recently deleted task until you close or reload the app.")}</li><li>{t("The single + adds a personal task. The raised green ++ adds a team draft with a bold outline. Team drafts stay on this computer until coworker sync is connected.")}</li><li>{t("Use Export backup regularly. It includes text and pictures.")}</li><li>{t("Click either top corner to flip upward to the next month, or either bottom corner to flip downward to the previous month. The speaker button switches the page-turn sound on or off.")}</li><li>{t("Use Eng / Kor at the top right to change the language. Your task and memo text stays unchanged.")}</li><li>{t("Click Aa above the calendar for formatting. Focus hides both side panels. Click again to bring them back.")}</li></ol><p>{t("This demo starts with fictional ABC Company and XYZ Company tasks and memos. You can edit or delete all examples. It does not connect to Google Calendar.")}</p><p>{t("The launcher saves notes and pictures in this app’s local-data folder. Keep the folder and export backups regularly.")}</p><button className="primary-button" onClick={()=>setHelp(false)}>{t("Got it")}</button></section></div>}
    {review&&<div className="modal-backdrop"><section className="review-dialog" role="dialog" aria-label={t("Imported notes to check")}><div className="dialog-title"><div><h2>{t("Imported notes to check")}</h2><p>{t("Copied or uncertain Excel boxes kept out of the dated import.")}</p></div><IB icon="close" label={t("Close imported notes")} onClick={()=>setReview(false)}/></div>{seed.review.map((e,i)=><article key={i}><strong>{e.date} · {e.sheet}</strong><small>{e.flags.map(t).join(' · ')}</small><pre>{e.text}</pre></article>)}</section></div>}
  </div>;
}

export function App(){return <LanguageProvider><DesktopToolsProvider><CalendarApp/></DesktopToolsProvider></LanguageProvider>;}
