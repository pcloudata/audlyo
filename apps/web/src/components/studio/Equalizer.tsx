export function Equalizer({
  colorClass = "bg-orange-400",
  active = true,
}: {
  colorClass?: string;
  active?: boolean;
}) {
  if (!active) {
    return (
      <div className="flex h-3.5 items-end gap-0.5 px-1 opacity-35">
        <span className={`h-1.5 w-0.5 rounded-full ${colorClass}`} />
        <span className={`h-1.5 w-0.5 rounded-full ${colorClass}`} />
        <span className={`h-1.5 w-0.5 rounded-full ${colorClass}`} />
        <span className={`h-1.5 w-0.5 rounded-full ${colorClass}`} />
      </div>
    );
  }
  return (
    <div className="flex h-3.5 items-end gap-0.5 px-1">
      <span
        className={`h-3.5 w-0.5 origin-bottom rounded-full animate-wave-1 ${colorClass}`}
      />
      <span
        className={`h-3.5 w-0.5 origin-bottom rounded-full animate-wave-2 ${colorClass}`}
      />
      <span
        className={`h-3.5 w-0.5 origin-bottom rounded-full animate-wave-3 ${colorClass}`}
      />
      <span
        className={`h-3.5 w-0.5 origin-bottom rounded-full animate-wave-4 ${colorClass}`}
      />
    </div>
  );
}
