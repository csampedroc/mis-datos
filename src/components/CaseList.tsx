import moveIcon from '../assets/icons/arrow-right-left.svg?raw';
import chevronIcon from '../assets/icons/chevron-right.svg?raw';
import pauseIcon from '../assets/icons/circle-pause.svg?raw';
import complainIcon from '../assets/icons/megaphone.svg?raw';
import fixIcon from '../assets/icons/pencil.svg?raw';
import callsIcon from '../assets/icons/phone.svg?raw';
import lookIcon from '../assets/icons/search.svg?raw';
import deleteIcon from '../assets/icons/trash-2.svg?raw';
import type { CaseIcon, TreeOption } from '../lib/decision-tree';
import Icon from './Icon';

interface Props {
  options: TreeOption[];
  onPick: (option: TreeOption) => void;
}

const CASE_ICON: Record<CaseIcon, string> = {
  calls: callsIcon,
  look: lookIcon,
  fix: fixIcon,
  delete: deleteIcon,
  pause: pauseIcon,
  move: moveIcon,
  complain: complainIcon,
};

const caseRow = (option: TreeOption) => (
  <>
    <Icon svg={CASE_ICON[option.icon]} />
    <span>{option.label}</span>
    <Icon svg={chevronIcon} />
  </>
);

/** The cases to pick from: a choice goes to onPick, a link leaves the page. */
export default function CaseList({ options, onPick }: Props) {
  return (
    <ul class="case-list">
      {options.map((option) => (
        <li key={option.label}>
          {'href' in option ? (
            <a href={option.href}>{caseRow(option)}</a>
          ) : (
            <button type="button" onClick={() => onPick(option)}>
              {caseRow(option)}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
