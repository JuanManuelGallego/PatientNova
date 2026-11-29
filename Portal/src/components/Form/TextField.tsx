import { fillOnTab } from "@/src/utils/fillOnTab";

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  testId?: string;
}

export function TextField({ label, value, onChange, placeholder, hint, testId }: TextFieldProps) {
  return (
    <label className="form-label">
      {label}
      <input
        className="form-input"
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={fillOnTab(placeholder, onChange)}
        data-testid={testId}
      />
      {hint && <span className="form-input-hint">{hint}</span>}
    </label>
  );
}
