import { useId, type ReactNode } from 'react';

interface TextProps {
  label: string;
  value: string | undefined;
  onChange: (v: string) => void;
  hint?: string;
  rows?: number;
  type?: string;
  placeholder?: string;
}

export function Text({ label, value = '', onChange, hint, rows, type = 'text', placeholder }: TextProps) {
  const id = useId();
  const shared = { id, value, placeholder, 'aria-describedby': hint ? `${id}h` : undefined };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {rows ? <textarea {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} /> : <input {...shared} type={type} onChange={(e) => onChange(e.target.value)} />}
      {hint && <p className="hint" id={`${id}h`}>{hint}</p>}
    </div>
  );
}

/** One item per line. Blank lines are kept while typing and ignored everywhere else. */
export function Lines({ value, onChange, ...rest }: Omit<TextProps, 'value' | 'onChange' | 'type'> & { value: string[]; onChange: (v: string[]) => void }) {
  return <Text rows={4} {...rest} value={value.join('\n')} onChange={(v) => onChange(v === '' ? [] : v.split('\n'))} hint={rest.hint ?? 'One per line'} />;
}

export function Num({ label, value, onChange, min = 0, step, hint }: { label: string; value: number | null; onChange: (v: number | null) => void; min?: number; step?: string; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="number" inputMode="decimal" min={min} step={step} value={value ?? ''} aria-describedby={hint ? `${id}h` : undefined}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.valueAsNumber)} />
      {hint && <p className="hint" id={`${id}h`}>{hint}</p>}
    </div>
  );
}

export function Pick({ label, value, onChange, options, empty }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; empty?: string }) {
  const id = useId();
  const known = options.some((o) => o.value === value);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={known ? value : ''} onChange={(e) => onChange(e.target.value)}>
        {(empty !== undefined || !known) && <option value="">{empty ?? 'Choose one'}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>;
}

export function Group({ title, onRemove, children }: { title: string; onRemove?: () => void; children: ReactNode }) {
  return (
    <fieldset className="group">
      <legend>{title}</legend>
      {children}
      {onRemove && <button type="button" className="btn btn-small" onClick={onRemove}>Remove {title.toLowerCase()}</button>}
    </fieldset>
  );
}
