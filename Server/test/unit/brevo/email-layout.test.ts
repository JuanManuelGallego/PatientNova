import { describe, it, expect } from 'vitest';
import { renderEmailHtml } from '../../../src/brevo/email-layout.js';
import { config } from '../../../src/utils/config/config.js';

const render = (body: string, subject = 'Asunto') => renderEmailHtml({ subject, body });
const count = (html: string, part: string) => html.split(part).length - 1;

describe('renderEmailHtml', () => {
  it('wraps the text in the shared layout with the subject as heading', () => {
    const html = render('Hola', 'Cita confirmada');

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('>Patient Nova</td>');
    expect(html).toMatch(/<h1[^>]*>Cita confirmada<\/h1>/);
  });

  it('heads the card with a purple rule, a small logo served by the Portal, and the brand name', () => {
    const html = render('Hola');
    const logo = `${config.portal.url.replace(/\/+$/, '')}/email/logo.png`;

    expect(html).toContain('border-top:5px solid #7c3aed');
    expect(html).toContain(`<img src="${logo}" width="28" height="28" alt=""`);
    expect(html).toMatch(/font-size:13px;font-weight:700;color:#5b21b6;">Patient Nova<\/td>/);
  });

  it("names the professional below the brand, escaped, and keeps the name out of the inbox preview", () => {
    const html = renderEmailHtml({ subject: 'Hola', body: 'Texto', providerName: 'Dra. <Ana> & Co' });

    expect(html).toMatch(/data-provider[^>]*>Dra\. &lt;Ana&gt; &amp; Co<\/div>/);
    expect(html.indexOf('Patient Nova</td>')).toBeLessThan(html.indexOf('data-provider'));
    expect(html.indexOf('data-provider')).toBeLessThan(html.indexOf('<h1'));
    expect(/<div data-preview[^>]*>([^<]*)<\/div>/.exec(html)![ 1 ]).toBe('Texto');
  });

  it('shows only the brand when there is no professional to name', () => {
    expect(render('Hola')).not.toContain('data-provider');
    expect(renderEmailHtml({ subject: 'x', body: 'Hola', providerName: '  ' })).not.toContain('data-provider');
  });

  it('turns blank-line blocks into paragraphs and single newlines into line breaks', () => {
    const html = render('Hola,\r\nAna\r\n\r\nFeliz día');

    expect(html).toMatch(/<p[^>]*>Hola,<br>Ana<\/p>/);
    expect(html).toMatch(/<p[^>]*>Feliz día<\/p>/);
  });

  it('escapes the subject and the body', () => {
    const html = render(`a & "b" <script>'c'`, '<b>x</b>');

    expect(html).toContain('a &amp; &quot;b&quot; &lt;script&gt;&#39;c&#39;');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<script>');
  });

  it('boxes consecutive "Label: value" lines', () => {
    const html = render('Datos:\n\nBanco: Uno\nNúmero de cuenta: 123');

    expect(count(html, 'data-block="details"')).toBe(1);
    expect(html).toMatch(/>Banco<\/div><div[^>]*>Uno<\/div>/);
    expect(html).toMatch(/>Número de cuenta<\/div><div[^>]*>123<\/div>/);
  });

  it('joins "Label: value" paragraphs separated by blank lines into one box', () => {
    const html = render('Su cita:\n\nFecha: 1 de enero\n\nHora: 10:00 a. m.\n\nGracias');

    expect(count(html, 'data-block="details"')).toBe(1);
    expect(html).toMatch(/>Hora<\/div><div[^>]*>10:00 a\. m\.<\/div>/);
    expect(html).toMatch(/<p[^>]*>Gracias<\/p>/);
  });

  it('leaves a lone "Label: value" line and long sentences with a colon as paragraphs', () => {
    const html = render(
      'Fecha y hora: mañana\n\nHola\n\nPara cancelar o cambiar tu cita, comunícate directamente con Ana: 300',
    );

    expect(html).not.toContain('data-block="details"');
    expect(html).toMatch(/<p[^>]*>Fecha y hora: mañana<\/p>/);
  });

  it('links inline URLs without the trailing punctuation', () => {
    const html = render('Reserva aquí: https://x.test/book/ana?a=1&b=2.');

    expect(html).toMatch(/<a href="https:\/\/x\.test\/book\/ana\?a=1&amp;b=2"[^>]*>https:\/\/x\.test\/book\/ana\?a=1&amp;b=2<\/a>\./);
  });

  it.each([
    [ 'https://x.test/book/confirmar/tok_en-1', 'Confirmar mi cita' ],
    [ 'https://api.test/v1/consent-document/public/download/c1.pdf', 'Descargar documento' ],
    [ 'https://x.test/book/ana', 'Ver horarios' ],
    [ 'https://x.test/book/ana/appointments', 'Ver mis citas' ],
    [ 'https://x.test/', 'Abrir enlace' ],
  ])('shows a URL on its own line (%s) as a button, keeping the address visible', (url, label) => {
    const html = render(`Abre esto:\n${url}`);

    expect(html).toMatch(new RegExp(`data-block="button"[\\s\\S]*>${label}</a>`));
    expect(count(html, `href="${url}"`)).toBe(2);
    expect(html).toContain(`>${url}</a>`);
    expect(html).toMatch(/<p[^>]*>Abre esto:<\/p>/);
  });

  it('keeps the button clickable and padded in Outlook, which ignores padding on links', () => {
    const html = render('https://x.test/book/ana');

    expect(html).toMatch(/<td [^>]*bgcolor="#7c3aed"[^>]*mso-padding-alt:14px 28px[^>]*><a /);
  });

  it('reads at 16px and wraps long links only where needed', () => {
    const html = render('Reserva aquí: https://x.test/book/ana');

    expect(html).toContain('font-size:16px');
    expect(html).toContain('overflow-wrap:anywhere');
    expect(html).not.toContain('break-all');
    expect(html).not.toContain('font-size:12px');
  });

  it('supports dark mode where the mail client allows it', () => {
    const html = render('Hola');

    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).toContain('<meta name="supported-color-schemes" content="light dark">');
    expect(html).toContain('@media (prefers-color-scheme: dark)');
    expect(html).toContain('class="pn-card"');
  });

  it('previews the message text in the inbox, without links or boxed details', () => {
    const html = render('Hola,\n\nConfirma aquí https://x.test/book/confirmar/secreto\n\nBanco: Uno\nCédula: 2\n\nAdiós <ya>');
    const preview = /<div data-preview[^>]*>([^<]*)<\/div>/.exec(html)![ 1 ];

    expect(preview).toBe('Hola, Confirma aquí Adiós &lt;ya&gt;');
    expect(html.indexOf('data-preview')).toBeLessThan(html.indexOf('<table'));
  });

  it('closes with a footer', () => {
    expect(render('Hola')).toContain('Mensaje enviado a través de Patient Nova');
  });
});
