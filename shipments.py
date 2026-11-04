"""Shipment Excel LOCAL TEST. The configured source is read/copied, never opened for writing."""
from pathlib import Path
from datetime import date,timedelta,datetime,timezone
import hashlib,json,os,re,shutil,subprocess,tempfile,threading,time,uuid

REGIONS=('SA','SE','SU')
CHECKS=('shipped','documents','customer','ap')
LOCK=threading.Lock()
PLANS={}

def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def canonical(value):return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def folder(data):
    result=Path(data)/'shipment-test'
    if result.is_symlink():raise ValueError('The test folder must be local.')
    result.mkdir(parents=True,exist_ok=True)
    return result
def copy_path(data):return folder(data)/'Shipment-Test-Copy.xls'
def read_json(path,default):
    try:return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError,ValueError):return default
def write_json(path,value):
    path=Path(path);tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8');tmp.replace(path)

def validate_record(doc):
    s=doc.get('shipment',{})
    if not isinstance(s,dict) or not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',str(s.get('month',''))):raise ValueError('Choose a shipment month.')
    if s.get('region') not in REGIONS or type(s.get('number')) is not int or not 1<=s['number']<=999:raise ValueError('Choose a region and invoice number from 1 to 999.')
    try:d=date.fromisoformat(s.get('date',''))
    except (ValueError,TypeError):raise ValueError('Choose a valid shipment date.')
    if d.isoformat()[:7]!=s['month']:raise ValueError('The shipment date must be in the selected month.')
    for key in ('company','carrier'):
        value=s.get(key)
        if not isinstance(value,str) or not value.strip() or len(value)>120 or any(c in value for c in '\x00\r\n'):raise ValueError('Enter a company and carrier.')
    return s
def invoice(s):return f"{s['region']}-{s['month'][2:4]}-{s['month'][5:7]}-{s['number']:02d}"
def month_records(documents,month):
    result=[];seen=set()
    for doc in documents:
        if doc.get('kind')!='shipment' or doc.get('deleted') or doc.get('shipment',{}).get('month')!=month:continue
        s=validate_record(doc);key=invoice(s)
        if key in seen:raise ValueError('Two shipments use the same invoice number. Correct the duplicate first.')
        seen.add(key);result.append({'id':doc['id'],**s,'invoice':key})
    return sorted(result,key=lambda s:(s['region'],s['number']))

