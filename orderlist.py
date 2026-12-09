"""Read a saved OrderList and keep its shipping reminders separate from calendar notes."""
from datetime import date, datetime, timedelta, timezone
from pathlib import Path, PurePosixPath
import json
import math
import posixpath
import re
import tempfile
import threading
import xml.etree.ElementTree as ET
import zipfile

SHEET = 'PO-List 2020~current'
MAIN = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
REL_ID = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
MAX_XML_SIZE = 64 * 1024 * 1024
SEOUL = timezone(timedelta(hours=9))
LOCK = threading.Lock()
DEFAULT = {'path': '', 'daily': False, 'lastAttempt': '', 'lastSuccess': '',
           'error': '', 'skipped': 0, 'reminders': [], 'shipped': {}, 'etdChanges': {}}


def xml_part(archive, name):
    info = archive.getinfo(name)
    if info.file_size > MAX_XML_SIZE:
        raise ValueError('The OrderList is too large to read.')
    content = archive.read(info)
    if b'<!DOCTYPE' in content or b'<!ENTITY' in content:
        raise ValueError('The workbook contains unsupported XML.')
    return content


def rich_text(element):
    if element is None:
        return ''
    return ''.join(text.text or '' for text in
                   element.findall(f'{MAIN}t') + element.findall(f'{MAIN}r/{MAIN}t'))


def cell_value(cell, shared_strings):
    kind = cell.get('t', 'n')
    raw = cell.findtext(MAIN + 'v', '')
    if kind == 'inlineStr':
        return rich_text(cell.find(MAIN + 'is'))
    if kind == 's':
        return shared_strings[int(raw)]
    if kind == 'e':
        return None
    return raw


def etd_date(value, epoch):
    if not value:
        return None
    try:
        try:
            serial = float(value)
        except ValueError:
            for pattern in ('%Y-%m-%d', '%Y/%m/%d', '%Y.%m.%d', '%Y-%m-%dT%H:%M:%S'):
                try:
                    result = datetime.strptime(value.strip(), pattern).date()
                    break
                except ValueError:
                    continue
            else:
                return None
        else:
            if not math.isfinite(serial):
                return None
            result = epoch + timedelta(days=math.floor(serial))
        return result.isoformat() if 2000 <= result.year <= 2199 else None
    except (OverflowError, ValueError):
        return None


def display_company(company):
    name, separator, code = company.rpartition('-')
    suffix = code.strip()
    if separator and name.strip() and (suffix.isdecimal() or
            re.fullmatch(re.escape(name.strip()) + r'\d+', suffix, re.IGNORECASE)):
        return name.strip()
    return company


def collect_reminders(rows, epoch):
    groups = {}
    skipped = 0
    for row_number, company, etd, balance in rows:
        company = ' '.join((company or '').split())
        if not company:
            continue
        try:
            remaining = float(balance)
            if not math.isfinite(remaining):
                raise ValueError()
        except (TypeError, ValueError):
            if etd or balance not in ('', None):
                raise ValueError(f'Check the remaining quantity in column U, row {row_number}.') from None
            continue
        if remaining <= 0:
            continue
        day = etd_date(etd, epoch)
        if not day:
            skipped += 1
            continue
        key = (company.casefold(), day[:7])
        group = groups.setdefault(key, {'company': company, 'title': 'SHIP-' + display_company(company), 'dates': set()})
        group['dates'].add(day)

    reminders = []
    for (company_key, month), group in groups.items():
        dates = sorted(group['dates'])
        reminders.append({**group, 'id': f'{month}:{company_key}', 'date': dates[0], 'dates': dates})
    return sorted(reminders, key=lambda row: (row['date'], row['company'].casefold())), skipped


