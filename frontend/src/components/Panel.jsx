export function Panel({ title, right, children, className = "", testId }) {
  return (
    <section
      data-testid={testId}
      className={`bg-[#121214] border border-[#27272A] flex flex-col ${className}`}
    >
      {title && (
        <header className="h-9 px-3 border-b border-[#27272A] flex items-center justify-between bg-[#0A0A0A] shrink-0">
          <span className="font-mono text-[11px] tracking-[0.18em] text-[#A1A1AA] uppercase">{title}</span>
          <div>{right}</div>
        </header>
      )}
      <div className="flex-1 min-h-0 overflow-auto">{children}</div>
    </section>
  );
}

export function StatusBadge({ status }) {
  const map = {
    ON_AIR: { cls: "bg-[#FF3B30] text-white", label: "ON AIR" },
    PREVIEW: { cls: "bg-[#22C55E] text-black", label: "PREVIEW" },
    OFFLINE: { cls: "bg-[#27272A] text-[#A1A1AA]", label: "OFFLINE" },
  };
  const v = map[status] || map.OFFLINE;
  return (
    <span className={`px-2 py-0.5 font-mono text-[10px] tracking-widest font-bold ${v.cls}`}>
      {v.label}
    </span>
  );
}
