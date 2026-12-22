export function TopBar({ current }: { current?: 'modules' | 'create' }) {
  return (
    <header className="topbar">
      <a className="brand" href="#modules">Pathways</a>
      <nav aria-label="Main">
        <a href="#modules" aria-current={current === 'modules' ? 'page' : undefined}>Modules</a>
        <a href="#create" aria-current={current === 'create' ? 'page' : undefined}>Create</a>
      </nav>
    </header>
  );
}
