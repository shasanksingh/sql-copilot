"""Export the canonical Markdown runbook to a readable PDF using ReportLab."""
from pathlib import Path
import html
import re
import textwrap

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Preformatted, KeepTogether,
)

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'docs/cloudflare_oracle_deployment_guide.md'
OUTPUT = ROOT / 'output/pdf/SQL-Copilot-Cloudflare-Oracle-Deployment-Guide.pdf'


def export():
    # Prefer Windows fonts when available; standard PDF fonts remain portable.
    font_root = Path('C:/Windows/Fonts')
    body, bold, code = 'Helvetica', 'Helvetica-Bold', 'Courier'
    if (font_root / 'calibri.ttf').exists():
        for name, file in [('GuideBody', 'calibri.ttf'), ('GuideBold', 'calibrib.ttf'), ('GuideCode', 'consola.ttf')]:
            pdfmetrics.registerFont(TTFont(name, str(font_root / file)))
        body, bold, code = 'GuideBody', 'GuideBold', 'GuideCode'
        pdfmetrics.registerFontFamily(body, normal=body, bold=bold, italic=body, boldItalic=bold)
    styles = getSampleStyleSheet()
    normal = ParagraphStyle('GuideNormal', fontName=body, fontSize=9.5, leading=12, spaceAfter=5.5)
    intro = ParagraphStyle('GuideCodeIntro', parent=normal, keepWithNext=True)
    heading = ParagraphStyle('GuideHeading', fontName=bold, fontSize=14, leading=17, spaceBefore=12, spaceAfter=6, keepWithNext=True, textColor=colors.black)
    subheading = ParagraphStyle('GuideSubheading', parent=heading, fontSize=11, leading=14, spaceBefore=10)
    title = ParagraphStyle('GuideTitle', parent=heading, fontSize=23, leading=27, spaceBefore=0, spaceAfter=15)
    cell = ParagraphStyle('GuideCell', parent=normal, fontSize=9, leading=12, spaceAfter=0, wordWrap='CJK')
    mono = ParagraphStyle('GuideMonospace', fontName=code, fontSize=7.6, leading=10.5, spaceBefore=3, spaceAfter=9, borderPadding=7, backColor=colors.HexColor('#f3f5f7'))

    def inline(text):
        text = html.escape(text)
        text = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', lambda m: m[1] + (' (' + m[2] + ')' if m[2].startswith('https://') else ''), text)
        text = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', text)
        return text.replace('`', '')

    story = []
    lines = SOURCE.read_text(encoding='utf-8').splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith('```'):
            block = []
            i += 1
            while i < len(lines) and not lines[i].startswith('```'):
                raw = lines[i].expandtabs(4)
                block.extend(textwrap.wrap(raw, width=100, subsequent_indent='    ', replace_whitespace=False, drop_whitespace=False) or [''])
                i += 1
            story.append(KeepTogether([Preformatted('\n'.join(block), mono)]))
        elif line.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                values = [v.strip() for v in lines[i].strip('|').split('|')]
                if not all(re.fullmatch(r'[:\- ]+', value) for value in values):
                    rows.append([Paragraph(inline(value), cell) for value in values])
                i += 1
            count = max(map(len, rows))
            widths = [180, 336] if count == 2 else [516 / count] * count
            table = Table(rows, colWidths=widths, repeatRows=1, hAlign='LEFT')
            table.setStyle(TableStyle([
                ('GRID', (0,0), (-1,-1), .5, colors.HexColor('#d9d9d9')),
                ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#e5ecf2')),
                ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#f6f8fa')]),
                ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
                ('LEFTPADDING', (0,0), (-1,-1), 8), ('RIGHTPADDING', (0,0), (-1,-1), 8),
                ('TOPPADDING', (0,0), (-1,-1), 7), ('BOTTOMPADDING', (0,0), (-1,-1), 7),
            ]))
            story.extend([table, Spacer(1, 10)])
            continue
        elif line.startswith('# '):
            story.append(Paragraph('SQL Copilot deployment guide', title))
        elif line.startswith('### '):
            story.append(Paragraph(inline(re.sub(r'[^\w\s]', ' ', line[4:])).strip(), subheading))
        elif line.startswith('## '):
            story.append(Paragraph(inline(re.sub(r'[^\w\s]', ' ', line[3:])).strip(), heading))
        elif line.strip():
            paragraph = [line]
            while i + 1 < len(lines) and lines[i+1].strip() and not lines[i+1].startswith(('#','```','|','- ')) and not re.match(r'\d+\. ', lines[i+1]):
                i += 1
                paragraph.append(lines[i])
            lookahead = i + 1
            while lookahead < len(lines) and not lines[lookahead].strip():
                lookahead += 1
            paragraph_style = intro if lookahead < len(lines) and lines[lookahead].startswith('```') else normal
            story.append(Paragraph(inline(' '.join(paragraph)), paragraph_style))
        i += 1

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    # Keep a heading/introduction with its command block. ReportLab's automatic
    # keepWithNext grouping stops at an existing KeepTogether flowable.
    grouped = []
    cursor = 0
    while cursor < len(story):
        chain = []
        while cursor < len(story) and story[cursor].getKeepWithNext():
            chain.append(story[cursor])
            cursor += 1
        if chain and cursor < len(story):
            following = story[cursor]
            chain.extend(following._content if isinstance(following, KeepTogether) else [following])
            grouped.append(KeepTogether(chain))
            cursor += 1
        elif chain:
            grouped.extend(chain)
        else:
            grouped.append(story[cursor])
            cursor += 1
    def footer(canvas, doc):
        canvas.saveState()
        canvas.setFont(body, 8)
        canvas.setFillColor(colors.HexColor('#51606e'))
        canvas.drawString(48, 29, 'SQL Copilot | Runbook reviewed 20 December 2026 | Source docs are authoritative')
        canvas.drawRightString(564, 29, str(doc.page))
        canvas.restoreState()
    document = SimpleDocTemplate(str(OUTPUT), pagesize=(612,792), leftMargin=48, rightMargin=48, topMargin=45, bottomMargin=49, title='SQL Copilot deployment guide', author='SQL Copilot')
    document.build(grouped, onFirstPage=footer, onLaterPages=footer)
    print(OUTPUT)


if __name__ == '__main__':
    export()
