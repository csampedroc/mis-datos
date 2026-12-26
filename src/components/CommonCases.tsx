import type { TargetedMouseEvent } from 'preact';
import { useId, useRef } from 'preact/hooks';
import moveIcon from '../assets/icons/arrow-right-left.svg?raw';
import chevronIcon from '../assets/icons/chevron-right.svg?raw';
import pauseIcon from '../assets/icons/circle-pause.svg?raw';
import listIcon from '../assets/icons/list.svg?raw';
import complainIcon from '../assets/icons/megaphone.svg?raw';
import fixIcon from '../assets/icons/pencil.svg?raw';
import callsIcon from '../assets/icons/phone.svg?raw';
import lookIcon from '../assets/icons/search.svg?raw';
import deleteIcon from '../assets/icons/trash-2.svg?raw';
import closeIcon from '../assets/icons/x.svg?raw';
import { COMMON_CASES } from '../lib/chat';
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

const TEXT = {
  title: 'Casos comunes',
  hint: 'Elige el que más se parece a lo tuyo. Si ninguno calza, ciérralo y cuéntalo con tus palabras.',
  close: 'Cerrar',
};

/** A button that opens the tree's options in a dialog: a choice stays in the chat, a link leaves it. */
export default function CommonCases({ options, onPick }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = () => dialog.current?.close();
  const choose = (option: TreeOption) => {
    close();
    onPick(option);
  };
  const closeOutside = (event: TargetedMouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };

  return (
    <>
      <button
        type="button"
        class="secondary cases-open"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Icon svg={listIcon} />
        {COMMON_CASES}
      </button>
      <dialog ref={dialog} class="cases" aria-labelledby={titleId} onClick={closeOutside}>
        <div class="cases-body">
          <div class="cases-head">
            <h2 id={titleId}>{TEXT.title}</h2>
            <button
              type="button"
              class="secondary cases-close"
              aria-label={TEXT.close}
              onClick={close}
            >
              <Icon svg={closeIcon} />
            </button>
          </div>
          <p class="hint">{TEXT.hint}</p>
          <ul>
            {options.map((option) => (
              <li key={option.label}>
                {'href' in option ? (
                  <a href={option.href}>{caseRow(option)}</a>
                ) : (
                  <button type="button" onClick={() => choose(option)}>
                    {caseRow(option)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
