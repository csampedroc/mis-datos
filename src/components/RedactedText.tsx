import { redactedParts } from '../lib/redact';

/** Redacted text with each replaced value highlighted. */
export default function RedactedText({ text }: { text: string }) {
  return (
    <>
      {redactedParts(text).map((part, index) =>
        part.isLabel ? <mark key={index}>{part.text}</mark> : part.text,
      )}
    </>
  );
}
