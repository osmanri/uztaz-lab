"""R25 functional preflight: audited, serial, immutable source, no publication. See docs/r25-local-runner.md."""
import argparse
import collections
import hashlib
import itertools
import json
import os
import re
import signal
import subprocess as sp
import sys
import tarfile
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
WIDTHS = '320,390,768,1280'
RUNTIME = {
    'pyodide-lock.json': 'cd50b49de944c579045e122fe8628b31f9ce446379f032f36c05e273d38766e0',
    'pyodide.asm.js': '919560652ed3dad3707cb3a394785da1e046fb13dc0defa162058ff230cb7eed',
    'pyodide.asm.wasm': 'b7e66a19427a55010ac3367c1b6c64b893f9826f783412945fdf0c3337f3bc94',
    'pyodide.js': 'c0069107621d5b942a659e737a12e774cc0451feaa2256f475d72e071d844ec7',
    'python_stdlib.zip': '72894522b791858b9d613ac786b951d8b5094035dcf376313ea24a466810f336',
}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def suites():
    result = {}
    for line in (HERE / 'r25-manifest.txt').read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        cards, name, labels, widths, sha = line.split(' | ')
        require(re.fullmatch('[a-z0-9-]+-browser.py', name) and name not in result, name)
        result[name] = (cards.split(','), labels.split(','), widths.split(','), sha)
    require(len(result) == 40 and set(itertools.chain.from_iterable(v[0] for v in result.values()))
            == {f'T{i:02}' for i in range(1, 48)}, 'Not the documented 40 scripts / 47 cards')
    return result


def keys(spec):
    cards, labels, widths, _sha = spec
    expected = set()
    for label in labels:
        modes = ('online', 'offline')
        if label == 'T45 startup guard':
            expected.add('T45 startup guard')
            continue
        if label == 'T03 no-repeat':
            modes = [f'{off} reduced {motion}' for off in ('False', 'True') for motion in ('False', 'True')]
        if cards == ['T31']:
            modes = ('native',)
        if cards == ['T43']:
            modes = ('online', 'cold')
        for lang, width, mode in itertools.product(('ru', 'kk'), widths, modes):
            expected.add(f'{label} {lang} {width} {mode}')
    return expected


def parse(log, crossword):
    found, issues = [], []
    for ln in log.splitlines():
        if ln.startswith(('FAIL ', 'Traceback ')) or ln.startswith('Failures:') and ln.strip() != 'Failures: []':
            issues.append(ln[:300])
        if crossword and ln.startswith('R25-'):
            m = re.fullmatch(r'R25-(ru|kk)-(390|1280) (\{.*\})', ln)
            if not m:
                issues.append('Unrecognized crossword result'); continue
            lang, width, raw = m.groups()
            try:
                for mode, state in json.loads(raw).items():
                    if mode in ('online','offline') and state == dict(print_letters=0, html_lang=lang, page_errors=[]):
                        found.append(f'T08 {lang} {width} {mode}')
                    else:
                        issues.append('Invalid crossword evidence')
            except (TypeError, ValueError, AttributeError):
                issues.append('Invalid crossword JSON')
        if not ln.startswith('PASS '):
            continue
        value = ln[5:]
        if value.startswith('T45 startup guard:'):
            found.append('T45 startup guard'); continue
        m = re.match(r'(.+?) (ru|kk) (\d+)(?:x\d+)? (online|offline|cold|(?:True|False) reduced (?:True|False))\b', value)
        if m:
            found.append(' '.join(m.groups())); continue
        m = re.match(r'(?:(prepare|cold) )?(ru|kk) (\d+) ', value)
        if m:
            tag, lang, width = m.groups()
            found.append(f'{tag or "normal"} {lang} {width} native')
        else:
            issues.append('Unrecognized PASS: '+value[:120])
    return found, issues


