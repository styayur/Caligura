"""Optional local Tesseract 5 adapter. No network, no automatic confirmation."""
import json
from pathlib import Path
import re
import sys
from tesserocr import PyTessBaseAPI, RIL

def recognize(file,language,directory):
    if not re.fullmatch(r'[a-z_]{3,16}(\+[a-z_]{3,16}){0,3}',language):
        raise ValueError('Expected Tesseract language codes')
    for lang in language.split('+'):
        if not (Path(directory)/(lang+'.traineddata')).is_file():
            raise ValueError('Language data not installed for '+lang)
    words=[]
    with PyTessBaseAPI(path=directory,lang=language) as engine:
        engine.SetImageFile(str(file))
        engine.Recognize()
        it=engine.GetIterator()
        while it:
            text=it.GetUTF8Text(RIL.WORD)
            box=it.BoundingBox(RIL.WORD)
            if text and text.strip() and box:
                x,y,r,b=box
                words.append(dict(text=text,box=[x,y,r-x,b-y],confidence=max(0,min(1,it.Confidence(RIL.WORD)/100))))
            if not it.Next(RIL.WORD):
                break
    return words

if __name__=='__main__':
    print(json.dumps(recognize(*sys.argv[1:])))
