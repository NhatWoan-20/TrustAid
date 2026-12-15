"use client";

/** Trạng thái rỗng: nói rõ vì sao + việc nên làm, không dùng icon giả. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="border border-rule bg-surface rounded p-12 text-center">
      <p className="text-ink text-lg font-body">{title}</p>
      <p className="text-ink-muted mt-3 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-8">{action}</div>}
    </section>
  );
}
