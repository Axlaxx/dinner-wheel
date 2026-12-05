import { cn } from "@/lib/utils";

const TABS = [
  { key: "wheel", label: "转盘" },
  { key: "pack", label: "开卡包" },
];

export default function ModeTabs({ mode, onChange, disabled = false }) {
  return (
    <div
      role="tablist"
      aria-label="选择玩法"
      className="inline-flex items-center gap-1 rounded-full border-[3px] border-ink bg-panel p-1 shadow-[4px_5px_0_var(--soft)]"
    >
      {TABS.map((tab) => {
        const active = mode === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled}
            onClick={() => onChange(tab.key)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-extrabold tracking-[0.08em] transition",
              active ? "bg-acc text-ink" : "text-muted hover:text-ink",
              disabled && "cursor-not-allowed opacity-50"
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}