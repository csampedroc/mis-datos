import type { TargetedMouseEvent } from 'preact';
import { useId, useRef } from 'preact/hooks';
import chevronIcon from '../assets/icons/chevron-right.svg?raw';
import closeIcon from '../assets/icons/x.svg?raw';
import { COMMON_CASES } from '../lib/chat';
import type { TreeOption } from '../lib/decision-tree';
import Icon from './Icon';

interface Props {
  options: TreeOption[];
  onPick: (option: TreeOption) => void;
}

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
        {COMMON_CASES}
        <Icon svg={chevronIcon} />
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
                  <a href={option.href}>
                    {option.label}
                    <Icon svg={chevronIcon} />
                  </a>
                ) : (
                  <button type="button" onClick={() => choose(option)}>
                    {option.label}
                    <Icon svg={chevronIcon} />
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
