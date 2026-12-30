import React, {useEffect, useRef, useState} from 'react';
import {useI18n} from './i18n';

// The toolbar and side rails share a rounded, single-weight icon set.
const paths = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  leftPanel: 'M6 4h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V7q0-3 3-3ZM9 4v16',
  rightPanel: 'M6 4h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V7q0-3 3-3Zm9 0v16',
  search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
  help_outline: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM9.3 9a2.7 2.7 0 1 1 4.45 2.1Q12 12.3 12 13.6M12 17h.01',
  settings:'M10 2h4l.55 2.3 1.14.47 2.02-1.22 2.74 2.74-1.22 2.02.47 1.14L22 10v4l-2.3.55-.47 1.14 1.22 2.02-2.74 2.74-2.02-1.22-1.14.47L14 22h-4l-.55-2.3-1.14-.47-2.02 1.22-2.74-2.74 1.22-2.02-.47-1.14L2 14v-4l2.3-.55.47-1.14-1.22-2.02 2.74-2.74 2.02 1.22 1.14-.47ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  chevron_left:'M14.5 6.5 9 12l5.5 5.5', chevron_right:'M9.5 6.5 15 12l-5.5 5.5',
  expand_more:'m6.5 9.5 5.5 5.5 5.5-5.5', close:'m6 6 12 12M6 18 18 6',
  add:'M12 5v14M5 12h14', check_circle:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM7.5 12l3.2 3.2 5.8-6.4',
  sticky_note_2:'M6 3h12q3 0 3 3v9l-6 6H6q-3 0-3-3V6q0-3 3-3Zm9 18v-4q0-2 2-2h4M7.5 8h9m-9 4h5',
  repeat:'M4 11V9q0-3 3-3h13m-3-3 3 3-3 3m3 4v2q0 3-3 3H4m3-3-3 3 3 3',
  local_shipping:'M3 17H2V6q0-1 1-1h11v12H8m6-9h4l4 5v4h-1.5M14 17h1.5m-7.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm12.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  focus:'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4',
  restore:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
  folder_open:'M3 16V6q0-2 2-2h4l3 3h7q2 0 2 2M3 19l2.7-8h16.8l-2.7 8H3Z',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v3q0 2 2 2h12q2 0 2-2v-3',
  upload:'M12 15V3M7 8l5-5 5 5M4 16v3q0 2 2 2h12q2 0 2-2v-3',
};
export function Icon({name}) {
  if (!paths[name]) return <img className="icon" src={`/icons/${name}.svg`} alt="" aria-hidden="true" draggable="false"/>;
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

// Shrinking a window never overwrites the user's normal sidebar choices.
export function usePanels(left, right, saveLeft, saveRight) {
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1099px)').matches);
  const [drawer, setDrawer] = useState(null);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1099px)');
    const resize = () => { setDrawer(null); setNarrow(media.matches); };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  const show = (side, value) => {
    if (narrow) setDrawer(value ? side : null);
    else {
      setFocus(false);
      (side === 'left' ? saveLeft : saveRight)(value);
    }
  };
  const focused = !narrow && (focus || (!left && !right));
  return {
    left: narrow ? drawer==='left' : left && !focus,
    right: narrow ? drawer==='right' : right && !focus,
    setLeft: value=>show('left',value), setRight: value=>show('right',value),
    drawer, narrow, focused, dismiss:()=>setDrawer(null),
    toggleFocus:()=>{
      if (!left && !right) {saveLeft(true); saveRight(true); setFocus(false);}
      else setFocus(!focus);
    }
  };
}

export function useDismiss(open, close) {
  const anchor = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = e => { if (!anchor.current?.contains(e.target)) close(); };
    const escape = e => { if (e.key==='Escape') { close(); anchor.current?.querySelector('[aria-expanded]')?.focus(); } };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return () => {
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  },[open,close]);
  return anchor;
}

export function MonthBar({month, title, onMonth, onStep, onToday, panels, format, onFormat}) {
  const {language,t} = useI18n();
  const picker=useRef(null);
  const year=month.slice(0,4);
  const focusLabel=t(panels.focused?'Exit focus':'Focus');
  return <div className="month-nav">
    <div className="month-title">
      <h1 key={month} aria-live="polite">{language==='ko'?<><span>{year}년</span> {+month.slice(5)}월</>:<>{title.slice(0,-5)} <span>{year}</span></>}</h1>
      <Icon name="expand_more"/>
      <input ref={picker} type="month" className="month-picker" aria-label={t('Choose month')} title={t('Choose month')} value={month}
        onClick={e=>{if(picker.current.showPicker){e.preventDefault();picker.current.showPicker();}}}
        onChange={e=>e.target.value&&onMonth(e.target.value)}/>
    </div>
    <div className="month-steps">
      <button aria-label={t('Previous month')} title={t('Previous month')} onClick={()=>onStep(-1)}><Icon name="chevron_left"/></button>
      <button className="go-today" onClick={onToday}>{t('Today')}</button>
      <button aria-label={t('Next month')} title={t('Next month')} onClick={()=>onStep(1)}><Icon name="chevron_right"/></button>
    </div>
    <div className="view-tools">
      <button className="format-switch" aria-expanded={format} aria-label={t('Text formatting')} title={t('Text formatting')}
        onMouseDown={e=>e.preventDefault()} onClick={onFormat}>Aa</button>
      {!panels.narrow&&<button className="focus-switch" aria-pressed={panels.focused} title={focusLabel} onClick={panels.toggleFocus}>
        <Icon name={panels.focused?'restore':'focus'}/>{focusLabel}
      </button>}
    </div>
  </div>;
}
