"""Exercise the desktop save endpoint using only disposable sample records."""
import importlib.util
import io
import json
from contextlib import closing
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock


class TaskMoveTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        path = Path(__file__).resolve().parents[1] / 'start-calendar.py'
        spec = importlib.util.spec_from_file_location('test_calendar', path)
        self.app = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.app)
        self.app.DATA = Path(folder.name)
        # Isolate these dates from the first-launch sample tasks.
        self.app.SAMPLE_DATA.initialize_samples = Mock()
        self.first = '2026-12-31'
        self.next = '2027-01-01'
        self.post(self.day(self.first, 'Sample', 0))
        self.post(self.day(self.next, 'Keep', 0))

    def post(self, payload):
        body = json.dumps(payload).encode()
        request = Mock(path='/local-api/documents', rfile=io.BytesIO(body))
        request.headers = {'Origin': self.app.URL.rstrip('/'), 'Content-Type': 'application/json',
                           'Content-Length': str(len(body))}
        self.app.Handler.do_POST(request)
        return request.reply.call_args.args

    def day(self, date, text, revision):
        return {'expectedRevision': revision, 'doc': {
            'id': 'work:' + date, 'kind': 'day', 'date': date, 'html': text,
        }}

    def records(self):
        with closing(self.app.connection()) as db, db:
            return {k: (json.loads(v)['html'], rev)
                    for k, v, rev in db.execute('SELECT id,body,revision FROM documents')}

    def test_both_dates_saved_and_next_edit_uses_new_revision(self):
        result, = self.post({'move': [self.day(self.first, '', 1), self.day(self.next, 'Keep + Sample', 1)]})
        self.assertEqual(result['revisions'], {'work:' + self.first: 2, 'work:' + self.next: 2})
        self.assertEqual(self.records()['work:' + self.first], ('', 2))
        self.assertEqual(self.records()['work:' + self.next], ('Keep + Sample', 2))
        self.assertEqual(self.post(self.day(self.next, 'Edited', 2)), ({'revision': 3},))

    def test_invalid_or_stale_destination_leaves_both_dates_untouched(self):
        original = self.records()
        for date, revision, status in [(self.next, 0, 409), (self.first, 1, 400)]:
            response = self.post({'move': [self.day(self.first, '', 1), self.day(date, 'Changed', revision)]})
            self.assertEqual(response[1], status)
            self.assertEqual(self.records(), original)

    def test_failed_second_write_rolls_back_first(self):
        original = self.records()
        with closing(self.app.connection()) as db, db:
            db.execute("""CREATE TRIGGER fail_write BEFORE UPDATE ON documents
                          WHEN NEW.id='work:2027-01-01'
                          BEGIN SELECT RAISE(ABORT, 'simulated failure'); END""")
        result = self.post({'move': [self.day(self.first, '', 1), self.day(self.next, 'Changed', 1)]})
        self.assertEqual(result[1], 500)
        self.assertEqual(self.records(), original)
