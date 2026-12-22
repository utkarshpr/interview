import { useRef } from 'react';
import './study.css';

// A plain textarea with line numbers. Lines do not wrap, so numbers stay aligned.
export function CodeEditor({ value, ...props }) {
  const gutter = useRef(null);
  const lines = Math.max(18, value.split('\n').length);
  return <div className="code-editor">
    <pre ref={gutter} aria-hidden="true">{Array.from({ length: lines }, (_, index) => index + 1).join('\n')}</pre>
    <textarea {...props} value={value} wrap="off" spellCheck="false" onScroll={(event) => { gutter.current.scrollTop = event.target.scrollTop; }}/>
  </div>;
}
