/**
 * Privacy & PII redaction utilities.
 * Redacts sensitive numbers (student IDs, phone numbers, card numbers, emails)
 * from public attributes and notifications before ownership verification passes.
 */

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const LONG_DIGIT_PATTERN = /\b(?:\d[ -]*?){6,19}\b/g;
const ID_CODE_PATTERN = /\b(?:NIAT|STU|ID|ROLL)[-_:\s#]*[A-Z0-9]{4,12}\b/gi;

/**
 * Redacts sensitive personal identifiers from text meant for public display.
 */
export function redactSensitiveIdentifiers(text: string): string {
  return text
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(ID_CODE_PATTERN, '[REDACTED_ID]')
    .replace(LONG_DIGIT_PATTERN, '[REDACTED_NUMBER]');
}

/**
 * Wraps untrusted user text in strict delimiters for prompt-injection defense.
 */
export function wrapUntrustedText(label: string, text: string): string {
  const cleaned = text.replace(/<\/?untrusted_[^>]+>/gi, '');
  return `<untrusted_${label}>\n${cleaned}\n</untrusted_${label}>`;
}
