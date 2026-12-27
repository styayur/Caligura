from pathlib import Path
from docx import Document
from pptx import Presentation
from openpyxl import Workbook
base=Path('.work/office')
base.mkdir(exist_ok=True)
doc=Document()
doc.add_heading('Spring census',0)
doc.add_paragraph('West bank and east bank')
table=doc.add_table(rows=2,cols=2)
for row,labels in zip(table.rows,[['Area','Pairs'],['West','68']]):
    for cell,content in zip(row.cells,labels):
        cell.text=content
doc.save(base/'paper.docx')
slides=Presentation()
slide=slides.slides.add_slide(slides.slide_layouts[0])
slide.shapes.title.text='Spring census'
slide.placeholders[1].text='Notes from the west bank'
slides.save(base/'deck.pptx')
w=Workbook()
w.active.append(['Spring census', 'West', 'East','Total'])
w.active.append(['Pairs',68,24,'=SUM(B2:C2)'])
w.active.column_dimensions['A'].width=24
w.save(base/'data.xlsx')
