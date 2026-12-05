export function StarButton({
  starred,
  onClick,
  label = "Star as good fit",
}: {
  starred: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={starred ? "Remove star" : label}
      aria-pressed={starred}
      title={starred ? "Good fit — click to unstar" : "Star as a good fit"}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
        starred
          ? "text-[#C1440E] hover:bg-[#C1440E]/10"
          : "text-gray-300 hover:bg-gray-100 hover:text-gray-500"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill={starred ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8 6.8 19.5l1-5.8L3.6 9.6l5.8-.8L12 3.5z" />
      </svg>
    </button>
  );
}
