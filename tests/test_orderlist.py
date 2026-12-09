from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import importlib.util

_spec = importlib.util.spec_from_file_location('orderlist', Path(__file__).resolve().parents[1] / 'orderlist.py')
orderlist = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(orderlist)


class ShippedReminderTest(unittest.TestCase):
    def test_each_etd_has_its_own_shipped_mark(self):
        first = {'id': '2026-12:sample', 'title': 'SHIP-SAMPLE', 'company': 'SAMPLE',
                 'date': '2026-12-10', 'dates': ['2026-12-10', '2026-12-16']}
        later = {**first, 'date': '2026-12-16', 'dates': ['2026-12-16']}
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder)
            # An existing link created before the Shipped field was added.
            initial = {key: value for key, value in orderlist.DEFAULT.items() if key != 'shipped'}
            orderlist.save_state(data, {**initial, 'path': str(data/'sample.xlsx'), 'reminders': [first]})
            def mark(row, shipped):
                return orderlist.handle(data, 'shipped', {'id':row['id'], 'date':row['date'], 'shipped':shipped})
            with patch.object(orderlist, 'read_workbook') as read:
                self.assertTrue(mark(first, True)['reminders'][0]['shipped'])
                read.assert_not_called()
                self.assertTrue(orderlist.handle(data,'status')['reminders'][0]['shipped'])
                self.assertNotIn('shipped', mark(first, False)['reminders'][0])
                mark(first, True)
            with patch.object(orderlist, 'read_workbook', return_value=([later], 0)):
                after_refresh = orderlist.handle(data, 'refresh')['reminders']
            self.assertEqual([(row['date'], row.get('shipped', False)) for row in after_refresh],
                             [('2026-12-10',True),('2026-12-16',False)])
            self.assertEqual(mark(first, False)['reminders'], [later])
            with self.assertRaisesRegex(ValueError, 'has changed'):
                mark(first, True)

    def test_etd_edit_moves_the_reminder_without_reading_excel(self):
        original = {'id': '2026-12:sample', 'title': 'SHIP-SAMPLE', 'company': 'SAMPLE',
                    'date': '2026-12-10', 'dates': ['2026-12-10', '2026-12-16']}
        later = {**original, 'date': '2026-12-16', 'dates': ['2026-12-16']}
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder)
            orderlist.save_state(data, {**orderlist.DEFAULT, 'path': str(data/'sample.xlsx'), 'reminders': [original]})
            args = {'id': original['id'], 'date': original['date'], 'newDate': '2027-01-03'}
            with patch.object(orderlist, 'read_workbook') as read:
                moved = orderlist.handle(data, 'change-etd', args)['reminders']
                self.assertEqual(len(moved), 1)
                self.assertEqual(moved[0]['date'], '2027-01-03')
                self.assertEqual(moved[0]['sourceDate'], original['date'])
                read.assert_not_called()
                with self.assertRaisesRegex(ValueError, 'valid date'):
                    orderlist.handle(data, 'change-etd', {**args, 'newDate':'2027-02-30'})
            with patch.object(orderlist, 'read_workbook', return_value=([original], 0)):
                self.assertEqual(orderlist.handle(data, 'refresh')['reminders'], moved)
            with patch.object(orderlist, 'read_workbook', return_value=([later], 0)):
                self.assertEqual(orderlist.handle(data, 'refresh')['reminders'], [later])


class OpenLinkedWorkbookTest(unittest.TestCase):
    def test_opens_only_the_saved_workbook_and_leaves_settings_unchanged(self):
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder)
            workbook = data / 'Present workbook.xlsx'
            workbook.touch()
            settings = data / 'orderlist.json'
            orderlist.save_state(data, {**orderlist.DEFAULT, 'path': str(workbook), 'daily': True})
            original = settings.read_bytes()
            open_file = Mock()
            result = orderlist.open_orderlist(data, open_file)
            self.assertEqual(result, {'opened': True})
            open_file.assert_called_once_with(workbook)
            self.assertEqual(settings.read_bytes(), original)

    def test_missing_file_is_reported_without_launching_excel(self):
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder)
            orderlist.save_state(data, {**orderlist.DEFAULT, 'path': str(data/'Missing.xlsx')})
            open_file = Mock()
            with self.assertRaisesRegex(ValueError, 'could not be found'):
                orderlist.open_orderlist(data, open_file)
            open_file.assert_not_called()
