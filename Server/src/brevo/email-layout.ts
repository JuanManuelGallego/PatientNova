/**
 * The one HTML layout of every email, derived from its plain text: blank lines split paragraphs,
 * consecutive "Label: value" lines become a details box, and a URL on its own line becomes a button.
 * Styles are inline because mail clients drop stylesheets.
 */
const DETAIL_LINE = /^(\p{L}[\p{L} ]{0,29}): (\S.*)$/u;
const URL_LINE = /^https?:\/\/\S+$/;
const INLINE_URL = /(https?:\/\/\S*[^\s.,;:!?)])/;

const COLOR = { page: '#f4f2f8', card: '#ffffff', text: '#1f1b2e', muted: '#6b6680', brand: '#7c3aed', box: '#f3eeff' };

type Block =
  | { kind: 'text'; lines: string[] }
  | { kind: 'details'; rows: [ label: string, value: string ][] }
  | { kind: 'button'; url: string };

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const anchor = (url: string, label: string, style: string) =>
  `<a href="${escapeHtml(url)}" style="${style}">${label}</a>`;

const textLink = (url: string) => anchor(url, escapeHtml(url), `color:${COLOR.brand};word-break:break-all;`);

/** Splitting on a captured group puts the URLs at the odd positions. */
const linkify = (line: string) =>
  line.split(INLINE_URL).map((part, i) => (i % 2 ? textLink(part) : escapeHtml(part))).join('');

function buttonLabel(url: string): string {
  if (url.includes('/book/confirmar/')) return 'Confirmar';
  if (url.includes('/consent-document/')) return 'Descargar documento';
  return 'Abrir enlace';
}

function detailsBlock(lines: string[]): Block {
  return {
    kind: 'details',
    rows: lines.map((line) => {
      const [ , label = '', value = '' ] = DETAIL_LINE.exec(line)!;
      return [ label, value ];
    }),
  };
}

function toBlocks(body: string): Block[] {
  const blocks: Block[] = [];
  let text: string[] = [];
  let details: string[] = [];
  const flushText = () => {
    if (text.length) blocks.push({ kind: 'text', lines: text });
    text = [];
  };
  // A single detail line is not worth a box.
  const flushDetails = () => {
    if (details.length > 1) {
      flushText();
      blocks.push(detailsBlock(details));
    } else {
      text.push(...details);
    }
    details = [];
  };

  for (const paragraph of body.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const lines = paragraph.split('\n').map((line) => line.trim()).filter(Boolean);
    // Detail-only paragraphs ("Fecha: …", blank line, "Hora: …") join one box.
    const onlyDetails = lines.every((line) => DETAIL_LINE.test(line));
    if (!onlyDetails) {
      flushDetails();
      flushText();
    }
    for (const line of lines) {
      if (DETAIL_LINE.test(line)) {
        details.push(line);
        continue;
      }
      flushDetails();
      if (URL_LINE.test(line)) {
        flushText();
        blocks.push({ kind: 'button', url: line });
      } else {
        text.push(line);
      }
    }
    if (!onlyDetails) {
      flushDetails();
      flushText();
    }
  }
  flushDetails();
  flushText();
  return blocks;
}

function renderBlock(block: Block): string {
  switch (block.kind) {
    case 'text':
      return `<p style="margin:0 0 16px;">${block.lines.map(linkify).join('<br>')}</p>`;
    case 'details': {
      const rows = block.rows.map(([ label, value ]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:${COLOR.muted};vertical-align:top;">${escapeHtml(label)}</td>`
        + `<td style="padding:4px 0;font-weight:600;vertical-align:top;">${linkify(value)}</td></tr>`).join('');
      return `<table data-block="details" role="presentation" width="100%" cellpadding="0" cellspacing="0" `
        + `style="margin:0 0 16px;background:${COLOR.box};border-radius:8px;">`
        + `<tr><td style="padding:12px 16px;"><table role="presentation" cellpadding="0" cellspacing="0">${rows}</table></td></tr></table>`;
    }
    case 'button':
      return `<div data-block="button" style="margin:0 0 16px;">`
        + anchor(block.url, buttonLabel(block.url),
          `display:inline-block;padding:12px 24px;background:${COLOR.brand};color:#ffffff;border-radius:8px;font-weight:600;text-decoration:none;`)
        + `<div style="margin-top:8px;font-size:12px;">${textLink(block.url)}</div></div>`;
  }
}

export function renderEmailHtml({ subject, body }: { subject: string; body: string }): string {
  return [
    '<!doctype html>',
    '<html lang="es">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>',
    `<body style="margin:0;padding:0;background:${COLOR.page};">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.page};"><tr><td align="center" style="padding:24px 12px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${COLOR.card};border-radius:12px;`
    + `font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:${COLOR.text};text-align:left;">`,
    `<tr><td style="padding:16px 24px;background:${COLOR.brand};border-radius:12px 12px 0 0;color:#ffffff;font-size:18px;font-weight:700;">PatientNova</td></tr>`,
    '<tr><td style="padding:24px 24px 8px;">',
    `<h1 style="margin:0 0 20px;font-size:19px;line-height:1.3;">${escapeHtml(subject)}</h1>`,
    ...toBlocks(body).map(renderBlock),
    '</td></tr></table>',
    '</td></tr></table>',
    '</body></html>',
  ].join('\n');
}
