import React, { useMemo } from 'react';

// A drawing of the leaf at its true proportions, placed from the same layout the
// PDF uses (mm from the top-left corner, y = baseline). It is a preview: the PDF
// from cheque_pdf.py is what prints, and it also shrinks the words when needed.
const PT = 0.3528; // mm per point
const FONT = 'Helvetica, Arial, sans-serif';

let ctx;
const textWidthMm = (text, sizePt, bold = true) => {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `${bold ? 'bold ' : ''}${sizePt}px ${FONT}`;
  return ctx.measureText(text).width * PT;
};
const star = (layout, text) => (layout.stars !== false && text ? `**${text}**` : text);

const splitWords = (words, l1, l2, bold) => {
  const tokens = (words || '').split(/\s+/).filter(Boolean);
  const size = Math.min(l1.size, l2.size);
  const lines = ['', ''];
  let i = 0;
  [l1, l2].forEach((spec, n) => {
    const line = [];
    while (i < tokens.length) {
      const trial = [...line, tokens[i]].join(' ');
      if (textWidthMm(trial, size, bold) > (spec.width || 120) && line.length) break;
      line.push(tokens[i]);
      i += 1;
    }
    lines[n] = line.join(' ');
  });
  return { lines, size, overflow: i < tokens.length };
};

const dateDigits = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}${m}${y}`;
};

export default function ChequePreview({ layout, payee, amount, chequeDate, words, acPayee, guides = false }) {
  const bold = layout?.bold !== false;
  const w = useMemo(() => (layout ? splitWords(star(layout, words), layout.words1, layout.words2, layout.bold !== false) : null),
    [layout, words]);
  if (!layout) return null;
  const weight = bold ? '700' : '400';

  const t = (spec, text, extra = {}) => (
    <text x={spec.x} y={spec.y} fontSize={(extra.size || spec.size) * PT} fontFamily={FONT} fontWeight={weight}
      fill="#0f172a" {...extra.attrs}>{text}</text>
  );
  const d = layout.date;
  const digits = dateDigits(chequeDate);
  const figures = amount ? Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
  const k = layout.acPayee;
  const ku = k.size / 8;                  // crossing proportions, as cheque_pdf._draw_crossing
  const bearer = layout.bearer;
  const guideFields = ['date', 'payee', 'words1', 'words2', 'amount',
    'acPayee', ...(bearer?.show ? ['bearer'] : [])];

  return (
    <div>
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="w-full bg-white border border-slate-300 rounded"
        role="img" aria-label="Cheque preview">
        {guides && guideFields.map((f) => (
          <g key={f} stroke="#94a3b8" strokeWidth="0.2">
            <line x1={layout[f].x - 2} y1={layout[f].y} x2={layout[f].x + 2} y2={layout[f].y} />
            <line x1={layout[f].x} y1={layout[f].y - 2} x2={layout[f].x} y2={layout[f].y + 2} />
            {layout[f].width && (
              <line x1={layout[f].x} y1={layout[f].y + 0.6} x2={layout[f].x + layout[f].width} y2={layout[f].y + 0.6}
                strokeDasharray="1 1.5" />
            )}
          </g>
        ))}
        {d.style === 'boxes'
          ? digits.split('').map((c, i) => {
            const gap = (d.groupGap || 0) * ((i >= 2 ? 1 : 0) + (i >= 4 ? 1 : 0));
            return (
              <text key={i} x={d.x + i * d.pitch + d.pitch / 2 + gap} y={d.y} fontSize={d.size * PT}
                fontFamily={FONT} fontWeight={weight} textAnchor="middle" fill="#0f172a">{c}</text>
            );
          })
          : digits && t(d, `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`)}
        {payee && t(layout.payee, star(layout, payee))}
        {bearer?.show && t(bearer, 'XXXXXXX')}
        {w && w.lines[0] && t(layout.words1, w.lines[0], { size: w.size })}
        {w && w.lines[1] && t(layout.words2, w.lines[1], { size: w.size })}
        {figures && t(layout.amount, star(layout, figures))}
        {acPayee && (
          <g transform={`translate(${k.x} ${k.y}) rotate(${-(k.angle ?? 35)})`} fill="#0f172a">
            <line x1={0} y1={0} x2={38 * ku} y2={0} stroke="#0f172a" strokeWidth="0.32" />
            <line x1={5.7 * ku} y1={-8.4 * ku} x2={31 * ku} y2={-8.4 * ku} stroke="#0f172a" strokeWidth="0.32" />
            <text x={5.5 * ku} y={-5.3 * ku} fontSize={k.size * PT} fontFamily={FONT} fontWeight={weight}>NOT NEGOTIABLE</text>
            <text x={5.5 * ku} y={-1.5 * ku} fontSize={k.size * PT} fontFamily={FONT} fontWeight={weight}>A/C PAYEE ONLY</text>
          </g>
        )}
      </svg>
      {w?.overflow && (
        <p className="text-xs text-red-600 mt-1">
          The amount in words may not fit on the two lines. Widen them on the Layouts tab.
        </p>
      )}
    </div>
  );
}
