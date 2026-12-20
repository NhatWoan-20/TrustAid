"use client";

/** Trạng thái lỗi: nói chuyện gì xảy ra + cách xử lý, không lộ stack. */
export function ErrorState({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <section className="border border-danger bg-danger/10 rounded p-6">
      <p className="text-danger font-body font-medium">{title}</p>
      <p className="text-danger/90 mt-2 text-sm">{description}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded border border-danger bg-danger/10 px-3 py-1.5 text-xs font-body text-danger hover:bg-danger/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
        >
          Thử lại
        </button>
      )}
    </section>
  );
}
