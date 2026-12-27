"""Local static-document adapters. No extraction, external entities or network resolution."""
import io
import json
import re
import stat
import sys
import zipfile
from html import escape
from pathlib import PurePosixPath
from xml.dom import minidom

OFFICE={'docx':'word/document.xml','pptx':'ppt/presentation.xml','xlsx':'xl/workbook.xml',
        'odt':'content.xml','odp':'content.xml','ods':'content.xml','epub':'META-INF/container.xml'}
OD={'odt':'text','odp':'presentation','ods':'spreadsheet'}
MAX=48*1024**2
SAFE_MARKUP={'html','svg','epub'}
STATIC_HTML=set('html head title meta body header footer nav main article section aside div span p br hr '
                'h1 h2 h3 h4 h5 h6 ol ul li dl dt dd a b i u s strong em small mark sup sub time '
                'code pre kbd samp var blockquote cite q ruby rt rp bdi bdo wbr figure figcaption '
                'table caption colgroup col thead tbody tfoot tr th td'.split())
FRAGMENTS={'xml','rels','opf','ncx','xhtml','html','svg','rdf'}
BIN={'png','jpg','jpeg','gif','webp'}
DANGER={'script','object','embed','iframe','applet','meta-refresh','foreignobject','frame','link','form',
        'video','audio','source','style','animate','set','animatecolor','animatemotion','animatetransform',
        'event-listeners','event-listener','dde-link','dde-source','oleobject','altchunk','attachedtemplate',
        'externalreference','externalbook','control','plugin','executable','binary-data','object-ole'}
URL_KEYS={'src','href','data','poster','background','action','srcset','formaction','base','ping','manifest'}
FAMILY=re.compile(r'[\w .-]{1,90}\Z',re.UNICODE)

def require(ok,message):
    if not ok:
        raise ValueError(message)

def local(node):
    return (node.localName or node.nodeName).lower()

def clean_xml(data,fmt):
    text=data.decode('utf-8-sig')
    if fmt=='html':
        text=re.sub(r'^\s*<!doctype\s+html\s*>','',text,flags=re.I)
        require('<!--' not in text and '<![CDATA[' not in text,'Expected static HTML text nodes')
    require(not re.search(r'<!\s*(?:ENTITY|DOCTYPE)|<\?(?!xml\s)|\x00',text,re.I),'DTD, entities or instructions')
    declaration=re.match(r'<\?xml [^?]*encoding=[\x27"]([^\x27"]+)',text,re.I)
    require(not declaration or declaration[1].lower() in ('utf8','utf-8'),'Expected UTF-8 XML')
    doc=minidom.parseString(text)
    stack=[(doc.documentElement,0)]
    count=0
    while stack:
        element,depth=stack.pop()
        count+=1
        require(depth<=100 and count<=150000,'XML complexity limit')
        tag=local(element)
        if fmt=='html':
            require(element.nodeName.lower() in STATIC_HTML and not element.prefix,'Unsupported HTML element')
            if tag=='meta':
                require(element.getAttribute('charset').lower() in ('utf-8','utf8'),'Only UTF-8 charset metadata supported')
        require(tag not in DANGER or (tag in ('style','frame','link') and fmt not in SAFE_MARKUP),'Active or unsupported element '+tag)
        if tag in ('f','instrtext','fldsimple') or element.hasAttribute('table:formula'):
            expr=element.toxml()
            require(not re.search(r'\b(?:DDE|WEBSERVICE|HYPERLINK|IMPORTXML|INCLUDEPICTURE|INCLUDETEXT|LINK|MACRO|CALL|EXEC)\b|://|\[\d+\]',expr,re.I),'External field or formula')
        for attr in element.attributes.values():
            if attr.name.startswith('xmlns'):
                continue
            key=local(attr)
            if fmt=='html':
                require(not attr.prefix and key in ('charset','class','id','dir','lang','title','style','href',
                    'role','colspan','rowspan','scope','span','start','value','type','width','height','align'),
                    'Unsupported HTML attribute')
            val=attr.value.strip()
            low=re.sub(r'[\x00-\x20]+','',val).lower()
            require(not key.startswith('on') and key not in ('http-equiv','srcdoc'),'Embedded action')
            if key=='targetmode':
                require(low!='external','External relationship')
            if key=='target' and tag=='relationship':
                require(not re.search(r'(^//|:|\\)',val),'Remote relationship')
            if key in URL_KEYS:
                require(not re.search(r'(^//|:|\\|%|^/)',low),'External resource')
                if fmt in ('html','svg'):
                    require(low.startswith('#'),'Only internal fragment links supported')
            if fmt in SAFE_MARKUP:
                require(not re.search(r'url\(|@import|expression\(|javascript:|/\*|\\',low),'External or complex CSS')
        stack.extend((n,depth+1) for n in element.childNodes if n.nodeType==n.ELEMENT_NODE)
    return doc

