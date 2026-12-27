"""Optional independent regression. Install pypdfium2==5.16.1 and pypdf==7.4.2."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import pypdf
import pypdfium2

def pdfium(path):
    with pypdfium2.PdfDocument(path) as doc:
        return [page.get_textpage().get_text_bounded() for page in doc]

def pure(path):
    return [page.extract_text() for page in pypdf.PdfReader(path).pages]

with TemporaryDirectory() as temp:
    source = Path('dist/example.pdf')
    for font in ['MaShanZheng-Regular.ttf','SourceSerif4-Regular.otf']:
        target = Path(temp) / (font+'.pdf')
        run(['node','cli.mjs',source,target,Path('assets') / font],check=True,capture_output=True)
        for reader in [pdfium,pure]:
            before,after = reader(source),reader(target)
            if before != after or 'The bamboo grove' not in after[0]:
                raise ValueError(f'{reader.__name__} extraction changed with {font}')
            print(reader.__name__, font, 'exact reader text match')
