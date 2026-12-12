import { cn } from "@/lib/utils";

interface ChipsProps {
  options: readonly { value: string; label: string; count?: number }[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}

export function Chips({ options, value, onChange, label }: ChipsProps) {
  return (
    <div role="group" aria-label={label} className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
              active
                ? "border-primary bg-primary text-primary-foreground shadow-brand"
                : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn("ml-1.5 text-xs", active ? "opacity-90" : "opacity-70")}>
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
