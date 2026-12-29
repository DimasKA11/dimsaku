import { inputClass } from '@/components/amount-input';

/** A YYYY-MM-DD date. Uses the browser's own date picker, because the one for phones does not work there. */
export function DateField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="date"
      aria-label="Tanggal"
      className={`${inputClass} border-solid`}
      style={{ minWidth: 0 }}
      value={value}
      onChange={(event) => {
        // Clearing the field gives an empty text, and a transaction always has a date.
        if (event.target.value) onChange(event.target.value);
      }}
    />
  );
}
