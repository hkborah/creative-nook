import type { ReactNode } from 'react';

export default function SectionHeading({
  eyebrow,
  title,
  copy,
  align = 'left',
}: {
  eyebrow: string;
  title: ReactNode;
  copy?: string;
  align?: 'left' | 'center';
}) {
  return (
    <div className={align === 'center' ? 'max-w-2xl mx-auto text-center mb-14' : 'max-w-2xl mb-14'}>
      <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-4">
        {eyebrow}
      </p>
      <h2 className="font-display text-3xl sm:text-4xl md:text-5xl leading-tight mb-5">{title}</h2>
      {copy ? <p className="text-base opacity-70 leading-relaxed">{copy}</p> : null}
    </div>
  );
}
