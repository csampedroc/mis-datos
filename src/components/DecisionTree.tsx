import { useState } from 'preact/hooks';
import { track } from '../lib/analytics';
import { START_NODE, type TreeNode, type TreeOption } from '../lib/decision-tree';
import { companyStepPath } from '../lib/rights';

interface Props {
  nodes: TreeNode[];
}

export default function DecisionTree({ nodes }: Props) {
  const [path, setPath] = useState([START_NODE]);
  const node = nodes.find((n) => n.id === path.at(-1))!;

  const go = (next: string) => {
    setPath([...path, next]);
    requestAnimationFrame(() => document.getElementById('assistant-step')?.focus());
  };

  const optionControl = (option: TreeOption) => {
    if ('next' in option) {
      return (
        <button type="button" class="secondary" onClick={() => go(option.next)}>
          {option.label}
        </button>
      );
    }
    if ('right' in option) {
      return (
        <a
          class="button button-secondary"
          href={companyStepPath(option.right)}
          onClick={() => track('assistant_result', { right: option.right })}
        >
          {option.label}
        </a>
      );
    }
    return (
      <a class="button button-secondary" href={option.href}>
        {option.label}
      </a>
    );
  };

  return (
    <section aria-live="polite">
      <h2 id="assistant-step" tabIndex={-1}>
        {node.text}
      </h2>
      <ul class="option-list">
        {node.options.map((option) => (
          <li key={option.label}>{optionControl(option)}</li>
        ))}
      </ul>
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
