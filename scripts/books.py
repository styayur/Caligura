"""Generate a tiny original public EPUB fixture with one chapter."""
from pathlib import Path
import zipfile

def book(path):
    with zipfile.ZipFile(path,'w') as z:
        z.writestr('mimetype','application/epub+zip')
        z.writestr('META-INF/container.xml','''<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>''')
        z.writestr('book.opf','''<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Field notes</dc:title><dc:language>en</dc:language><dc:identifier id="id">urn:caligura:field</dc:identifier><meta property="dcterms:modified">2026-12-27T00:00:00Z</meta></metadata><manifest><item href="chapter.xhtml" id="body" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="body"/></spine></package>''')
        z.writestr('chapter.xhtml','''<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Field notes</title></head><body><nav epub:type="toc"><ol><li><a href="#study">Census</a></li></ol></nav><p id="study">Spring census</p></body></html>''')

if __name__=='__main__':
    book(Path('.work/field.epub'))
