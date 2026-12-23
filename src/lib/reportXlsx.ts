// Excel (.xlsx) del report performance, creato nel browser senza librerie esterne.
// Un file .xlsx e' un archivio ZIP di file XML: qui si scrive uno ZIP "senza compressione", valido per Excel, LibreOffice e Google Fogli.
import type { ReportData, ReportUnit, ReportValues } from "../services/api";

/* ---------- ZIP senza compressione ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; text: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const date = ((2026 - 1980) << 9) | (1 << 5) | 1; // 1 gennaio 2026 (valore fisso: il contenuto conta, non la data del file)
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: number) => [v & 255, (v >>> 8) & 255];
  const u32 = (v: number) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = enc.encode(f.text);
    const crc = crc32(data);
    const local = Uint8Array.from([
      ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(date),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0),
    ]);
    chunks.push(local, name, data);
    central.push(
      Uint8Array.from([
        ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(date),
        ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0),
        ...u16(0), ...u16(0), ...u32(0), ...u32(offset),
      ]),
      name,
    );
    offset += local.length + name.length + data.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const end = Uint8Array.from([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralSize), ...u32(offset), ...u16(0),
  ]);
  const all = [...chunks, ...central, end];
  const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let pos = 0;
  for (const c of all) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/* ---------- Fogli di lavoro ---------- */

// indici degli stili definiti in styles.xml
const S = { normal: 0, header: 1, title: 2, count: 3, percent: 4, ratio: 5, duration: 6, date: 7, group: 8, wrap: 9, subtitle: 10 };

type Cell = string | number | null | { v: string | number | null; s: number };
type Sheet = { name: string; rows: Cell[][]; widths: number[]; freeze?: { cols: number; rows: number } };

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // caratteri di controllo non ammessi in XML
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