def excel(path,action='inspect',writes=None):
    if os.name!='nt':raise ValueError('Excel testing requires the installed Windows app and Microsoft Excel.')
    path=Path(path).resolve()
    if path.name!='Shipment-Test-Copy.xls':raise ValueError('Only the local shipment test copy is supported.')
    script=Path(__file__).with_name('shipment_excel.ps1').read_text(encoding='utf-8-sig')
    command=str(Path(os.environ.get('WINDIR',r'C:\Windows'))/'System32/WindowsPowerShell/v1.0/powershell.exe')
    request={'path':str(path),'action':action,'writes':writes or []}
    try:
        proc=subprocess.run([command,'-NoProfile','-NonInteractive','-Command',script],input=json.dumps(request,ensure_ascii=False).encode('utf-8'),stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=90,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        result=json.loads(proc.stdout.decode('utf-8-sig').strip())
    except subprocess.TimeoutExpired:raise ValueError('Excel did not finish. Keep the calendar open and try again after closing the test copy.')
    except (ValueError,OSError):raise ValueError('Excel could not read the test copy. Check that Microsoft Excel is installed.')
    if proc.returncode or result.get('error'):raise ValueError(result.get('error') or 'Excel could not update the test copy.')
    return result

def source_path(value):
    if not isinstance(value,str) or len(value)>1024 or any(c in value for c in '\x00\r\n"'):raise ValueError('Enter the full path of the source .xls workbook.')
    p=Path(value.strip())
    if not p.is_absolute() or p.suffix.lower()!='.xls' or not p.is_file():raise ValueError('Choose an existing .xls source workbook.')
    return p

def prepare(data,value):
    with LOCK:
        target=copy_path(data)
        if target.exists():
            if not (folder(data)/'inspection.json').exists():
                info=excel(target);write_json(folder(data)/'inspection.json',{'hash':digest(target),'info':info});return state(data)
            raise ValueError('A test copy already exists. It will not be replaced.')
        source=source_path(value);root=folder(data)
        snapshot=root/'Source-Snapshot.xls'
        # Copy bytes only. Excel never opens the source network path.
        shutil.copyfile(source,snapshot);shutil.copyfile(snapshot,target)
        meta={'source':str(source),'sourceHash':digest(snapshot),'createdAt':datetime.now(timezone.utc).isoformat()}
        write_json(root/'source.json',meta)
        info=excel(target);write_json(root/'inspection.json',{'hash':digest(target),'info':info})
        return state(data)

def inspection(data):
    path=copy_path(data)
    if not path.exists():raise ValueError('Create the local Excel test copy first.')
    hashed=digest(path);cached=read_json(folder(data)/'inspection.json',{})
    if cached.get('hash')==hashed:return cached['info'],hashed
    info=excel(path);write_json(folder(data)/'inspection.json',{'hash':hashed,'info':info});return info,hashed

def state(data):
    root=folder(data);meta=read_json(root/'source.json',{});cached=read_json(root/'inspection.json',{})
    companies=sorted({str(row['values'][0]).strip() for table in cached.get('info',{}).get('tables',[]) for row in table['rows'] if row['values'][0]})
    ledger=read_json(root/'ledger.json',{})
    numbers={}
    for table in cached.get('info',{}).get('tables',[]):
        match=re.fullmatch(r'(SA|SE|SU)\((\d{4})\.(\d{1,2})월\)',table['name'])
        if match:numbers[f'{match[2]}-{int(match[3]):02d}-{match[1]}']=[row['number'] for row in table['rows'] if any(v not in (None,'') for v in row['values'])]
    return {'ready':copy_path(data).exists() and bool(cached),'source':meta.get('source',''),'copy':str(copy_path(data)) if copy_path(data).exists() else '',
        'companies':companies,'numbers':numbers,'written':{value['id']:key for key,value in ledger.items()},'testOnly':True}

def row_values(s,info):
    epoch=date(1904,1,1) if info.get('date1904') else date(1899,12,30)
    return [s['company'].strip(),(date.fromisoformat(s['date'])-epoch).days,s['carrier'].strip()]
def normalized(values):return [str(v).strip() if isinstance(v,str) else None if v=='' else v for v in values]

def make_plan(records,info,ledger,month=None):
    actions=[];writes=[];conflicts=[]
    active_ids={s['id'] for s in records}
    for s in records:
        sheet=f"{s['region']}({int(s['month'][:4])}.{int(s['month'][5:])}월)"
        table=next((t for t in info['tables'] if t['name']==sheet),None)
        row=next((r for r in table['rows'] if r['number']==s['number']),None) if table else None
        key=s['invoice'];desired=row_values(s,info);old=ledger.get(key)
        moved=any(v['id']==s['id'] and k!=key for k,v in ledger.items())
        error=''
        if moved:error='This shipment was already written with a different invoice number.'
        elif not row:error='The matching numbered row or monthly tab is missing in the test copy.'
        elif any(row['formulas']):error='The target row contains formulas and will not be overwritten.'
        elif old and old['id']!=s['id'] and old['id'] in active_ids:error='This invoice number belongs to another saved shipment.'
        elif normalized(row['values'])!=normalized(desired) and any(v not in (None,'') for v in row['values']) and (not old or normalized(old['values'])!=normalized(row['values'])):error='This numbered row already contains different data. It will not be overwritten.'
        if error:conflicts.append({'invoice':key,'reason':error});continue
        action='unchanged' if normalized(row['values'])==normalized(desired) else 'update' if old else 'add'
        entry={'invoice':key,'id':s['id'],'sheet':sheet,'number':s['number'],'date':s['date'],'row':row['row'],'before':row['values'],'values':desired,'action':action}
        actions.append(entry)
        if action!='unchanged':writes.append(entry)
    # Only rows claimed by this app can be cleared. Never infer ownership from a blank UI.
    month=month or (records[0]['month'] if records else None)
    active_keys={s['invoice'] for s in records}
    for key,old in ledger.items():
        if not month or key in active_keys:continue
        match=re.fullmatch(r'(SA|SE|SU)-(\d{2})-(\d{2})-(\d{2,3})',key)
        if not match or f'{match[2]}-{match[3]}'!=month[2:]:continue
        region=match[1];number=int(match[4]);sheet=f'{region}({int(month[:4])}.{int(month[5:])}월)'
        table=next((t for t in info['tables'] if t['name']==sheet),None)
        row=next((r for r in table['rows'] if r['number']==number),None) if table else None
        if not row or any(row['formulas']):
            conflicts.append({'invoice':key,'reason':'The deleted shipment row is missing or contains formulas. It will not be cleared.'});continue
        occupied=any(v not in (None,'') for v in row['values'])
        if occupied and normalized(row['values'])!=normalized(old['values']):
            conflicts.append({'invoice':key,'reason':'The deleted shipment row was changed in Excel. It will not be cleared.'});continue
        entry={'invoice':key,'id':old['id'],'sheet':sheet,'number':number,'date':'','row':row['row'],'before':row['values'],'values':[None,None,None],'action':'remove'}
        actions.append(entry)
        if occupied:writes.append(entry)
    return {'actions':actions,'writes':writes,'conflicts':conflicts}

def applied_ledger(root,actions):
    ledger=read_json(root/'ledger.json',{})
    for item in actions:
        if item['action']=='remove':ledger.pop(item['invoice'],None)
        else:ledger[item['invoice']]={'id':item['id'],'values':item['values']}
    write_json(root/'ledger.json',ledger)

def counts(plan):
    return {name:sum(a['action']==action for a in plan['actions']) for name,action in [('added','add'),('updated','update'),('unchanged','unchanged'),('removed','remove')]}

def preview(data,documents,month):
    with LOCK:
        if callable(documents):documents=documents()
        records=month_records(documents,month)
        if not isinstance(month,str) or not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',month):raise ValueError('Choose a shipment month.')
        info,hashed=inspection(data);plan=make_plan(records,info,read_json(folder(data)/'ledger.json',{}),month)
        token=uuid.uuid4().hex
        PLANS[token]={'root':str(Path(data).resolve()),'month':month,'hash':hashed,'records':canonical(records),'plan':plan,'created':time.monotonic()}
        for key in list(PLANS):
            if time.monotonic()-PLANS[key]['created']>600:del PLANS[key]
        return {**plan,'token':token,'copy':str(copy_path(data)),'testOnly':True}

def apply(data,documents,token):
    with LOCK:
        saved=PLANS.pop(token,None)
        if not saved or saved['root']!=str(Path(data).resolve()) or time.monotonic()-saved['created']>600:raise ValueError('The preview expired. Review the Excel update again.')
        target=copy_path(data);plan=saved['plan'];root=folder(data)
        if plan['conflicts']:raise ValueError('Resolve the conflicts before updating the test copy.')
        get_documents=documents if callable(documents) else lambda:documents
        records=month_records(get_documents(),saved['month'])
        if canonical(records)!=saved['records'] or digest(target)!=saved['hash']:raise ValueError('The shipments or test copy changed. Review the update again.')
        if not plan['writes']:
            applied_ledger(root,plan['actions'])
            return {**counts(plan),'verified':True,'copy':str(target)}
        # Work on a disposable staged copy, then replace only the local test copy.
        backup=root/('Backup-'+datetime.now().strftime('%Y%m%d-%H%M%S-')+uuid.uuid4().hex[:6]+'.xls')
        shutil.copy2(target,backup)
        with tempfile.TemporaryDirectory(prefix='stage-',dir=root) as stage:
            staged=Path(stage)/'Shipment-Test-Copy.xls';shutil.copy2(target,staged)
            excel(staged,'write',plan['writes'])
            verified=excel(staged)
            for item in plan['writes']:
                table=next(t for t in verified['tables'] if t['name']==item['sheet']);row=next(r for r in table['rows'] if r['number']==item['number'])
                if normalized(row['values'])!=normalized(item['values']):raise ValueError('Excel verification failed. The previous test copy is still safe.')
            if canonical(month_records(get_documents(),saved['month']))!=saved['records']:raise ValueError('The shipments changed during the update. Review again.')
            if digest(target)!=saved['hash']:raise ValueError('The test copy changed during the update. Review again.')
            try:os.replace(staged,target)
            except PermissionError:raise ValueError('Close the test copy in Excel, then review and try again.')
        applied_ledger(root,plan['actions']);write_json(root/'inspection.json',{'hash':digest(target),'info':verified})
        return {**counts(plan),'verified':True,'copy':str(target),'backup':str(backup)}

def handle_post(path,payload,data,documents):
    if path.endswith('/prepare'):return prepare(data,payload.get('source',''))
    if path.endswith('/preview'):return preview(data,documents,payload.get('month',''))
    if path.endswith('/apply'):return apply(data,documents,payload.get('token',''))
    if path.endswith('/open'):
        target=copy_path(data)
        if not target.exists():raise ValueError('Create the local Excel test copy first.')
        os.startfile(target);return {'opened':True}
    raise ValueError('Choose a valid shipment action.')
