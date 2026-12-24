/**
 * Exports the legal texts (src/app/core/legal-docs.ts) to Word files in
 * docs/legal/, for the lawyer and for signing copies. The site stays the
 * source: change the text there, then run `npm run legal:docx`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, LevelFormat, Packer, PageNumber, Paragraph, TextRun,
} from 'docx';
import { COMPANY, LEGAL_DOCS, LEGAL_DRAFT, LegalDoc, LegalId } from '../../src/app/core/legal-docs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../docs/legal');
const FONT = 'Times New Roman';
const FILES: Record<LegalId, string> = {
  terms: 'Escape - Mehmonlar uchun oferta',
  'host-offer': 'Escape - Uy egalari uchun oferta',
  privacy: 'Escape - Maxfiylik siyosati',
  cancellation: 'Escape - Bekor qilish qoidasi',
  wheel: 'Escape - Omad barabani aksiya qoidalari',
};
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

function longDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}-yil ${d}-${MONTHS[m - 1]}`;
}

/** Text runs; [bracketed] blanks are highlighted for whoever fills them in. */
function runs(text: string, opts: { bold?: boolean; size?: number; italics?: boolean } = {}) {
  return text.split(/(\[[^\]]+\])/).filter(Boolean).map((part) =>
    part.startsWith('[') ? new TextRun({ text: part, ...opts, highlight: 'yellow' }) : new TextRun({ text: part, ...opts }),
  );
}

function body(line: string) {
  if (line.startsWith('• ')) {
    return new Paragraph({ numbering: { reference: 'bullets', level: 0 }, alignment: AlignmentType.JUSTIFIED, spacing: { after: 60 }, children: runs(line.slice(2)) });
  }
  // "2.1. Matn" — keep the clause number bold so clauses are easy to cite.
  const m = line.match(/^(\d+(?:\.\d+)+\.)\s(.*)$/);
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { after: 100 },
    children: m ? [new TextRun({ text: m[1] + ' ', bold: true }), ...runs(m[2])] : runs(line),
  });
}

function build(doc: LegalDoc) {
  const children: Paragraph[] = [];
  if (LEGAL_DRAFT) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      border: { top: { style: BorderStyle.SINGLE, size: 6, color: 'C2410C', space: 4 }, bottom: { style: BorderStyle.SINGLE, size: 6, color: 'C2410C', space: 4 } },
      children: [new TextRun({ text: 'LOYIHA — yurist tekshiruvidan o‘tmagan. Sariq belgilangan joylar to‘ldirilishi kerak.', bold: true, color: 'C2410C', size: 20 })],
    }));
  }
  children.push(
    new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: runs(doc.title.toUpperCase(), { bold: true }) }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
      children: [new TextRun({ text: `Tahrir: ${longDate(doc.version)}`, italics: true, size: 22, color: '555555' })],
    }),
    new Paragraph({
      spacing: { after: 240 },
      tabStops: [{ type: 'right', position: 9638 }],
      children: [new TextRun('Toshkent shahri'), new TextRun({ text: `\t${longDate(doc.version)}` })],
    }),
    body(doc.intro),
  );
  for (const s of doc.sections) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: runs(s.title, { bold: true }) }));
    for (const line of s.body) children.push(body(line));
  }
  if (doc.id === 'host-offer' || doc.id === 'terms') {
    children.push(
      new Paragraph({ spacing: { before: 480 }, children: runs(COMPANY.name, { bold: true }) }),
      new Paragraph({
        spacing: { before: 120 },
        tabStops: [{ type: 'right', position: 9638 }],
        children: [...runs(`Rahbar: ${COMPANY.director}`), new TextRun('\t____________________ (imzo)')],
      }),
      new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: 'M.O‘.', color: '555555' })] }),
    );
  }

  return new Document({
    creator: 'Escape',
    title: doc.title,
    description: `${doc.title}, tahrir ${doc.version}`,
    styles: {
      default: { document: { run: { font: FONT, size: 24 }, paragraph: { spacing: { line: 300 } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 30, bold: true }, paragraph: { spacing: { before: 0, after: 80 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 25, bold: true }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, keepLines: true, outlineLevel: 0 } },
      ],
    },
    numbering: {
      config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] }],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1418, right: 850 } } },
      headers: {
        default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `Escape · ${doc.title}`, size: 18, color: '777777' })] })] }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES], size: 18, color: '777777' })],
          })],
        }),
      },
      children,
    }],
  });
}

mkdirSync(OUT, { recursive: true });
for (const id of Object.keys(FILES) as LegalId[]) {
  const file = join(OUT, `${FILES[id]}.docx`);
  writeFileSync(file, await Packer.toBuffer(build(LEGAL_DOCS[id])));
  console.log('✓', file);
}
