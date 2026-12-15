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
    <section className="border border-[#E5736F] bg-[#fbeaea] rounded p-6">
      <p className="text-[#A32D2D] font-body font-medium">{title}</p>
      <p className="text-[#A32D2D]/90 mt-2 text-sm">{description}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded border border-[#E5736F] bg-[#fbeaea] px-3 py-1.5 text-xs font-body text-[#A32D2D] hover:bg-[#f5dcdc] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A32D2D]"
        >
          Thử lại
        </button>
      )}
    </section>
  );
}
