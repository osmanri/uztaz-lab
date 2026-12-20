"""Small regression tests for the offline runner itself. Never starts a browser or uses the network."""
import hashlib
import json
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
r=runpy.run_path(str(Path(__file__).with_name('r25-run.py')))
manifest=r['suites']()


class RunnerTests(unittest.TestCase):
    def test_inventory(self):
        self.assertEqual(sum(len(r['keys'](s)) for s in manifest.values()),805)
        card_ids=set(x for s in manifest.values() for x in s[0])
        self.assertEqual(len(card_ids),47)
        self.assertEqual(len(manifest),40)

    def test_partial_duplicate_does_not_replace_missing_profile(self):
        spec=manifest['randomizer-narrow-browser.py']
        lines=['PASS '+key+' checked' for key in sorted(r['keys'](spec))]
        self.assertEqual(r['score'](spec,'\n'.join(lines),0)['status'],'passed')
        score=r['score'](spec,'\n'.join(lines[:-1]+lines[:1]),0)
        self.assertEqual((score['status'],len(score['missing']),len(score['duplicate'])),('failed',1,1))

    def test_fail_closed(self):
        spec=manifest['randomizer-narrow-browser.py']
        good='\n'.join('PASS '+key+' ok' for key in r['keys'](spec))
        self.assertEqual(r['score'](spec,good,1)['status'],'failed')
        for extra in ('FAIL synthetic', 'Traceback (most recent call last):','Failures: ["failed"]','PASS unknown'):
            self.assertEqual(r['score'](spec,good+'\n'+extra,0)['status'],'failed')

    def test_crossword(self):
        spec=manifest['crossword-print-browser.py']
        lines=[]
        for lang in ('ru','kk'):
            for w in (390,1280):
                record={m:dict(print_letters=0,html_lang=lang,page_errors=[]) for m in ('online','offline')}
                lines.append(f'R25-{lang}-{w} '+json.dumps(record))
        ok='\n'.join(lines)
        self.assertEqual(r['score'](spec,ok,0)['status'],'passed')
        for bad in (ok.replace('"print_letters": 0','"print_letters": 1',1),
                    ok.replace('"html_lang": "kk"','"html_lang": "ru"',1),ok.replace('R25-kk-1280','R25-kk-390')):
            self.assertEqual(r['score'](spec,bad,0)['status'],'failed')

    def test_timeout_and_fresh_log(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            rc=r['bounded']([sys.executable,'-c','import time;time.sleep(8)'],{},root,root/'log',.1)
            self.assertEqual(rc,124)
            rc=r['bounded']([sys.executable,'-c','print("done")'],{},root,root/'log',3)
            self.assertEqual(rc,0)
            self.assertEqual((root/'log').read_text().strip(),'done')

    def test_changed_missing_extra_tree(self):
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp); (d/'a').write_bytes(b'A')
            expected={'a':hashlib.sha1(b'blob 1\0A').hexdigest()}
            r['verify_tree'](d,expected)
            (d/'extra').touch()
            with self.assertRaises(ValueError): r['verify_tree'](d,expected)
            (d/'extra').unlink(); (d/'a').write_bytes(b'B')
            with self.assertRaises(ValueError): r['verify_tree'](d,expected)
            (d/'a').unlink()
            with self.assertRaises(ValueError): r['verify_tree'](d,expected)


if __name__=='__main__':
    unittest.main()
