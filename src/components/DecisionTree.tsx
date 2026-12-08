import { useState } from 'preact/hooks';
import { track } from '../lib/analytics';
import { START_NODE, type TreeNode } from '../lib/decision-tree';
import type { RightId } from '../lib/rights';

interface Props {
  nodes: TreeNode[];
  rightTitles: Record<RightId, string>;
}

export default function DecisionTree({ nodes, rightTitles }: Props) {
  const [path, setPath] = useState([START_NODE]);
  const node = nodes.find((n) => n.id === path.at(-1))!;

  const go = (next: string) => {
    const target = nodes.find((n) => n.id === next);
    if (target?.type === 'result') track('assistant_result', { right: target.right });
    setPath([...path, next]);
    requestAnimationFrame(() => document.getElementById('assistant-step')?.focus());
  };

  return (
    <section aria-live="polite">
      {node.type === 'question' ? (
        <>
          <h2 id="assistant-step" tabIndex={-1}>
            {node.text}
          </h2>
          <ul class="option-list">
            {node.options.map((option) => (
              <li key={option.next}>
                <button type="button" class="secondary" onClick={() => go(option.next)}>
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div class="card">
          <h2 id="assistant-step" tabIndex={-1}>
            {node.escalate
              ? 'Puedes reclamar ante la SPDP'
              : `Te corresponde: ${rightTitles[node.right]}`}
          </h2>
          <p>{node.explanation.replace(/<!--[\s\S]*?-->/g, '').trim()}</p>
          <div class="actions">
            {node.escalate ? (
              <a class="button" href="/reclamar">
                Cómo reclamar
              </a>
            ) : (
              <a class="button" href={`/solicitud/${node.right}`}>
                Generar mi solicitud
              </a>
            )}
            <a class="button button-secondary" href={`/derechos/${node.right}`}>
              Leer la guía
            </a>
          </div>
        </div>
      )}
      {path.length > 1 && (
        <div class="actions">
          <button type="button" class="secondary" onClick={() => setPath(path.slice(0, -1))}>
            Volver atrás
          </button>
        </div>
      )}
    </section>
  );
}
