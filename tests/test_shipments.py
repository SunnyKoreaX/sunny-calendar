import importlib.util,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('shipment_tests',Path(__file__).resolve().parents[1]/'shipments.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def record(number=1,region='SE',**changes):
    return {'id':f'memo:shipment-sample-{region}-{number}','kind':'shipment','shipment':{'region':region,'month':'2026-11','number':number,'company':'SAMPLE ABC','carrier':'DHL','date':'2026-11-04','checks':{},**changes}}
def info():return {'date1904':False,'sheets':['SE(2026.11월)'],'tables':[{'name':'SE(2026.11월)','rows':[{'row':n+3,'number':n,'values':[None,None,None],'formulas':[False]*3} for n in range(1,4)]}]}

class ShipmentTests(unittest.TestCase):
    def test_keys_are_scoped_to_month_and_region_and_duplicates_block(self):
        self.assertEqual(m.month_records([record(),record(region='SA')],'2026-11')[0]['invoice'],'SA-26-11-01')
        with self.assertRaises(ValueError):m.month_records([record(),record()],'2026-11')
        self.assertEqual(m.month_records([record()],'2026-12'),[])
        with self.assertRaises(ValueError):m.validate_record(record(date='2026-12-01'))

    def test_preview_adds_only_target_row_and_never_overwrites_foreign_data(self):
        records=m.month_records([record()],'2026-11');snapshot=info()
        plan=m.make_plan(records,snapshot,{})
        self.assertEqual(len(plan['writes']),1);self.assertEqual(plan['writes'][0]['row'],4)
        self.assertEqual(plan['writes'][0]['values'][1],46330)
        snapshot['tables'][0]['rows'][0]['values']=['Existing company',1,'UPS']
        self.assertEqual(len(m.make_plan(records,snapshot,{})['conflicts']),1)

    def test_repeated_update_is_noop_and_owned_edits_update_in_place(self):
        records=m.month_records([record()],'2026-11');snapshot=info();values=m.row_values(records[0],snapshot)
        snapshot['tables'][0]['rows'][0]['values']=values
        ledger={records[0]['invoice']:{'id':records[0]['id'],'values':values}}
        self.assertEqual(m.make_plan(records,snapshot,ledger)['writes'],[])
        records[0]['carrier']='UPS';plan=m.make_plan(records,snapshot,ledger)
        self.assertEqual(plan['actions'][0]['action'],'update');self.assertEqual(plan['writes'][0]['row'],4)
        snapshot['tables'][0]['rows'][0]['values']=['Externally changed',1,'SF']
        self.assertTrue(m.make_plan(records,snapshot,ledger)['conflicts'])

    def test_formula_and_missing_sheet_and_changed_number_block(self):
        records=m.month_records([record()],'2026-11');snapshot=info()
        snapshot['tables'][0]['rows'][0]['formulas'][0]=True
        self.assertTrue(m.make_plan(records,snapshot,{})['conflicts'])
        self.assertTrue(m.make_plan(records,{'tables':[],'date1904':False},{})['conflicts'])
        self.assertTrue(m.make_plan(records,info(),{'SE-26-11-02':{'id':records[0]['id'],'values':[]}})['conflicts'])

    def test_changed_or_expired_previews_never_start_excel(self):
        with tempfile.TemporaryDirectory() as temp:
            data=Path(temp);m.copy_path(data).write_bytes(b'unchanged local test')
            records=[record()]
            with patch.object(m,'inspection',return_value=(info(),m.digest(m.copy_path(data)))):
                plan=m.preview(data,records,'2026-11')
            with patch.object(m,'excel') as excel:
                with self.assertRaises(ValueError):m.apply(data,[record(carrier='SF')],plan['token'])
                excel.assert_not_called()
            with self.assertRaises(ValueError):m.apply(data,records,'missing-token')

    def test_apply_stages_verifies_and_backs_up_only_local_copy(self):
        with tempfile.TemporaryDirectory() as temp:
            data=Path(temp);target=m.copy_path(data);target.write_bytes(b'original test bytes');records=[record()];snapshot=info()
            with patch.object(m,'inspection',return_value=(snapshot,m.digest(target))):plan=m.preview(data,records,'2026-11')
            def fake_excel(path,action='inspect',writes=None):
                self.assertNotEqual(Path(path),target)
                if action=='write':
                    Path(path).write_bytes(b'updated test bytes')
                    snapshot['tables'][0]['rows'][0]['values']=writes[0]['values']
                return snapshot
            with patch.object(m,'excel',side_effect=fake_excel):result=m.apply(data,records,plan['token'])
            self.assertTrue(result['verified']);self.assertEqual(result['added'],1)
            self.assertEqual(Path(result['backup']).read_bytes(),b'original test bytes')
            self.assertEqual(target.read_bytes(),b'updated test bytes')
            plan2=m.preview(data,records,'2026-11')
            with patch.object(m,'excel') as excel:
                self.assertEqual(m.apply(data,records,plan2['token'])['unchanged'],1);excel.assert_not_called()

    def test_deleted_rows_clear_only_owned_rows_in_the_selected_month(self):
        snapshot=info();values=['SAMPLE previous',46330,'DHL']
        snapshot['tables'][0]['rows'][1]['values']=values
        snapshot['tables'][0]['rows'][2]['values']=['Unrelated Excel row',1,'UPS']
        ledger={'SE-26-11-02':{'id':'deleted','values':values},'SE-26-10-01':{'id':'older','values':values}}
        plan=m.make_plan(m.month_records([record()],'2026-11'),snapshot,ledger,'2026-11')
        self.assertEqual([a['action'] for a in plan['actions']],['add','remove'])
        self.assertEqual(plan['writes'][1]['row'],5)
        self.assertEqual(plan['writes'][1]['values'],[None,None,None])
        self.assertFalse(plan['conflicts'])

    def test_deleted_row_changed_elsewhere_or_formula_is_never_cleared(self):
        snapshot=info();values=['SAMPLE previous',46330,'DHL']
        ledger={'SE-26-11-01':{'id':'deleted','values':values}}
        snapshot['tables'][0]['rows'][0]['values']=['Manual change',46330,'DHL']
        self.assertTrue(m.make_plan([],snapshot,ledger,'2026-11')['conflicts'])
        snapshot['tables'][0]['rows'][0]['values']=values
        snapshot['tables'][0]['rows'][0]['formulas'][0]=True
        self.assertTrue(m.make_plan([],snapshot,ledger,'2026-11')['conflicts'])

    def test_all_deleted_and_already_blank_rows_clean_up_ledger(self):
        with tempfile.TemporaryDirectory() as temp:
            data=Path(temp);target=m.copy_path(data);target.write_bytes(b'keep blank workbook')
            m.write_json(m.folder(data)/'ledger.json',{'SE-26-11-01':{'id':'deleted','values':['SAMPLE',46330,'DHL']}})
            with patch.object(m,'inspection',return_value=(info(),m.digest(target))):plan=m.preview(data,[],'2026-11')
            self.assertEqual(plan['actions'][0]['action'],'remove')
            with patch.object(m,'excel') as excel:result=m.apply(data,[],plan['token']);excel.assert_not_called()
            self.assertEqual(result['removed'],1)
            self.assertEqual(m.read_json(m.folder(data)/'ledger.json',None),{})
            self.assertEqual(target.read_bytes(),b'keep blank workbook')

    def test_deleted_invoice_number_can_be_reused_with_new_owned_data(self):
        snapshot=info();values=['SAMPLE previous',46330,'DHL'];snapshot['tables'][0]['rows'][0]['values']=values
        ledger={'SE-26-11-01':{'id':'old-deleted-id','values':values}}
        plan=m.make_plan(m.month_records([record()],'2026-11'),snapshot,ledger,'2026-11')
        self.assertFalse(plan['conflicts']);self.assertEqual(plan['actions'][0]['action'],'update')

    def test_failed_excel_verification_keeps_previous_copy(self):
        with tempfile.TemporaryDirectory() as temp:
            data=Path(temp);target=m.copy_path(data);target.write_bytes(b'keep me');records=[record()]
            with patch.object(m,'inspection',return_value=(info(),m.digest(target))):plan=m.preview(data,records,'2026-11')
            with patch.object(m,'excel',return_value=info()):
                with self.assertRaises(ValueError):m.apply(data,records,plan['token'])
            self.assertEqual(target.read_bytes(),b'keep me')

if __name__=='__main__':unittest.main()