def read_workbook(path):
    with zipfile.ZipFile(path, 'r') as archive:
        workbook = ET.fromstring(xml_part(archive, 'xl/workbook.xml'))
        sheet = next((s for s in workbook.findall(f'{MAIN}sheets/{MAIN}sheet') if s.get('name') == SHEET), None)
        if sheet is None:
            raise ValueError('The PO-List 2020~current sheet is missing.')
        properties = workbook.find(MAIN + 'workbookPr')
        epoch = date(1904, 1, 1) if properties is not None and properties.get('date1904') in ('1', 'true') else date(1899, 12, 30)
        relationships = ET.fromstring(xml_part(archive, 'xl/_rels/workbook.xml.rels'))
        target = next(r.get('Target', '') for r in relationships
                      if r.get('Id') == sheet.get(REL_ID) and r.get('TargetMode') != 'External')
        part = posixpath.normpath(target[1:] if target.startswith('/') else posixpath.join('xl', target))
        if not part.startswith('xl/') or PurePosixPath(part).suffix != '.xml':
            raise ValueError('The OrderList sheet cannot be read.')
        names = archive.namelist()
        strings = [rich_text(el) for el in ET.fromstring(xml_part(archive, 'xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in names else []
        root = ET.fromstring(xml_part(archive, part))

    cells_by_row = []
    header_found = False
    for row in root.findall(f'{MAIN}sheetData/{MAIN}row'):
        number = int(row.get('r', 0))
        values = {}
        for cell in row.findall(MAIN + 'c'):
            column = cell.get('r', '').rstrip('0123456789')
            if column in ('C', 'K', 'U'):
                values[column] = cell_value(cell, strings)
        selected = tuple(values.get(col, '') for col in ('C', 'K', 'U'))
        if number == 2:
            headers = tuple(' '.join((v or '').upper().split()).rstrip(' #') for v in selected)
            if headers != ('CUSTOMER', 'ETD', 'TOTAL'):
                raise ValueError('Check the workbook headers. Row 2 needs CUSTOMER in C, ETD in K, and TOTAL in U.')
            header_found = True
        elif number > 2 and selected[0]:
            cells_by_row.append((number, *selected))
    if not header_found:
        raise ValueError('The OrderList headers are missing.')
    return collect_reminders(cells_by_row, epoch)


def read_state(data):
    try:
        return {**DEFAULT, **json.loads((data / 'orderlist.json').read_text(encoding='utf-8'))}
    except (OSError, ValueError, TypeError):
        return DEFAULT.copy()


def save_state(data, value):
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=data, suffix='.tmp', delete=False) as file:
        temporary = Path(file.name)
        try:
            json.dump(value, file, ensure_ascii=False)
            file.close()
            temporary.replace(data / 'orderlist.json')
        finally:
            temporary.unlink(missing_ok=True)


def reminder_key(reminder_id, etd):
    return f'{etd}:{reminder_id}'


def active_reminders(state):
    changes = state['etdChanges']
    for row in state['reminders']:
        source_date = row['date']
        changed = changes.get(reminder_key(row['id'], source_date))
        yield {**row, 'date': changed, 'sourceDate': source_date} if changed else row


def visible(state):
    history = state['shipped']
    reminders = {reminder_key(row['id'], row['date']): row for row in active_reminders(state)}
    for key, row in history.items():
        reminders[key] = {**reminders.get(key, row), 'shipped': True}
    ordered = sorted(reminders.values(), key=lambda row: (row['date'], row['company'].casefold()))
    return {'file': Path(state['path']).name if state['path'] else '',
            **{key: state[key] for key in DEFAULT if key not in ('path', 'shipped', 'etdChanges', 'reminders')},
            'reminders': ordered}


def set_shipped(state, payload):
    desired = payload.get('shipped')
    reminder_id = payload.get('id')
    etd = payload.get('date')
    if not isinstance(desired, bool) or not isinstance(reminder_id, str) or not isinstance(etd, str):
        raise ValueError('Invalid shipping reminder.')
    key = reminder_key(reminder_id, etd)
    history = dict(state['shipped'])
    if desired and key not in history:
        current = next((row for row in active_reminders(state)
                        if row['id'] == reminder_id and row['date'] == etd), None)
        if current is None:
            raise ValueError('This shipping reminder has changed. Reopen it and try again.')
        history[key] = {**current, 'dates': [etd]}
    elif not desired:
        history.pop(key, None)
    state['shipped'] = history


def change_etd(state, payload):
    reminder_id = payload.get('id')
    previous = payload.get('date')
    requested = payload.get('newDate')
    if not isinstance(reminder_id, str) or not isinstance(previous, str) or not isinstance(requested, str):
        raise ValueError('Choose a valid date.')
    try:
        selected = date.fromisoformat(requested)
    except ValueError:
        raise ValueError('Choose a valid date.') from None
    if selected.isoformat() != requested or not 2000 <= selected.year <= 2199:
        raise ValueError('Choose a valid date.')
    if requested == previous:
        return
    history = dict(state['shipped'])
    old_key = reminder_key(reminder_id, previous)
    new_key = reminder_key(reminder_id, requested)
    current = next((row for row in active_reminders(state)
                    if row['id'] == reminder_id and row['date'] == previous), None)
    if current is None and old_key not in history:
        raise ValueError('This shipping reminder has changed. Reopen it and try again.')
    if new_key in history or any(row['id'] == reminder_id and row['date'] == requested
                                 for row in active_reminders(state)):
        raise ValueError('This reminder already exists on that date.')
    if current is not None:
        source_date = current.get('sourceDate', previous)
        source_key = reminder_key(reminder_id, source_date)
        changes = dict(state['etdChanges'])
        if requested == source_date:
            changes.pop(source_key, None)
        else:
            changes[source_key] = requested
        state['etdChanges'] = changes
    if old_key in history:
        moved = history.pop(old_key)
        history[new_key] = {**moved, 'date': requested, 'dates': [requested]}
        state['shipped'] = history


def refresh(state):
    state['lastAttempt'] = datetime.now(SEOUL).date().isoformat()
    try:
        state['reminders'], state['skipped'] = read_workbook(Path(state['path']))
    except (OSError, zipfile.BadZipFile, ET.ParseError, KeyError, IndexError, StopIteration, RuntimeError):
        state['error'] = 'Could not read the OrderList. Check that the saved file is available.'
    except ValueError as error:
        state['error'] = str(error)
    else:
        keys = {reminder_key(row['id'], row['date']) for row in state['reminders']}
        state['etdChanges'] = {key: changed for key, changed in state['etdChanges'].items() if key in keys}
        state.update(lastSuccess=datetime.now(SEOUL).isoformat(timespec='seconds'), error='')
    return state


def open_orderlist(data, launch):
    with LOCK:
        saved_path = read_state(data)['path']
    if not saved_path:
        raise ValueError('Choose an OrderList first.')
    target = Path(saved_path)
    if not target.is_absolute() or target.suffix.lower() != '.xlsx' or not target.is_file():
        raise ValueError('The linked OrderList could not be found.')
    try:
        launch(target)
    except OSError:
        raise ValueError('Could not open the linked OrderList in Excel.') from None
    return {'opened': True}


def handle(data, action, payload=None):
    with LOCK:
        state = read_state(data)
        if action == 'status':
            return visible(state)
        if action == 'link':
            target = Path(payload['path'])
            if not target.is_absolute() or target.suffix.lower() != '.xlsx':
                raise ValueError('Choose an Excel .xlsx OrderList.')
            same_file = bool(state['path']) and target == Path(state['path'])
            result = refresh({**DEFAULT, 'path': str(target), 'daily': state['daily'],
                              'shipped': state['shipped'] if same_file else {},
                              'etdChanges': state['etdChanges'] if same_file else {}})
            if result['error']:
                return {**visible(state), 'error': result['error']}
            state = result
        elif action == 'settings':
            if not state['path'] or not isinstance(payload.get('daily'), bool):
                raise ValueError('Choose an OrderList first.')
            state['daily'] = payload['daily']
        elif action == 'shipped':
            set_shipped(state, payload)
        elif action == 'change-etd':
            change_etd(state, payload)
        elif action in ('startup', 'refresh'):
            today = datetime.now(SEOUL).date().isoformat()
            if not state['path'] or (action == 'startup' and (not state['daily'] or state['lastAttempt'] == today)):
                return visible(state)
            refresh(state)
        else:
            raise ValueError('Unknown OrderList action.')
        save_state(data, state)
        return visible(state)
