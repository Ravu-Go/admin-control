import type { CSSProperties } from 'react';
/**
 * Odometer digits: each digit rolls from 0 to its value with a small left-to-right stagger (bento motion).
 * The real characters stay in the DOM, so text content, tests and screen readers read the plain value;
 * the rolling column is drawn by CSS (::before) over transparent glyphs. Reduced motion shows the value at rest.
 * Re-keyed by value, so a changed figure rolls again.
 */
export function RollingNumber({ value }: { value: string }) {
  let digit = 0;
  return <span className="roll" key={value}>{[...value].map((char, index) => /\d/.test(char)
    ? <span key={index} className="roll-digit" style={{ '--d': Number(char), '--i': digit++ } as CSSProperties}>{char}</span>
    : <span key={index} className="roll-char">{char}</span>)}</span>;
}
