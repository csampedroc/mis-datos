/** Warns that business days skip only weekends in years without loaded holidays. */
export default function HolidayNotice({ years }: { years: string[] }) {
  if (years.length === 0) return null;
  return (
    <p class="notice notice-draft" role="note">
      Aún no están cargados los feriados nacionales de {years.join(' y ')}: el cálculo en días
      hábiles solo descuenta sábados y domingos. Revisa el calendario oficial de feriados.
    </p>
  );
}
