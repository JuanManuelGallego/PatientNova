/**
 * The one HTML layout of every email, derived from its plain text: blank lines split paragraphs,
 * consecutive "Label: value" lines become a details box, and a URL on its own line becomes a button.
 * Styles are inline because many mail clients drop stylesheets; the `<style>` block only adds dark mode.
 */
import { config } from '../utils/config/config.js';
import { DEFAULT_LANGUAGE, type Language } from '../i18n/languages.js';
import { messages } from '../i18n/messages.js';

// French puts a space before the colon ("Lieu : …").
const DETAIL_LINE = /^(\p{L}[\p{L}' ]{0,29}?) ?: (\S.*)$/u;
const URL_LINE = /^https?:\/\/\S+$/;
const INLINE_URL = /(https?:\/\/\S*[^\s.,;:!?)])/;

const COLOR = {
  page: '#f4f2f8', card: '#ffffff', text: '#1f1b2e', muted: '#5f5a73', brand: '#7c3aed', box: '#f3eeff',
  brandText: '#5b21b6', name: '#2e1065', rule: '#ece8f6',
};
const DARK = {
  page: '#0f0e17', card: '#1a1825', text: '#ecebf5', muted: '#b4b0c8', link: '#c4b5fd', box: '#2a2440',
  rule: '#2f2b42',
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const WRAP = 'overflow-wrap:anywhere;word-break:break-word;';
const PREVIEW_LENGTH = 140;

// `!important` is what lets these win over the inline styles.
const DARK_STYLE = [
  '<style>',
  '@media (prefers-color-scheme: dark) {',
  `.pn-page { background:${DARK.page} !important; }`,
  `.pn-card { background:${DARK.card} !important; color:${DARK.text} !important; }`,
  `.pn-box { background:${DARK.box} !important; }`,
  `.pn-muted { color:${DARK.muted} !important; }`,
  `.pn-link { color:${DARK.link} !important; }`,
  `.pn-header { border-bottom-color:${DARK.rule} !important; }`,
  `.pn-brand { color:${DARK.link} !important; }`,
  `.pn-name { color:${DARK.text} !important; }`,
  '}',
  '</style>',
].join('\n');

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

const textLink = (url: string) =>
  `<a href="${escapeHtml(url)}" class="pn-link" style="color:${COLOR.brand};${WRAP}">${escapeHtml(url)}</a>`;

/** Splitting on a captured group puts the URLs at the odd positions. */
const linkify = (line: string) =>
  line.split(INLINE_URL).map((part, i) => (i % 2 ? textLink(part) : escapeHtml(part))).join('');

function buttonLabel(url: string, lang: Language): string {
  const labels = messages(lang).email.buttons;
  if (url.includes('/book/confirmar/')) return labels.confirm;
  if (url.includes('/consent-document/')) return labels.download;
  if (/\/book\/[^/]+\/appointments$/.test(url)) return labels.appointments;
  if (/\/book\/[^/]+$/.test(url)) return labels.slots;
  return labels.open;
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

// The button is a table cell because Outlook ignores padding on links.
function renderButton(url: string, lang: Language): string {
  return '<div data-block="button" style="margin:0 0 20px;">'
    + '<table role="presentation" cellpadding="0" cellspacing="0"><tr>'
    + `<td align="center" bgcolor="${COLOR.brand}" style="background:${COLOR.brand};border-radius:8px;mso-padding-alt:14px 28px;">`
    + `<a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 28px;color:#ffffff;font-weight:700;line-height:20px;text-decoration:none;">${buttonLabel(url, lang)}</a>`
    + '</td></tr></table>'
    + `<div style="margin-top:10px;font-size:13px;">${textLink(url)}</div></div>`;
}

// Each label sits above its value: two columns squeeze dates and links on a phone.
function renderDetails(rows: [ label: string, value: string ][]): string {
  const items = rows.map(([ label, value ], i) =>
    `<div style="padding-top:${i ? 12 : 0}px;">`
    + `<div class="pn-muted" style="font-size:13px;color:${COLOR.muted};">${escapeHtml(label)}</div>`
    + `<div style="font-weight:600;${WRAP}">${linkify(value)}</div></div>`).join('');
  return '<table data-block="details" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;">'
    + `<tr><td class="pn-box" style="padding:16px;background:${COLOR.box};border-radius:8px;">${items}</td></tr></table>`;
}

function renderBlock(block: Block, lang: Language): string {
  switch (block.kind) {
    case 'text':
      return `<p style="margin:0 0 16px;">${block.lines.map(linkify).join('<br>')}</p>`;
    case 'details':
      return renderDetails(block.rows);
    case 'button':
      return renderButton(block.url, lang);
  }
}

/** What the inbox shows beside the subject. Links stay out of it: one may carry a booking token. */
function previewText(blocks: Block[]): string {
  return blocks
    .flatMap((block) => (block.kind === 'text' ? block.lines : []))
    .join(' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PREVIEW_LENGTH);
}

// The brand name is real text, so the header still reads when a client blocks the logo.
function renderHeader(providerName?: string): string {
  const logoUrl = `${config.portal.url.replace(/\/+$/, '')}/email/logo.png`;
  const brand = '<table role="presentation" cellpadding="0" cellspacing="0"><tr>'
    + `<td style="padding-right:8px;"><img src="${escapeHtml(logoUrl)}" width="28" height="28" alt="" style="display:block;border:0;"></td>`
    + `<td class="pn-brand" style="font-size:13px;font-weight:700;color:${COLOR.brandText};">Patient Nova</td>`
    + '</tr></table>';
  const provider = providerName
    ? `<div data-provider class="pn-name" style="margin-top:10px;font-size:22px;line-height:1.3;font-weight:700;color:${COLOR.name};${WRAP}">${escapeHtml(providerName)}</div>`
    : '';
  return `<tr><td class="pn-header" style="padding:14px 24px 16px;border-top:5px solid ${COLOR.brand};border-bottom:1px solid ${COLOR.rule};border-radius:12px 12px 0 0;">`
    + `${brand}${provider}</td></tr>`;
}

/** `providerName` heads patient emails; emails to the professional leave it out. */
export function renderEmailHtml({ subject, body, providerName, language = DEFAULT_LANGUAGE }: {
  subject: string;
  body: string;
  providerName?: string | undefined;
  language?: Language | undefined;
}): string {
  const blocks = toBlocks(body);
  return [
    '<!doctype html>',
    `<html lang="${language}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light dark">',
    '<meta name="supported-color-schemes" content="light dark">',
    `<title>${escapeHtml(subject)}</title>`,
    DARK_STYLE,
    '</head>',
    `<body class="pn-page" style="margin:0;padding:0;background:${COLOR.page};">`,
    `<div data-preview style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(previewText(blocks))}</div>`,
    `<table class="pn-page" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.page};"><tr><td align="center" style="padding:24px 12px;">`,
    // Outlook ignores max-width, so it gets a fixed-width table of its own.
    '<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0"><tr><td><![endif]-->',
    `<table class="pn-card" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${COLOR.card};border-radius:12px;`
    + `font-family:${FONT};font-size:16px;line-height:1.5;color:${COLOR.text};text-align:left;">`,
    renderHeader(providerName?.trim()),
    '<tr><td style="padding:24px 24px 8px;">',
    `<h1 style="margin:0 0 20px;font-size:20px;line-height:1.3;">${escapeHtml(subject)}</h1>`,
    ...blocks.map((block) => renderBlock(block, language)),
    '</td></tr></table>',
    '<!--[if mso]></td></tr></table><![endif]-->',
    `<div class="pn-muted" style="padding:16px 12px 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${COLOR.muted};">${escapeHtml(messages(language).email.footer)}</div>`,
    '</td></tr></table>',
    '</body></html>',
  ].join('\n');
}
