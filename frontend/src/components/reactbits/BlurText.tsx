interface BlurTextProps {
  text: string;
  className?: string;
  delayMs?: number;
}

export function BlurText({ text, className = '', delayMs = 45 }: BlurTextProps) {
  const words = text.split(' ');

  return (
    <span className={`inline-flex flex-wrap gap-x-[0.26em] ${className}`}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="animate-blur-in inline-block opacity-0"
          style={{ animationDelay: `${idx * delayMs}ms` }}
        >
          {word}
        </span>
      ))}
    </span>
  );
}
