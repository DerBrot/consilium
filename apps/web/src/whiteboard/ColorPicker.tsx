import { useState } from "react";
import { SWATCHES } from "./colors.js";

interface Props {
  value: string;
  onChange(color: string): void;
}

export function ColorPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="color-picker nodrag"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="color-dot"
        style={{ background: value }}
        aria-label="Change colour"
        title="Change colour"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div className="color-menu" role="menu">
          {SWATCHES.map((s) => (
            <button
              key={s.value}
              role="menuitemradio"
              aria-checked={s.value === value}
              aria-label={s.name}
              title={s.name}
              className="color-swatch"
              style={{ background: s.value }}
              onClick={() => {
                onChange(s.value);
                setOpen(false);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
