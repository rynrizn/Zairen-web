import { cn } from '../../lib/utils';

interface Props {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  isDisabled: (value: string) => boolean;
  label?: string;
}

export function OptionPicker({ options, value, onChange, isDisabled, label = 'Talla' }: Props) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(option => (
        <button type="button" key={option} aria-pressed={option === value}
          disabled={isDisabled(option)} onClick={() => onChange(option)}
          className={cn('min-w-10 p-2 border border-store-border hover:border-store-accent disabled:opacity-50 disabled:line-through',
            option === value && 'border-store-accent text-store-accent bg-store-panel')}>
          {option}
        </button>
      ))}
    </div>
  );
}
