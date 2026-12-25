import type { InputHTMLAttributes, TargetedMouseEvent } from 'preact';

type Props = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'value' | 'onInput' | 'aria-invalid' | 'aria-describedby'
>;

/** A date field that opens the calendar wherever it is clicked, not only on its icon. */
export default function DateInput(props: Props) {
  const openPicker = (event: TargetedMouseEvent<HTMLInputElement>) => {
    try {
      event.currentTarget.showPicker();
    } catch {
      return;
    }
  };
  return <input {...props} type="date" onClick={openPicker} />;
}
