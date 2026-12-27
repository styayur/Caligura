"""Build release assets from a clean checkout after npm run build and verification."""
from hashlib import sha256
from pathlib import Path
import json
import subprocess
import zipfile
import os
from portable import portable

root = Path(__file__).resolve().parents[1]
version = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version']
out = root / 'out'
out.mkdir(exist_ok=True)
if any(out.iterdir()):
    raise SystemExit('Use an empty out directory')
prefix = f'caligura-{version}'
if subprocess.check_output(['git','status','--porcelain'],cwd=root).strip():
    raise SystemExit('Create assets from a clean checkout')
head=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
if json.loads((root/'dist/version.json').read_text())!={'version':version,'commit':head}:
    raise SystemExit('Build site from the release commit')
subprocess.run(['git','archive','--format=zip','--prefix',prefix+'/',
                '-o',str(out / (prefix+'-source.zip')),'HEAD'], cwd=root, check=True)
with zipfile.ZipFile(out / (prefix+'-web.zip'), 'w') as z:
    for path in sorted((root / 'dist').rglob('*')):
        if path.is_file():
            entry = zipfile.ZipInfo(path.relative_to(root / 'dist').as_posix())
            z.writestr(entry, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
portable(root,out/(prefix+'-windows-x64.zip'),os.environ['CALIGURA_NODE_RUNTIME'])
checks = []
for path in sorted(out.iterdir()):
    with zipfile.ZipFile(path) as z:
        if z.testzip():
            raise ValueError('Bad ZIP')
    checks.append(sha256(path.read_bytes()).hexdigest()+'  '+path.name+'\n')
(out / 'SHA256SUMS').write_bytes(''.join(checks).encode())
print(''.join(checks))
