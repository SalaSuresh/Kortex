import React from 'react';

export interface MarkdownRendererProps {
  content: string;
}

/**
 * Lightweight component that parses custom markdown syntax (headings, bold, lists, code inline).
 */
export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  if (!content) return null;
  const lines = content.split('\n');
  let inList = false;
  let listItems: React.ReactNode[] = [];
  const elements: React.ReactNode[] = [];

  const parseInline = (str: string): React.ReactNode[] => {
    // Bold parsing (**bold**)
    const parts = str.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      // Inline code parsing (`code`)
      const codeParts = part.split(/(`.*?`)/g);
      return codeParts.map((subPart, subIdx) => {
        if (subPart.startsWith('`') && subPart.endsWith('`')) {
          return (
            <code 
              key={`${idx}-${subIdx}`} 
              style={{
                fontSize: '0.85em', 
                background: 'var(--bg-tertiary)', 
                padding: '2px 6px', 
                borderRadius: '4px',
                border: '1px solid var(--border-color)',
                fontFamily: 'monospace'
              }}
            >
              {subPart.slice(1, -1)}
            </code>
          );
        }
        return subPart;
      });
    }) as any; // Cast as any to resolve nested arrays of elements gracefully in custom parser output
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    
    // Check for bullet list item
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      if (!inList) {
        inList = true;
        listItems = [];
      }
      listItems.push(
        <li key={index} style={{ marginLeft: '1.25rem', marginBottom: '0.25rem' }}>
          {parseInline(trimmed.slice(2))}
        </li>
      );
      return;
    } else {
      if (inList) {
        elements.push(<ul key={`list-${index}`} style={{ marginBottom: '0.75rem' }}>{[...listItems]}</ul>);
        inList = false;
      }
    }

    // Check for headings
    if (trimmed.startsWith('### ')) {
      elements.push(<h4 key={index} style={{ margin: '0.75rem 0 0.25rem', fontWeight: 600 }}>{parseInline(trimmed.slice(4))}</h4>);
    } else if (trimmed.startsWith('## ')) {
      elements.push(<h3 key={index} style={{ margin: '1rem 0 0.5rem', fontWeight: 600 }}>{parseInline(trimmed.slice(3))}</h3>);
    } else if (trimmed.startsWith('# ')) {
      elements.push(<h2 key={index} style={{ margin: '1.25rem 0 0.75rem', fontWeight: 700 }}>{parseInline(trimmed.slice(2))}</h2>);
    } else if (trimmed === '') {
      elements.push(<div key={index} style={{ height: '0.5rem' }}></div>);
    } else {
      elements.push(<p key={index} style={{ marginBottom: '0.5rem' }}>{parseInline(line)}</p>);
    }
  });

  if (inList) {
    elements.push(<ul key={`list-end`} style={{ marginBottom: '0.75rem' }}>{[...listItems]}</ul>);
  }

  return <div className="markdown-content">{elements}</div>;
}
