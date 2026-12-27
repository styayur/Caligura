"""Run the published layout without host npm modules or a global node command."""
from pathlib import Path
import subprocess
import json
import tempfile
import zipfile

with tempfile.TemporaryDirectory() as directory:
    archive=next(Path('out').glob('*windows-x64.zip'))
    with zipfile.ZipFile(archive) as z:
        for name in z.namelist():
            dest=(Path(directory)/name).resolve()
            if not dest.is_relative_to(Path(directory).resolve()):
                raise ValueError('Invalid portable entry')
        z.extractall(directory)
    root=Path(directory)/'Caligura'
    expected=json.loads((root/'package.json').read_text())['version']
    node=root/'node.exe'
    launcher=subprocess.run([root/'caligura.cmd','--version'],cwd=root,check=True,timeout=30,capture_output=True,text=True)
    assert launcher.stdout.strip()==expected
    def invoke(*args,stdin=''):
        return subprocess.run([node,*args],cwd=root,timeout=90,input=stdin,capture_output=True,encoding='utf-8',check=True).stdout
    output=json.loads(invoke('cli.mjs','dist/example.pdf','proof.pdf','--optical'))
    assert output['version']==expected and output['changed']>0
    inspect=json.loads(invoke('cli.mjs','inspect','proof.pdf'))
    assert inspect['inputSha256']==output['outputSha256']
    script="""import {run} from 'caligura/v1';import {readFileSync} from 'node:fs';
const result=await run({action:'inspect',bytes:readFileSync('proof.pdf')});console.log(JSON.stringify(result.report))"""
    sdk=json.loads(invoke('--input-type=module','-e',script))
    assert sdk==inspect
    messages=[dict(jsonrpc='2.0',id=1,method='initialize',params={'protocolVersion':'2025-06-18'}),
              dict(jsonrpc='2.0',id=2,method='tools/call',params={'name':'convert_pdf','arguments':{'input':'proof.pdf','output':'second.pdf'}})]
    replies=invoke('mcp.mjs','.',stdin=''.join(json.dumps(x)+'\n' for x in messages))
    mcp=json.loads(replies.splitlines()[1])['result']
    assert mcp['structuredContent']['pages']==1 and (root/'second.pdf').is_file()
    print(json.dumps(dict(version=expected,node=invoke('--version').strip(),cli=output['changed'],sdk=sdk['characters'],mcp='converted',sha256=inspect['inputSha256'])))
