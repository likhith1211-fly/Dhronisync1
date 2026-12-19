import React, { useEffect, useRef } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

interface KaTeXFormulaProps {
  latex: string;
  displayMode?: boolean;
  theme?: 'light' | 'dark';
}

const KaTeXFormula: React.FC<KaTeXFormulaProps> = ({
  latex,
  displayMode = false,
  theme = 'light',
}) => {
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    try {
      katex.render(latex.trim(), el, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      el.textContent = latex;
    }
  }, [latex, displayMode]);

  if (displayMode) {
    return (
      <div
        className={`my-2.5 overflow-x-auto rounded-2xl px-4 py-3 text-center border ${
          theme === 'dark'
            ? 'bg-indigo-900/50 border-indigo-700/70 text-white'
            : 'bg-white border-indigo-100 text-slate-900 shadow-2xs'
        }`}
      >
        <span ref={containerRef} className="inline-block text-sm sm:text-base" />
      </div>
    );
  }

  return (
    <span
      ref={containerRef}
      className={`inline-block align-middle mx-0.5 ${
        theme === 'dark' ? 'text-indigo-50' : 'text-slate-900'
      }`}
    />
  );
};

// Normalize common standalone LaTeX/ASCII math forms before tokenizing
function preprocessMathText(raw: string): string {
  // Normalize \[ ... \] -> $$ ... $$ and \( ... \) -> $ ... $
  let out = raw
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, body) => `\n$$\n${body}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, body) => `$${body}$`);

  // Ensure display $$...$$ starts on clean line boundaries outside code blocks
  const segments = out.split(/(```[\s\S]*?```)/g);
  out = segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg; // preserve code blocks verbatim
      // Convert explicit un-delimited derivatives like dy/dx or d^2y/dx^2 in text into LaTeX fractions
      return seg.replace(
        /(?<![A-Za-z0-9_/$\\])(d\^?2?[a-zA-Z])\s*\/\s*(d[a-zA-Z]\^?2?)(?![A-Za-z0-9_/\\])/g,
        (_m, num, den) => `$\\frac{${num}}{${den}}$`
      );
    })
    .join('');

  return out;
}

function renderInlineSegments(
  text: string,
  theme: 'light' | 'dark',
  keyPrefix: string
): React.ReactNode[] {
  // Tokenize inline $...$, **bold**, `code`, and *italic*
  const tokenRegex = /(\$[^$\n]+?\$|\*\*[^*\n]+?\*\*|`[^`\n]+?`|\*[^*\n]+?\*)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let count = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${count++}`;

    if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      parts.push(
        <KaTeXFormula key={key} latex={token.slice(1, -1)} displayMode={false} theme={theme} />
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong
          key={key}
          className={theme === 'dark' ? 'font-bold text-white' : 'font-bold text-slate-950'}
        >
          {renderInlineSegments(token.slice(2, -2), theme, `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key}
          className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] ${
            theme === 'dark'
              ? 'bg-indigo-900/80 text-indigo-100 border border-indigo-700/60'
              : 'bg-slate-200/70 text-indigo-900'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      parts.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

interface MathMarkdownRendererProps {
  content: string;
  theme?: 'light' | 'dark';
}

export const MathMarkdownRenderer: React.FC<MathMarkdownRendererProps> = ({
  content,
  theme = 'light',
}) => {
  const normalized = preprocessMathText(content || '');

  // First split by fenced code blocks and display math blocks $$...$$
  const blockRegex = /(```[\w-]*\n[\s\S]*?```|\$\$[\s\S]*?\$\$)/g;
  const blocks: Array<{ type: 'code' | 'math' | 'text'; value: string; lang?: string }> = [];
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = blockRegex.exec(normalized)) !== null) {
    if (m.index > cursor) {
      blocks.push({ type: 'text', value: normalized.slice(cursor, m.index) });
    }
    const rawBlock = m[0];
    if (rawBlock.startsWith('```')) {
      const firstNewline = rawBlock.indexOf('\n');
      const lang = firstNewline > 3 ? rawBlock.slice(3, firstNewline).trim() : '';
      const code =
        firstNewline >= 0
          ? rawBlock.slice(firstNewline + 1, rawBlock.endsWith('```') ? -3 : undefined).trimEnd()
          : rawBlock.slice(3, -3);
      blocks.push({ type: 'code', value: code, lang });
    } else {
      blocks.push({ type: 'math', value: rawBlock.slice(2, -2).trim() });
    }
    cursor = blockRegex.lastIndex;
  }
  if (cursor < normalized.length) {
    blocks.push({ type: 'text', value: normalized.slice(cursor) });
  }

  return (
    <div
      className={`space-y-2 text-xs sm:text-[13px] leading-relaxed ${
        theme === 'dark' ? 'text-indigo-100' : 'text-slate-800'
      }`}
    >
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <div
              key={`blk-${bIdx}`}
              className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 text-slate-100 my-2"
            >
              {block.lang && (
                <div className="px-3.5 py-1 bg-slate-900 border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  {block.lang}
                </div>
              )}
              <pre className="p-3.5 overflow-x-auto text-[11px] font-mono leading-relaxed">
                <code>{block.value}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'math') {
          return (
            <KaTeXFormula
              key={`blk-${bIdx}`}
              latex={block.value}
              displayMode={true}
              theme={theme}
            />
          );
        }

        // Parse plain text section into lines: headings, tables, hrs, lists, paragraphs
        const lines = block.value.split('\n');
        const elements: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          const trimmed = line.trim();

          if (!trimmed) {
            i += 1;
            continue;
          }

          if (trimmed === '---' || trimmed === '***') {
            elements.push(
              <hr
                key={`el-${bIdx}-${i}`}
                className={
                  theme === 'dark' ? 'border-indigo-800/80 my-2' : 'border-slate-200 my-2'
                }
              />
            );
            i += 1;
            continue;
          }

          // Markdown Headings (# .. ####)
          const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
          if (headingMatch) {
            const level = headingMatch[1].length;
            const headingText = headingMatch[2];
            elements.push(
              <div
                key={`el-${bIdx}-${i}`}
                className={`font-bold tracking-tight pt-1.5 ${
                  level <= 2
                    ? 'text-sm sm:text-base'
                    : level === 3
                    ? 'text-xs sm:text-sm'
                    : 'text-xs sm:text-[13px]'
                } ${theme === 'dark' ? 'text-white' : 'text-slate-950'}`}
              >
                {renderInlineSegments(headingText, theme, `h-${bIdx}-${i}`)}
              </div>
            );
            i += 1;
            continue;
          }

          // Markdown Table detection
          if (
            trimmed.startsWith('|') &&
            i + 1 < lines.length &&
            lines[i + 1].trim().startsWith('|') &&
            lines[i + 1].includes('---')
          ) {
            const parseRow = (rowStr: string) =>
              rowStr
                .trim()
                .replace(/^\|/, '')
                .replace(/\|$/, '')
                .split('|')
                .map((cell) => cell.trim());

            const headers = parseRow(trimmed);
            i += 2; // skip header + separator
            const rows: string[][] = [];
            while (i < lines.length && lines[i].trim().startsWith('|')) {
              rows.push(parseRow(lines[i]));
              i += 1;
            }

            elements.push(
              <div key={`tbl-${bIdx}-${i}`} className="overflow-x-auto my-2 rounded-xl border border-slate-200/30">
                <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                  <thead>
                    <tr
                      className={
                        theme === 'dark'
                          ? 'bg-indigo-900/70 text-indigo-100'
                          : 'bg-slate-100 text-slate-900'
                      }
                    >
                      {headers.map((h, hIdx) => (
                        <th key={hIdx} className="px-3 py-2 font-bold border-b border-slate-300/30">
                          {renderInlineSegments(h, theme, `th-${bIdx}-${i}-${hIdx}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className={
                          theme === 'dark'
                            ? 'border-b border-indigo-800/50'
                            : 'border-b border-slate-200/80'
                        }
                      >
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 align-top">
                            {renderInlineSegments(cell, theme, `td-${bIdx}-${rIdx}-${cIdx}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            continue;
          }

          // Bullet list item
          if (/^[-*•]\s+/.test(trimmed)) {
            const listItems: string[] = [];
            while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
              listItems.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
              i += 1;
            }
            elements.push(
              <ul key={`ul-${bIdx}-${i}`} className="list-disc pl-5 space-y-1">
                {listItems.map((item, idx) => (
                  <li key={idx}>{renderInlineSegments(item, theme, `li-${bIdx}-${i}-${idx}`)}</li>
                ))}
              </ul>
            );
            continue;
          }

          // Numbered list item
          if (/^\d+[.)]\s+/.test(trimmed)) {
            const olItems: string[] = [];
            while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
              olItems.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
              i += 1;
            }
            elements.push(
              <ol key={`ol-${bIdx}-${i}`} className="list-decimal pl-5 space-y-1">
                {olItems.map((item, idx) => (
                  <li key={idx}>{renderInlineSegments(item, theme, `oli-${bIdx}-${i}-${idx}`)}</li>
                ))}
              </ol>
            );
            continue;
          }

          // Regular paragraph line
          elements.push(
            <p key={`p-${bIdx}-${i}`} className="leading-relaxed">
              {renderInlineSegments(trimmed, theme, `p-${bIdx}-${i}`)}
            </p>
          );
          i += 1;
        }

        return (
          <div key={`txt-${bIdx}`} className="space-y-1.5">
            {elements}
          </div>
        );
      })}
    </div>
  );
};