def score(spec, log, rc):
    found, issues = parse(log, spec[0] == ['T08'])
    wanted, got = keys(spec), set(found)
    missing, extra = sorted(wanted-got), sorted(got-wanted)
    dup = sorted(k for k,v in collections.Counter(found).items() if v > 1)
    return dict(status='passed' if rc == 0 and not (issues or missing or extra or dup) else 'failed',
                exit=rc, observed=sorted(got), missing=missing, unexpected=extra, duplicate=dup, errors=issues)


def bounded(cmd, env, cwd, log, timeout):
    with log.open('w') as fp:
        proc = sp.Popen(cmd, env=env, cwd=cwd, stdout=fp, stderr=sp.STDOUT, start_new_session=True)
        try:
            return proc.wait(timeout=timeout)
        except sp.TimeoutExpired:
            return 124
        finally:
            # Also terminate any browser/driver surviving a crashed or interrupted test.
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.wait()


def verify_tree(site, tree):
    found = set()
    for entry in site.rglob('*'):
        require(not entry.is_symlink(), f'unexpected link {entry}')
        if not entry.is_dir():
            rel = entry.relative_to(site).as_posix()
            require(entry.is_file() and rel in tree, f'unexpected archive entry: {rel}')
            data = entry.read_bytes()
            require(hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()==tree[rel], rel)
            found.add(rel)
    require(found == set(tree), 'missing tracked files')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--repo', required=True, type=Path)
    p.add_argument('--sha', required=True, help='Full local Git commit SHA; branch names not accepted')
    p.add_argument('--only', action='append', default=[], help='Select a manifest basename; repeatable')
    p.add_argument('--execute', action='store_true', help='Otherwise just validate and print inventory')
    p.add_argument('--out', type=Path, help='New directory outside the repository')
    p.add_argument('--chrome', type=Path)
    p.add_argument('--runtime', type=Path, help='Five local Pyodide v0.26.4 files for T30/T31 only')
    p.add_argument('--timeout', type=int, default=1500, help='per script, seconds')
    a = p.parse_args()
    repo = a.repo.resolve()
    def git(*parts):
        return sp.check_output(['git','-C',str(repo),*parts])
    require(re.fullmatch('[0-9a-f]{40}',a.sha) and git('rev-parse','--verify',a.sha+'^{commit}').decode().strip()==a.sha,'Expected exact commit SHA')
    sw = re.search(rb'^const VERSION = "([a-f0-9]{12})"',git('show',a.sha+':sw.js'),re.M).group(1).decode()
    manifest = suites()
    require(all(n in manifest for n in a.only) and len(set(a.only))==len(a.only), 'Unknown or duplicate suite')
    selected = a.only or list(manifest)
    for name in selected:
        require(digest(git('show',a.sha+':tests/'+name)) == manifest[name][3],
                'Test changed since manifest review: '+name+'; inspect before updating fingerprint')
    print(a.sha, 'SW', sw, f'{len(selected)}/40 script(s) selected. No deployment.',flush=True)
    if not a.execute:
        for n in selected:
            print(','.join(manifest[n][0]), n, len(keys(manifest[n])), 'expected evidence records (not an execution)')
        return 0
    require(a.out and a.chrome and 1 <= a.timeout <= 7200, 'Required: --out new-directory --chrome /path/to/browser')
    chrome, out = a.chrome.resolve(), a.out.resolve()
    require(chrome.is_file() and os.access(chrome,os.X_OK), 'Chromium executable missing')
    require(not out.is_relative_to(repo) and not out.exists(), 'Output must be a new directory outside repo')
    runtime = a.runtime.resolve() if a.runtime else None
    if any('T30' in manifest[n][0] or 'T31' in manifest[n][0] for n in selected):
        require(runtime and all((runtime/k).is_file() and digest((runtime/k).read_bytes())==v for k,v in RUNTIME.items()),
                'Verified local Pyodide files required for T30/T31 (no download attempted)')
    out.mkdir(parents=True)
    tree = {}
    for row in git('ls-tree','-r','-z',a.sha).split(b'\0'):
        if row:
            meta, name = row.split(b'\t',1)
            mode, kind, blob = meta.split()
            require(kind==b'blob' and mode in (b'100644', b'100755'),'unsupported non-file tree entry')
            tree[os.fsdecode(name)] = blob.decode()
    tar = out/'source.tar'
    with tar.open('xb') as fp:
        sp.run(['git','-C',str(repo),'archive','--format=tar',a.sha],stdout=fp,check=True)
    archive_hash = digest(tar.read_bytes())
    rows = {n:{'status':'not_run'} for n in manifest}
    meta = dict(commit=a.sha, sw=sw, archive_sha256=archive_hash, git_tree=git('rev-parse',a.sha+'^{tree}').decode().strip(),
                kind='local A11 functional preflight only', r25_accepted=False, tree_checked_after=False, suites=rows)
    def save():
        meta['cards_with_all_assigned_suites_passed'] = [f'T{i:02}' for i in range(1,48)
              if all(rows[n]['status']=='passed' for n in manifest if f'T{i:02}' in manifest[n][0])]
        temp = out/'summary.tmp'
        temp.write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')
        temp.replace(out/'summary.json')
    save()
    with tempfile.TemporaryDirectory(prefix='r25-') as tmp:
        root = Path(tmp); site=root/'source'; site.mkdir()
        with tarfile.open(tar) as tf:
            for member in tf:
                name=Path(member.name)
                require((member.isfile() or member.isdir()) and not name.is_absolute() and '..' not in name.parts, 'invalid archive path')
            tf.extractall(site,filter='data')
        verify_tree(site,tree)
        wrapper=root/'chromium-local'
        wrapper.write_text("""#!/usr/bin/env python3
import os,sys
bad=('--host-resolver-rules','--proxy-server','--proxy-bypass-list','--proxy-pac-url','--no-proxy-server')
args=[v for v in sys.argv[1:] if not v.startswith(bad)]
real=os.environ['R25_BROWSER']
os.execv(real,[real,*args,'--disable-quic','--disable-background-networking',
 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
 '--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1;localhost;[::1]'])
""")
        wrapper.chmod(0o700)
        for name in selected:
            art=out/name.removesuffix('.py'); art.mkdir()
            with tempfile.TemporaryDirectory(dir=root) as scratch:
                env=dict(PATH=os.environ['PATH'],HOME=scratch,TMPDIR=scratch,TZ='UTC',LANG='C.UTF-8',LC_ALL='C.UTF-8',
                         PYTHONDONTWRITEBYTECODE='1',PYTHONUNBUFFERED='1',R25_BROWSER=str(chrome),CHROME=str(wrapper),
                         T08_CHROMIUM=str(wrapper),TEST_WIDTHS=WIDTHS)
                if runtime: env['PYODIDE_TEST_DIR']=str(runtime)
                log=art/'test.log'
                cmd=[sys.executable,str(site/'tests'/name)]
                if name=='crossword-print-browser.py': cmd.extend(['R25',str(art/'pdf')])
                start=time.monotonic()
                rows[name]={'status':'running'}; save()
                rc=bounded(cmd,env,site,log,a.timeout)
                rows[name]=score(manifest[name],log.read_text(errors='replace'),rc)
                rows[name].update(seconds=round(time.monotonic()-start,1),log=str(log.relative_to(out))); save()
                print(rows[name]['status'],name,flush=True)
        verify_tree(site,tree)
    require(digest(tar.read_bytes())==archive_hash,'Archive drift')
    meta['tree_checked_after']=True; save()
    return int(any(rows[n]['status']!='passed' for n in selected))


if __name__=='__main__':
    try:
        sys.exit(main())
    except (ValueError, OSError, sp.CalledProcessError) as exc:
        sys.exit(str(exc))