def apply_font(doc,fmt,family,name):
    changed=0
    def set_attr(node,key,value):
        nonlocal changed
        if node.getAttribute(key)!=value:
            node.setAttribute(key,value)
            changed+=1
    def ensure(parent,key):
        for child in parent.childNodes:
            if child.nodeName==key:
                return child
        child=doc.createElement(key)
        parent.insertBefore(child,parent.firstChild)
        return child
    if fmt in SAFE_MARKUP and name.endswith(('.html','.xhtml','.svg')):
        for node in doc.getElementsByTagName('*'):
            if local(node) in ('text','tspan') or (fmt!='svg' and local(node) in ('body','p','span','div','li','td','h1','h2','h3','h4','h5','h6')):
                css=node.getAttribute('style').rstrip(';')
                set_attr(node,'style',(css+';' if css else '')+'font-family:"'+family+'" !important')
                if local(node) in ('text','tspan'):
                    set_attr(node,'font-family',family)
        return changed
    for node in list(doc.getElementsByTagName('*')):
        tag=node.nodeName
        if fmt=='docx' and tag in ('w:r','w:rFonts'):
            if tag=='w:r' and not node.getElementsByTagName('w:t'):
                continue
            f=node if tag=='w:rFonts' else ensure(ensure(node,'w:rPr'),'w:rFonts')
            for attr in ('w:asciiTheme','w:hAnsiTheme','w:eastAsiaTheme','w:cstheme'):
                if f.hasAttribute(attr):
                    f.removeAttribute(attr)
            for script in ('ascii','hAnsi','eastAsia','cs'):
                set_attr(f,'w:'+script,family)
        elif fmt=='pptx' and tag=='a:r':
            props=ensure(node,'a:rPr')
            for script in ('cs','ea','latin'):
                set_attr(ensure(props,'a:'+script),'typeface',family)
        elif fmt=='xlsx' and (tag.endswith(':font') or tag in ('font','rPr')) and name.startswith('xl/'):
            key='name' if local(node)=='font' else 'rFont'
            if node.prefix:
                key=node.prefix+':'+key
            set_attr(ensure(node,key),'val',family)
            for child in list(node.childNodes):
                if local(child)=='scheme':
                    node.removeChild(child)
        elif fmt in OD:
            if tag=='style:font-face':
                set_attr(node,'svg:font-family',family)
            if tag=='style:text-properties':
                for key in ('fo:font-family','style:font-family-asian','style:font-family-complex'):
                    set_attr(node,key,family)
    return changed

def semantic_part(doc,name):
    nodes=[]
    kinds={'p':'paragraph','h':'heading','text':'text','tspan':'text','t':'text','f':'formula',
           'math':'formula','table':'table','tbl':'table','tr':'row','tc':'cell','td':'cell',
           'table-row':'row','table-cell':'cell','c':'cell','v':'value','a':'link','image':'image',
           'blip':'image','path':'vector','pre':'code','code':'code','br':'break'}
    def collect(node,parent):
        tag=local(node)
        kind=kinds.get(tag,'heading' if re.fullmatch(r'h[1-6]',tag) else None)
        formula=node.getAttribute('table:formula')
        if kind or formula:
            item=dict(kind=kind or 'cell',parent=parent)
            if formula:
                item['formula']=formula
            parent=len(nodes)
            nodes.append(item)
        for child in node.childNodes:
            if child.nodeType==child.ELEMENT_NODE:
                collect(child,parent)
            elif child.nodeType in (child.TEXT_NODE,child.CDATA_SECTION_NODE) and child.data:
                if child.data.strip() or parent is not None:
                    nodes.append(dict(kind='characters',parent=parent,value=child.data))
    collect(doc.documentElement,None)
    return dict(source=name,nodes=nodes)

def xml_part(raw,fmt,family,name,parts=None):
    doc=clean_xml(raw,fmt)
    if parts is not None:
        parts.append(semantic_part(doc,name))
        doc.unlink()
        return raw,0
    def strings(d):
        return [c.data for n in d.getElementsByTagName('*') for c in n.childNodes
                if c.nodeType in (c.TEXT_NODE,c.CDATA_SECTION_NODE) and c.data.strip()]
    before=strings(doc)
    structure=semantic_part(doc,name)
    changes=apply_font(doc,fmt,family,name)
    data=doc.toxml(encoding='utf-8') if changes else raw
    if changes:
        parsed=clean_xml(data,fmt)
        require(before==strings(parsed),'Text or formula changed in '+name)
        require(structure==semantic_part(parsed,name),'Structure or formula changed in '+name)
        parsed.unlink()
    doc.unlink()
    return data,changes

