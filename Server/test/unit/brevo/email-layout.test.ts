import { describe, it, expect } from 'vitest';
import { renderEmailHtml } from '../../../src/brevo/email-layout.js';

const render = (body: string, subject = 'Asunto') => renderEmailHtml({ subject, body });
const count = (html: string, part: string) => html.split(part).length - 1;

describe('renderEmailHtml', () => {
  it('wraps the text in the shared layout with the subject as heading', () => {
    const html = render('Hola', 'Cita confirmada');

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('PatientNova');
    expect(html).toMatch(/<h1[^>]*>Cita confirmada<\/h1>/);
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
    expect(html).toMatch(/Banco<\/td>\s*<td[^>]*>Uno<\/td>/);
    expect(html).toMatch(/Número de cuenta<\/td>\s*<td[^>]*>123<\/td>/);
  });

  it('joins "Label: value" paragraphs separated by blank lines into one box', () => {
    const html = render('Su cita:\n\nFecha: 1 de enero\n\nHora: 10:00 a. m.\n\nGracias');

    expect(count(html, 'data-block="details"')).toBe(1);
    expect(html).toMatch(/Hora<\/td>\s*<td[^>]*>10:00 a\. m\.<\/td>/);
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
    [ 'https://x.test/book/confirmar/tok_en-1', 'Confirmar' ],
    [ 'https://api.test/v1/consent-document/public/download/c1.pdf', 'Descargar documento' ],
    [ 'https://x.test/book/ana', 'Abrir enlace' ],
  ])('shows a URL on its own line (%s) as a button, keeping the address visible', (url, label) => {
    const html = render(`Abre esto:\n${url}`);

    expect(html).toMatch(new RegExp(`data-block="button"[\\s\\S]*>${label}</a>`));
    expect(count(html, `href="${url}"`)).toBe(2);
    expect(html).toContain(`>${url}</a>`);
    expect(html).toMatch(/<p[^>]*>Abre esto:<\/p>/);
  });
});
