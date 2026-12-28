export type BadgeTone = 'neutral' | 'success' | 'danger' | 'warning' | 'info';

/** Selo colorido de um status. O texto continua sendo o rótulo, sem acréscimos. */
export function StatusBadge({ tone, label }: { tone: BadgeTone; label: string }) {
  return <span className={`badge badge--${tone}`}>{label}</span>;
}