def archive(data,fmt,family,parts_out=None):
    out=io.BytesIO()
    count=0
    with zipfile.ZipFile(io.BytesIO(data)) as z, zipfile.ZipFile(out,'w') as writer:
        require(0<len(z.infolist())<=1500 and OFFICE[fmt] in z.namelist(),'Wrong or excessive package parts')
        if fmt in OD or fmt=='epub':
            mime='application/epub+zip' if fmt=='epub' else 'application/vnd.oasis.opendocument.'+OD[fmt]
            require(z.infolist()[0].filename=='mimetype' and z.infolist()[0].file_size<100 and z.read('mimetype')==mime.encode(),'Invalid package type')
        seen=set()
        size=0
        for item in z.infolist():
            name=item.filename
            low=name.casefold()
            parts=name.rstrip('/').split('/')
            require(not set(parts).intersection({'.','..',''}) and not re.search(r'[:\\\x00-\x1f%]',name) and
                    low not in seen and not stat.S_ISLNK(item.external_attr>>16),'Unsafe or duplicate ZIP path')
            seen.add(low)
            require(not re.search(r'vbaproject|activex|embeddings/|scripts/|basic/|externallinks/|_xmlsignatures|signatures.xml|encryption.xml|connections.xml',low),'Embedded, encrypted or signed content')
            size+=item.file_size
            require(item.file_size<=12*1024**2 and size<=64*1024**2 and item.file_size<=max(65536,item.compress_size*200) and
                    not item.flag_bits&1 and item.compress_type in (0,8),'ZIP expansion limits')
            ext=PurePosixPath(low).suffix.lstrip('.')
            if low.endswith('.rels'):
                ext='rels'
            with z.open(item) as stream:
                raw=stream.read(item.file_size+1)
            require(len(raw)==item.file_size,'Truncated ZIP part')
            if ext in FRAGMENTS:
                require(not re.search(b'macroEnabled|vbaProject|oleObject|externalLinkPath',raw,re.I),'Active Office content')
                raw,changed=xml_part(raw,fmt,family,low,parts_out)
                count+=changed
            elif ext=='css' and fmt=='epub':
                require(not re.search(r'url\s*\(|@|\\|/\*|expression\s*\(',raw.decode('utf-8'),re.I),'Unsafe EPUB CSS')
            else:
                require(item.is_dir() or ext in BIN or low=='mimetype' or re.fullmatch(r'ppt/printersettings/printersettings\d+.bin',low),'Unsupported package member '+name)
            if parts_out is not None:
                continue
            writer.writestr(zipfile.ZipInfo(name),raw,compress_type=0 if low=='mimetype' else 8)
    if parts_out is not None:
        return
    require(count>0,'No supported font declarations')
    require(len(out.getvalue())<=MAX,'Oversize output archive')
    with zipfile.ZipFile(out) as z:
        require(z.testzip() is None,'Output verification failed')
    return out.getvalue(),count

def semantic_scene(raw,fmt):
    require(0<len(raw)<=MAX,'Input size limit')
    parts=[]
    if fmt in OFFICE:
        archive(raw,fmt,None,parts)
    elif fmt in ('html','svg'):
        xml_part(raw,fmt,None,'file.'+fmt,parts)
    elif fmt in ('txt','md'):
        text=raw.decode('utf-8-sig')
        require('\x00' not in text,'Invalid text')
        parts=[dict(source='file.'+fmt,nodes=[dict(kind='characters',parent=None,value=text)])]
    else:
        raise ValueError('Unsupported format')
    scene=dict(schema=2,profile='semantic',format=fmt,geometry=None,orderEvidence='unknown',parts=parts)
    output=json.dumps(scene,ensure_ascii=False).encode()
    require(len(output)<=MAX,'Semantic scene budget')
    return output,0

def transform(raw,fmt,family):
    require(FAMILY.fullmatch(family) and family.strip(),'Invalid font family')
    require(0<len(raw)<=MAX,'Input size limit')
    if fmt in OFFICE:
        return archive(raw,fmt,family)
    if fmt in ('html','svg'):
        result=xml_part(raw,fmt,family,'file.'+fmt)
        require(result[1]>0,'No eligible elements')
        return result
    if fmt in ('txt','md'):
        text=raw.decode('utf-8-sig')
        require('\x00' not in text,'Invalid text')
        html=('<!doctype html><html><head><meta charset="utf-8"/></head><body><pre style="white-space:pre-wrap;font-family:'+family+'">'+escape(text)+'</pre></body></html>').encode()
        require(len(html)<=MAX,'Oversize HTML output')
        return html,1
    raise ValueError('Unsupported format '+fmt)

if __name__=='__main__':
    try:
        data=sys.stdin.buffer.read(MAX+1)
        if len(sys.argv)==4 and sys.argv[3]=='scene':
            output,n=semantic_scene(data,sys.argv[1])
        else:
            output,n=transform(data,sys.argv[1],sys.argv[2])
        sys.stdout.buffer.write(output)
        print(json.dumps({'format':sys.argv[1],'mappingCount':n,'family':sys.argv[2]}),file=sys.stderr)
    except Exception as error:
        print(str(error)[:300],file=sys.stderr)
        sys.exit(1)