const colName = (i: number) => {
  let n = i + 1;
  let s = "";
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

function sheetXml(sheet: Sheet): string {
  const rows = sheet.rows
    .map((row, r) => {
      const cells = row
        .map((cell, c) => {
          const v = cell !== null && typeof cell === "object" ? cell.v : cell;
          const s = cell !== null && typeof cell === "object" ? cell.s : S.normal;
          if (v === null || v === "") return s === S.normal ? "" : `<c r="${colName(c)}${r + 1}" s="${s}"/>`;
          const ref = `${colName(c)}${r + 1}`;
          if (typeof v === "number") return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
          return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  const cols = sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const pane = sheet.freeze
    ? `<sheetViews><sheetView workbookViewId="0"><pane${sheet.freeze.cols ? ` xSplit="${sheet.freeze.cols}"` : ""}${sheet.freeze.rows ? ` ySplit="${sheet.freeze.rows}"` : ""} topLeftCell="${colName(sheet.freeze.cols)}${sheet.freeze.rows + 1}" activePane="${sheet.freeze.cols && sheet.freeze.rows ? "bottomRight" : sheet.freeze.rows ? "bottomLeft" : "topRight"}" state="frozen"/></sheetView></sheetViews>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}<cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="0.00"/><numFmt numFmtId="166" formatCode="[h]:mm:ss"/><numFmt numFmtId="167" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="16"/><name val="Calibri"/></font>
<font><i/><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font>
</fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE0E0E0"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF3F3F3"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="11">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/* ---------- Contenuto ---------- */

const styleOf = (unit: ReportUnit) => ({ count: S.count, percent: S.percent, ratio: S.ratio, seconds: S.duration })[unit];

/** Valore pronto per la cella: percentuali come vere percentuali, durate come tempo di Excel (ore:minuti:secondi) */
function cellOf(value: number | null | undefined, unit: ReportUnit): Cell {
  if (value === null || value === undefined) return null;
  const v = unit === "percent" ? value / 100 : unit === "seconds" ? value / 86400 : value;
  return { v, s: styleOf(unit) };
}

const excelDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
};
const itDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const stamp = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function buildXlsx(report: ReportData, scopeLabel: string): Uint8Array {
  const metrics = report.metrics;
  const groups = [...new Set(metrics.map((m) => m.group))];
  const head = (t: string): Cell => ({ v: t, s: S.header });
  const table = (first: string, entities: { name: string; values: ReportValues }[]): Cell[][] => [
    [head(first), ...metrics.map((m) => head(m.label))],
    ...entities.map((e) => [e.name as Cell, ...metrics.map((m) => cellOf(e.values[m.key], m.unit))]),
  ];

  // 1) Riepilogo
  const summary: Cell[][] = [
    [{ v: "Report performance agenzia", s: S.title }],
    [{ v: report.agency, s: S.subtitle }],
    [{ v: `Periodo: dal ${itDate(report.period.from)} al ${itDate(report.period.to)} (${report.period.days} giorni) · generato il ${stamp(report.generated_at)}`, s: S.subtitle }],
    [{ v: `Ambito: ${scopeLabel} · fuso orario Europe/Rome`, s: S.subtitle }],
    [],
  ];
  for (const g of groups) {
    summary.push([{ v: g, s: S.group }, { v: "Totale", s: S.group }]);
    for (const m of metrics.filter((x) => x.group === g)) summary.push([m.label, cellOf(report.totals[m.key], m.unit)]);
    summary.push([]);
  }

  const sheets: Sheet[] = [
    { name: "Riepilogo", rows: summary, widths: [46, 16] },
    {
      name: "Agenti",
      rows: table("Agente", [{ name: "TOTALE", values: report.totals }, ...report.agents.map((a) => ({ name: a.name, values: a.metrics }))]),
      widths: [26, ...metrics.map(() => 16)],
      freeze: { cols: 1, rows: 1 },
    },
    {
      name: "Giorni",
      rows: [
        [head("Data"), ...metrics.map((m) => head(m.label))],
        ...report.daily.map((d) => [{ v: excelDate(d.date), s: S.date } as Cell, ...metrics.map((m) => cellOf(d.metrics[m.key], m.unit))]),
      ],
      widths: [13, ...metrics.map(() => 16)],
      freeze: { cols: 1, rows: 1 },
    },
    {
      name: "Prodotti",
      rows: [
        [head("Prodotto"), head("Contratti stipulati"), head("Clienti chiusi"), head("Verificati OK"), head("KO"), head("In verifica")],
        ...report.products.map((p) => [
          p.product as Cell,
          { v: p.contracts_signed, s: S.count } as Cell,
          { v: p.customers_closed, s: S.count } as Cell,
          { v: p.contracts_verified_ok, s: S.count } as Cell,
          { v: p.contracts_ko, s: S.count } as Cell,
          { v: p.contracts_in_verification, s: S.count } as Cell,
        ]),
      ],
      widths: [28, 18, 16, 16, 10, 14],
      freeze: { cols: 0, rows: 1 },
    },
    {
      name: "Definizioni",
      rows: [
        [head("Metrica"), head("Chiave"), head("Gruppo"), head("Come si calcola")],
        ...metrics.map((m) => [m.label as Cell, m.key as Cell, m.group as Cell, { v: m.description, s: S.wrap } as Cell]),
        [],
        [{ v: "Regole comuni", s: S.group }],
        [{ v: "Date e giorni nel fuso Europe/Rome. Tempo di chiamata: dall'ultimo avvio chiamata dello stesso agente e contatto, entro 30 minuti prima dell'esito. Percentuali a 1 decimale, rapporti a 2, tempi a secondi interi; divisore zero = cella vuota. Il totale è calcolato dai dati grezzi del totale, non come media degli agenti.", s: S.wrap }],
      ],
      widths: [44, 30, 24, 90],
      freeze: { cols: 0, rows: 1 },
    },
  ];

  const files = [
    {
      name: "[Content_Types].xml",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("")}</Types>`,
    },
    {
      name: "_rels/.rels",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
        .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: "xl/styles.xml", text: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(s) })),
  ];
  return zip(files);
}
