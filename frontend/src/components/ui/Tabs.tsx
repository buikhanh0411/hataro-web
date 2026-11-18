interface TabItem<K extends string> {
  key: K;
  label: string;
}

interface TabsProps<K extends string> {
  tabs: TabItem<K>[];
  active: K;
  onChange: (key: K) => void;
}

export function Tabs<K extends string>({ tabs, active, onChange }: TabsProps<K>) {
  return (
    <div className="flex items-center gap-1 border-b border-[var(--border-main)] overflow-x-auto no-scrollbar font-mono text-xs">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => onChange(tab.key)}
          className={`px-3 py-2 transition-colors cursor-pointer whitespace-nowrap ${
            active === tab.key
              ? 'text-[var(--accent)] border-b-2 border-[var(--accent)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-heading)]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
