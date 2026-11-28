import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// Markdown with tables (GFM), styled with Tailwind classes (no typography plugin).
// Used by the Newell Assistant widget and the /assistant-knowledge page.
const COMPONENTS = {
  p: (props) => <p className="mb-2 last:mb-0" {...props} />,
  ul: (props) => <ul className="list-disc pl-5 mb-2 space-y-0.5" {...props} />,
  ol: (props) => <ol className="list-decimal pl-5 mb-2 space-y-0.5" {...props} />,
  h1: (props) => <h3 className="font-semibold text-base mt-2 mb-1" {...props} />,
  h2: (props) => <h3 className="font-semibold text-sm mt-2 mb-1" {...props} />,
  h3: (props) => <h4 className="font-semibold text-sm mt-2 mb-1" {...props} />,
  a: (props) => <a className="text-indigo-600 underline" target="_blank" rel="noreferrer" {...props} />,
  code: (props) => <code className="bg-slate-100 rounded px-1 text-[0.85em]" {...props} />,
  blockquote: (props) => <blockquote className="border-l-4 border-amber-300 bg-amber-50 pl-3 py-1 mb-2 text-slate-700" {...props} />,
  table: (props) => (
    <div className="overflow-x-auto mb-2">
      <table className="text-xs border-collapse w-full" {...props} />
    </div>
  ),
  th: (props) => <th className="border border-slate-200 bg-slate-50 px-2 py-1 text-left font-semibold" {...props} />,
  td: (props) => <td className="border border-slate-200 px-2 py-1 align-top" {...props} />,
};

export default function MarkdownText({ text }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
      {text || ''}
    </ReactMarkdown>
  );
}
