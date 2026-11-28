export function Logo({ size = 26, showWord = true, wordClass = '' }: { size?: number; showWord?: boolean; wordClass?: string }) {
  return (
    <span className={`inline-flex items-center select-none ${wordClass}`}>
      <img
        src={showWord ? '/framora-logo.svg' : '/framora-icon.svg'}
        width={showWord ? size * 4.5 : size}
        height={size}
        alt="FRAMORA"
        className="block max-w-none"
      />
    </span>
  );
}
