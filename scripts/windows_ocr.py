"""Optional Windows recognizer. No network access, training data or model installation."""
import asyncio
import json
from pathlib import Path
import sys
from winrt.windows.media.ocr import OcrEngine
from winrt.windows.globalization import Language
from winrt.windows.graphics.imaging import BitmapDecoder
from winrt.windows.storage import StorageFile

async def recognize(path,language):
    provider=OcrEngine.try_create_from_language(Language(language))
    if provider is None:
        raise ValueError("Windows OCR language is not installed")
    storage=await StorageFile.get_file_from_path_async(str(path.resolve()))
    stream=await storage.open_read_async()
    try:
        decoder=await BitmapDecoder.create_async(stream)
        bitmap=await decoder.get_software_bitmap_async()
        result=await provider.recognize_async(bitmap)
        words=[]
        for n,line in enumerate(result.lines):
            for word in line.words:
                b=word.bounding_rect
                words.append(dict(text=word.text,box=[b.x,b.y,b.width,b.height],line=n,confidence=None,reviewed=False))
        return words
    finally:
        stream.close()

if __name__=='__main__':
    print(json.dumps(asyncio.run(recognize(Path(sys.argv[1]),sys.argv[2]))))
