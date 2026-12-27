"""Repackage the signed official Windows runtime with its notices and the tested Node modules."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

NODE_SHA='48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'

def portable(root, output, node):
    runtime=Path(node)
    exe=runtime/'node.exe'
    if sha256(exe.read_bytes()).hexdigest()!=NODE_SHA:
        raise ValueError('Expected the official Node 24.24.0 Windows x64 executable')
    def add(name,data):
        entry=ZipInfo('Caligura/'+name)
        z.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=6)
    with ZipFile(output,'x') as z:
        add('node.exe',exe.read_bytes())
        add('NODE-LICENSE.txt',(runtime/'LICENSE').read_bytes())
        for name in ['cli.mjs','mcp.mjs','sdk.mjs','LICENSE','NOTICE.md','README.md','README.zh-CN.md','SECURITY.md',
                     'package.json','package-lock.json','CHANGELOG.md']:
            add(name,(root/name).read_bytes())
        for folder in ['src','assets','scripts','dist','docs','evidence/0.7.0/print','node_modules/mupdf']:
            for path in sorted((root/folder).rglob('*')):
                if path.is_file() and not path.is_symlink() and path.suffix not in ('.br','.pyc') and '__pycache__' not in path.parts:
                    add(path.relative_to(root).as_posix(),path.read_bytes())
        add('caligura.cmd',b'@echo off\r\n"%~dp0node.exe" "%~dp0cli.mjs" %*\r\n')
        add('Workbench.cmd',b'@echo off\r\necho Open http://127.0.0.1:4173/ and keep this window open.\r\n"%~dp0node.exe" "%~dp0cli.mjs" serve 4173\r\n')
