"""Run two independent text extractors on a pair of PDFs. No Unicode normalization."""
from pathlib import Path
import sys
import json
import pypdf
import pypdfium2

def pdfium(path):
    with pypdfium2.PdfDocument(path) as pdf:
        return [page.get_textpage().get_text_bounded() for page in pdf]

def pure(path):
    return [page.extract_text() for page in pypdf.PdfReader(path).pages]

def compare(read):
    src,dst=[read(Path(p)) for p in sys.argv[1:]]
    return dict(exact=src==dst,nonWhitespace=
                [''.join(s.split()) for s in src]==[''.join(s.split()) for s in dst],
                before=sum(map(len,src)),after=sum(map(len,dst)))

print(json.dumps(dict(pdfium=compare(pdfium),pypdf=compare(pure))))
