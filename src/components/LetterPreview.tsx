import { templateParts, type TemplateValues } from '../lib/template';

interface Props {
  template: string;
  values: TemplateValues;
  signature: string | null;
}

const PLACEHOLDERS: TemplateValues = {
  company_name: 'nombre de la empresa',
  full_name: 'tus nombres y apellidos',
  id_number: 'tu cédula',
  notification_address: 'tu correo',
  request: 'lo que pides',
};
const SIGNATURE_ALT = 'Tu firma';

/** The letter as the company will read it: what the person filled is highlighted, the rest waits. */
export default function LetterPreview({ template, values, signature }: Props) {
  const filled = (key: string) => Boolean(values[key]?.trim());
  const part = (key: string) => {
    if (key === 'signature')
      return signature && <img class="preview-signature" src={signature} alt={SIGNATURE_ALT} />;
    if (filled(key)) return <mark class="filled">{values[key]!.trim()}</mark>;
    return <span class="empty">{PLACEHOLDERS[key]}</span>;
  };

  return (
    <div class="sheet" data-testid="letter-preview">
      {templateParts(template, filled).map((item, index) =>
        'text' in item ? item.text : <span key={index}>{part(item.key)}</span>,
      )}
    </div>
  );
}
