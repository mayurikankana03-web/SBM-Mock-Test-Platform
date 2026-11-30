import { useEffect, useState } from 'react';

declare global {
  interface Window {
    katex?: { renderToString: (tex: string, opts?: Record<string, unknown>) => string };
  }
}

const KATEX_VERSION = '0.16.11';
let loader: Promise<void> | null = null;

function loadKatex(): Promise<void> {
  if (window.katex) return Promise.resolve();
  if (loader) return loader;
  loader = new Promise<void>((resolve) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `https://cdn.jsdelivr.net/npm/katex@${KATEX_VERSION}/dist/katex.min.css`;
    document.head.appendChild(css);

    const script = document.createElement('script');
    script.src = `https://cdn.jsdelivr.net/npm/katex@${KATEX_VERSION}/dist/katex.min.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => resolve(); // keep showing plain text if the CDN is blocked
    document.head.appendChild(script);
  });
  return loader;
}

type Part = { kind: 'text' | 'math'; value: string; display: boolean };

function split(text: string): Part[] {
  const parts: Part[] = [];
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push({ kind: 'text', value: text.slice(last, m.index), display: false });
    parts.push({ kind: 'math', value: (m[1] ?? m[2]) as string, display: m[1] !== undefined });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', value: text.slice(last), display: false });
  return parts;
}

/** Renders text, turning $inline$ and $$display$$ LaTeX into formulas (KaTeX loaded on demand). */
export function MathText({ text, className }: { text: string; className?: string }) {
  const hasMath = /\$[^$]+\$/.test(text);
  const [ready, setReady] = useState(!!window.katex);

  useEffect(() => {
    if (!hasMath || ready) return;
    let active = true;
    loadKatex().then(() => { if (active) setReady(!!window.katex); });
    return () => { active = false; };
  }, [hasMath, ready]);

  if (!hasMath || !ready || !window.katex) {
    return <span className={`whitespace-pre-line ${className ?? ''}`}>{text}</span>;
  }

  const katex = window.katex;
  return (
    <span className={`whitespace-pre-line ${className ?? ''}`}>
      {split(text).map((p, i) => {
        if (p.kind === 'text') return <span key={i}>{p.value}</span>;
        const html = katex.renderToString(p.value, { throwOnError: false, displayMode: p.display, trust: false });
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </span>
  );
}
