import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { getModule, useStore } from './store';
import { Library } from './ui/Library';
import { Player } from './ui/Player';
import { Create } from './ui/Create';

// Authoring is a separate download, so a parent on a phone never fetches it.
const Editor = lazy(() => import('./editor/Editor').then((m) => ({ default: m.Editor })));
const Filming = lazy(() => import('./editor/Filming').then((m) => ({ default: m.Filming })));
const Wizard = lazy(() => import('./editor/Wizard').then((m) => ({ default: m.Wizard })));

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l);
  return () => window.removeEventListener('hashchange', l);
};

export function go(path: string) {
  window.location.hash = path;
}

/** Plain #name links, because a hosted page only passes those through. */
export const linkTo = (page: 'play' | 'edit' | 'film', id: string) => `#${page}-${encodeURIComponent(id)}`;

export function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const { problem } = useStore();
  const [, page = hash.slice(1), rawId = ''] = /^#(play|edit|film)-(.+)$/.exec(hash) ?? [];
  let id = rawId;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    /* leave a malformed id as it is: it simply won't be found */
  }

  useEffect(() => {
    window.scrollTo(0, 0);
    if (page !== 'play') document.title = 'Pathways';
  }, [page, id]);

  const module = getModule(id);
  let view;
  if (page === 'play' && module)
    view = <Player key={module.id} module={module} onExit={() => go('modules')} />;
  else if (page === 'edit' && module) view = <Editor key={module.id} moduleId={module.id} />;
  else if (page === 'film' && module) view = <Filming key={module.id} moduleId={module.id} />;
  else if (page === 'wizard') view = <Wizard />;
  else if (page === 'create') view = <Create />;
  else if (page === 'play' || page === 'edit' || page === 'film')
    view = (
      <main className="page">
        <h1>Module not found</h1>
        <p>It may have been made on another device. Modules are saved in this browser only.</p>
        <a className="btn" href="#modules">Back to modules</a>
      </main>
    );
  else view = <Library />;

  return (
    <>
      {problem && <p className="notice notice-bad" role="alert">{problem}</p>}
      <Suspense fallback={<p className="page" role="status">Loading…</p>}>{view}</Suspense>
    </>
  );
}
