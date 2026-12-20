import type { KeyboardEvent } from 'react';

interface Props {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  isDisabled: (value: string) => boolean;
  label?: string;
}

export function OptionPicker({ options, value, onChange, isDisabled, label = 'Talla' }: Props) {
  const available = options.filter(option => !isDisabled(option));
  const selected = available.includes(value) ? value : available[0];

  function navigate(event: KeyboardEvent<HTMLButtonElement>, option: string) {
    const index = available.indexOf(option);
    const count = available.length;
    if (!count || event.altKey || event.ctrlKey || event.metaKey) return;
    const next: Record<string, number> = {
      ArrowDown: (index + 1) % count, ArrowRight: (index + 1) % count,
      ArrowUp: (index + count - 1) % count, ArrowLeft: (index + count - 1) % count,
      Home: 0, End: count - 1,
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const target = next[event.key];
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button:enabled')[target]?.focus();
    onChange(available[target]);
  }

  return (
    <div role="radiogroup" aria-label={label} className="size-options">
      {options.map(option => {
        const disabled = isDisabled(option);
        return (
          <button type="button" role="radio" key={option} aria-checked={!disabled && option === value}
            tabIndex={option === selected ? 0 : -1} disabled={disabled}
            title={'Talla ' + option + (disabled ? ' agotada' : '')}
            onClick={() => { if (!disabled) onChange(option); }}
            onKeyDown={event => navigate(event, option)}>
            {option}
          </button>
        );
      })}
    </div>
  );
}
