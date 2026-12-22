import { useState } from 'react';
import { go } from '../App';
import { COURSE_ID } from '../content';
import { AUDIENCES } from '../engine/audiences';
import { importModule } from '../engine/io';
import { blockersFor, validate } from '../engine/validate';
import { addModule, isBuiltin, isChangedBuiltin, removeModule, useStore } from '../store';
import { StatusChip } from './common';
import { TopBar } from './TopBar';

export function ImportButton({ onError }: { onError: (e: string | null) => void }) {
  return (
    <label className="btn file-btn">
      Import JSON
      <input
        type="file" accept=".json,application/json" className="sr-only"
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          if (!file) return;
          const r = importModule(await file.text());
          input.value = '';
          if (!r.ok) return onError(`Couldn’t import ${file.name}. ${r.error}`);
          onError(null);
          go(`/edit/${encodeURIComponent(addModule(r.module).id)}`);
        }}
      />
    </label>
  );
}

export function Create() {
  const { modules } = useStore();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <TopBar current="create" />
      <main className="page">
        <h1>Create a module</h1>
        <p className="lead">The guided wizard builds a first draft. You can change everything in the editor afterwards.</p>
        <div className="row">
          <a className="btn btn-primary" href="#/wizard">Start the wizard</a>
          <ImportButton onError={setError} />
        </div>
        {error && <p className="notice notice-bad" role="alert">{error}</p>}
        <p>New to this? <a href={`#/play/${COURSE_ID}`}>Take the short course</a>.</p>
        <h2>Edit a module</h2>
        <ul className="module-list">
          {modules.map((m) => {
            const n = blockersFor(validate(m), 'published').length;
            const removable = !isBuiltin(m.id) || isChangedBuiltin(m);
            return (
              <li key={m.id} className="module-row">
                <div>
                  <h3><a href={`#/edit/${encodeURIComponent(m.id)}`}>{m.title || 'Untitled module'}</a></h3>
                  <p className="meta">
                    <span className="chip">{AUDIENCES[m.audience].label}</span> <StatusChip status={m.status} />{' '}
                    {n > 0 && `${n} to fix before publishing`}
                  </p>
                </div>
                {removable && (
                  <button
                    type="button" className="btn"
                    onClick={() => {
                      const ask = isBuiltin(m.id) ? `Undo all your changes to “${m.title}”?` : `Delete “${m.title}”? This can’t be undone.`;
                      if (window.confirm(ask)) removeModule(m.id);
                    }}
                  >
                    {isBuiltin(m.id) ? 'Reset' : 'Delete'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
