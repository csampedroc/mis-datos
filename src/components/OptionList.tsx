import type { TreeOption } from '../lib/decision-tree';

interface Props {
  options: TreeOption[];
  onPick: (option: TreeOption) => void;
}

const LIST_LABEL = 'Opciones';

/** The tree's options as quick replies: a choice stays in the chat, a link leaves it. */
export default function OptionList({ options, onPick }: Props) {
  return (
    <ul class="quick-replies" aria-label={LIST_LABEL}>
      {options.map((option) => (
        <li key={option.label}>
          {'href' in option ? (
            <a href={option.href}>{option.label}</a>
          ) : (
            <button type="button" onClick={() => onPick(option)}>
              {option.label}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
