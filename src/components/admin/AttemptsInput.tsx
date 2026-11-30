interface AttemptsInputProps {
  value: number | null;
  onChange: (value: number | null) => void;
}

/** Max attempts field. A null value means unlimited attempts. */
export function AttemptsInput({ value, onChange }: AttemptsInputProps) {
  const unlimited = value === null;
  return (
    <div>
      <label className="input-label">Max Attempts</label>
      <input
        type="number"
        min="1"
        disabled={unlimited}
        className="input-field disabled:opacity-40"
        value={unlimited ? '' : value}
        placeholder={unlimited ? 'Unlimited' : '1'}
        onChange={(e) => onChange(Math.max(1, parseInt(e.target.value, 10) || 1))}
      />
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-navy-300">
        <input type="checkbox" checked={unlimited} onChange={(e) => onChange(e.target.checked ? null : 1)} />
        Unlimited attempts
      </label>
    </div>
  );
}
