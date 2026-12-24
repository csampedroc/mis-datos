import { useState } from 'preact/hooks';
import type { DirectoryEntry } from '../lib/companies';
import { searchCompanies } from '../lib/directory';

interface Props {
  companies: DirectoryEntry[];
  /** The letter page each choice opens. */
  letterPath: string;
  companyParam: string;
}

const SEARCH_ID = 'company-search';
const HINT_ID = 'company-search-hint';
const SEARCH_LABEL = 'Busca la empresa';
const searchHint = (count: number) =>
  `Tenemos ${count} empresas en la lista. Escribe el nombre para buscar la tuya.`;
const LIST_LABEL = 'Empresas';
const NO_MATCH = 'No la tenemos en la lista.';
const WRITE_IT = 'No está en la lista: la escribo yo';

/** The directory as one tap per company, filtered as the person types. */
export default function CompanyPicker({ companies, letterPath, companyParam }: Props) {
  const [query, setQuery] = useState('');
  const found = searchCompanies(companies, query);
  const href = (slug: string) => `${letterPath}?${new URLSearchParams({ [companyParam]: slug })}`;

  return (
    <div class="company-picker">
      <label for={SEARCH_ID}>{SEARCH_LABEL}</label>
      <p class="hint" id={HINT_ID}>
        {searchHint(companies.length)}
      </p>
      <input
        id={SEARCH_ID}
        type="search"
        aria-describedby={HINT_ID}
        autocomplete="off"
        value={query}
        onInput={(event) => setQuery(event.currentTarget.value)}
      />
      <a class="write-it" href={letterPath}>
        {WRITE_IT}
      </a>
      <p class="hint" role="status">
        {query.trim() && found.length === 0 && NO_MATCH}
      </p>
      <ul class="pick-list" aria-label={LIST_LABEL}>
        {found.map((company) => (
          <li key={company.slug}>
            <a href={href(company.slug)}>{company.name}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
