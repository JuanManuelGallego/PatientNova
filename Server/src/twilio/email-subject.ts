/** "Asunto:", "Subject:" or "Objet :", the header line of each language's templates. */
const SUBJECT_LINE = /^\s*(?:Asunto|Subject|Objet) ?:(.*)$/;

/**
 * Message templates start with a subject header line. For email that line becomes the subject and is
 * stripped from the body; text without the header is returned unchanged with a null subject.
 */
export function splitSubjectLine(text: string): { subject: string | null; body: string } {
  const [ first = '', ...rest ] = text.split('\n');
  const match = SUBJECT_LINE.exec(first);
  if (!match) return { subject: null, body: text };
  const subject = match[ 1 ]!.trim();
  return { subject: subject || null, body: rest.join('\n').trimStart() };
}
