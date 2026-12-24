import { useState } from 'preact/hooks';
import type { DirectoryEntry } from '../lib/companies';
import { searchCompanies } from '../lib/directory';

interface Props {
  companies: DirectoryEntry[];
  /** The letter page each choice opens. */
  letterPath: string;
  companyParam: string;
}

const SEARCH_LABEL = 'Busca la empresa';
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
      <label for="company-search">{SEARCH_LABEL}</label>
      <input
        id="company-search"
        type="search"
        autocomplete="off"
        value={query}
        onInput={(event) => setQuery(event.currentTarget.value)}
      />
      <a class="write-it" href={letterPath}>
        {WRITE_IT}
      </a>
      {found.length === 0 && (
        <p class="hint" role="status">
          {NO_MATCH}
        </p>
      )}
      <ul class="option-list" aria-label={LIST_LABEL}>
        {found.map((company) => (
          <li key={company.slug}>
            <a class="button" href={href(company.slug)}>
              {company.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
