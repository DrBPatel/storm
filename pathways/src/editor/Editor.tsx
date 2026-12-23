import '@xyflow/react/dist/style.css';
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Connection, type Edge, type Node, type NodeProps,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AUDIENCES, AUDIENCE_IDS } from '../engine/audiences';
import { linksOf, withLink } from '../engine/engine';
import { exportModule } from '../engine/io';
import { markReviewed, publish, toDraft } from '../engine/lifecycle';
import type { AudienceId, Module, ModuleNode, NodeType } from '../engine/types';
import { blockersFor, validate, type Issue } from '../engine/validate';
import { editModule, getModule, putModule, useStore } from '../store';
import { fileName, saveFile } from '../host';
import { ImportButton } from '../ui/Create';
import { StatusChip } from '../ui/common';
import { Player } from '../ui/Player';
import { autoLayout, defaultUrgentCare, NODE_LABEL, NODE_TYPES, newLink, newNode } from './factory';
import { Check, Lines, Pick, Text } from './fields';
import { NodeForm } from './NodeForm';
import { linkTo } from '../App';
import { useTranslations } from '../translations';
import { Languages } from './Languages';

type FlowNode = Node<{ node: ModuleNode; isStart: boolean; issues: number }, 'step'>;

function StepNode({ data: { node, isStart, issues }, selected }: NodeProps<FlowNode>) {
  return (
    <div className={`step step-${node.type} ${selected ? 'is-selected' : ''}`}>
      <Handle type="target" position={Position.Top} />
      <p className="step-type">{isStart && 'Start: '}{NODE_LABEL[node.type]}{issues > 0 && <span className="step-issues">{issues} to fix</span>}</p>
      <p className="step-title">{node.title || 'Untitled'}</p>
      {(node.type === 'question' ? node.options : node.type === 'topic' ? node.links : []).map((o) => (
        <div className="step-answer" key={o.id}>
          {o.label || 'Untitled'}
          <Handle type="source" position={Position.Right} id={o.id} />
        </div>
      ))}
      {node.type !== 'question' && node.type !== 'outcome' && <Handle type="source" position={Position.Bottom} id="next" />}
    </div>
  );
}
const nodeTypes = { step: StepNode };

export function Editor({ moduleId }: { moduleId: string }) {
  useStore();
  const module = getModule(moduleId);
  return module ? <ReactFlowProvider><EditorView module={module} /></ReactFlowProvider> : null;
}

const TABS = { node: 'Node', module: 'Module', languages: 'Languages', checks: 'Checks' };
type Tab = keyof typeof TABS;

function EditorView({ module: raw }: { module: Module }) {
  // Modules written by hand have no positions. Lay them out for display without counting it as an edit.
  const m = useMemo(() => (raw.nodes.every((n) => n.position) ? raw : fillPositions(raw)), [raw]);
  const issues = useMemo(() => validate(m), [m]);
  const { synced } = useStore();
  const { all: translations } = useTranslations();
  const [selected, setSelected] = useState<string>(m.startId);
  const [tab, setTab] = useState<Tab>('node');
  const [past, setPast] = useState<Module[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const flow = useReactFlow();
  const lastEdit = useRef({ key: '', at: 0 });
  const node = m.nodes.find((n) => n.id === selected);

  /** `group` merges a burst of typing into one undo step. */
  const edit = (next: Module, group = '') => {
    const now = Date.now();
    const merge = group !== '' && lastEdit.current.key === group && now - lastEdit.current.at < 1500;
    lastEdit.current = { key: group, at: now };
    if (!merge) setPast((p) => [...p.slice(-49), m]);
    setMessage(editModule(next) ? 'You changed reviewed content, so this module is a draft again.' : null);
  };
  const undo = () => {
    const prev = past.at(-1);
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    lastEdit.current = { key: '', at: 0 };
    editModule(prev);
    if (!prev.nodes.some((n) => n.id === selected)) setSelected(prev.startId);
    setMessage('Undone.');
  };
  const setNode = (n: ModuleNode, group = `node ${n.id}`) =>
    edit({ ...m, nodes: m.nodes.map((x) => (x.id === n.id ? n : x)) }, group);
  const select = (id: string, reveal = false) => {
    setSelected(id);
    setTab('node');
    if (reveal) void flow.fitView({ nodes: [{ id }], maxZoom: 1, duration: 200 });
  };

  const add = (type: NodeType) => {
    const from = node?.position ?? { x: 0, y: 0 };
    const taken = new Set(m.nodes.map((n) => `${n.position?.x},${n.position?.y}`));
    let x = from.x;
    const y = from.y + 180 + 36 * (node?.type === 'question' ? node.options.length : node?.type === 'topic' ? node.links.length : 0);
    while (taken.has(`${x},${y}`)) x += 260;
    const created: ModuleNode = { ...newNode(type, m.audience), position: { x, y } };
    // Follow on from the selected node when it has a single free link.
    const chain = node && 'next' in node && node.next === null && node.type !== 'topic';
    // A page added under a topic becomes one of its links, and returns to it.
    if (node?.type === 'topic' && created.type === 'topic') created.next = node.id;
    edit({
      ...m,
      startId: m.nodes.length ? m.startId : created.id,
      nodes: [...m.nodes.map((n) => (n.id !== node?.id ? n : n.type === 'topic' ? { ...n, links: [...n.links, newLink(created.title, created.id)] } : chain ? withLink(n, 'next', created.id) : n)), created],
    });
    select(created.id);
    setTimeout(() => void flow.fitView({ nodes: [{ id: created.id }], maxZoom: 1, duration: 200 }), 50);
  };
  const remove = (id: string) => {
    const nodes = m.nodes
      .filter((n) => n.id !== id)
      .map((n) => linksOf(n).reduce((acc, l) => (l.target === id ? withLink(acc, l.handle, null) : acc), n));
    edit({ ...m, nodes, startId: m.startId === id ? '' : m.startId });
    setSelected('');
    setMessage('Node deleted. Undo brings it back.');
  };

  const built = useMemo<FlowNode[]>(
    () =>
      m.nodes.map((n) => ({
        id: n.id, type: 'step', position: n.position!, selected: n.id === selected,
        ariaLabel: `${NODE_LABEL[n.type]}: ${n.title}`,
        data: { node: n, isStart: n.id === m.startId, issues: issues.filter((i) => i.nodeId === n.id && i.blocks).length },
      })),
    [m, issues, selected],
  );
  const [flowNodes, setFlowNodes] = useState(built);
  // Keep React Flow's own measurements while taking everything else from the module.
  useEffect(() => setFlowNodes((old) => built.map((b) => ({ ...old.find((o) => o.id === b.id), ...b }))), [built]);

  const edges = useMemo<Edge[]>(
    () =>
      m.nodes.flatMap((n) =>
        linksOf(n).flatMap((l) =>
          l.target && m.nodes.some((x) => x.id === l.target)
            ? [{ id: `${n.id}:${l.handle}`, source: n.id, sourceHandle: l.handle, target: l.target, markerEnd: { type: MarkerType.ArrowClosed }, focusable: false,
                // The way back up is faint, so the way down stands out.
                ...(n.type === 'topic' && l.handle === 'next' ? { style: { strokeDasharray: '4 6', opacity: 0.45 } } : {}) }]
            : [],
        ),
      ),
    [m],
  );

  // Open on the first few nodes at a readable size. The fit button in the corner shows everything.
  const [opening] = useState(() => ({
    nodes: [...m.nodes].sort((a, b) => a.position!.y - b.position!.y).slice(0, 3).map((n) => ({ id: n.id })),
    maxZoom: 1,
  }));

  const connect = (c: Connection) => {
    const from = m.nodes.find((n) => n.id === c.source);
    if (from && c.sourceHandle && c.source !== c.target) setNode(withLink(from, c.sourceHandle, c.target), '');
  };

  const download = async () => setMessage(await saveFile(fileName(m.title, 'json'), exportModule(m, translations.filter((t) => t.moduleId === m.id)), 'application/json'));

  const mustFix = blockersFor(issues, 'published').length;
  return (
    <div className="editor">
      <header className="editor-bar">
        <a className="btn btn-quiet" href="#create">Back</a>
        <h1>{m.title || 'Untitled module'}</h1>
        <StatusChip status={m.status} />
        <div className="row">
          <button type="button" className="btn" disabled={!past.length} onClick={undo}>Undo</button>
          <button type="button" className="btn btn-primary" onClick={() => setPreview(m.startId)}>Preview</button>
          <a className="btn" href={linkTo('film', m.id)}>Filming list</a>
          <button type="button" className="btn" onClick={() => void download()}>Export JSON</button>
          <ImportButton onError={setMessage} />
        </div>
      </header>
      <p className="editor-message" role="status">{message ?? (synced ? 'Changes save as you go, with this page.' : 'Changes save as you go, in this browser.')}</p>

      <div className="editor-body">
        <section className="map" aria-label="Module map">
          <div className="palette" role="group" aria-label="Add a node">
            {NODE_TYPES.map((t) => <button type="button" key={t} className={`btn btn-small add-${t}`} onClick={() => add(t)}>+ {NODE_LABEL[t]}</button>)}
            <button type="button" className="btn btn-small" onClick={() => { edit(autoLayout(m)); setTimeout(() => void flow.fitView({ duration: 200 }), 50); }}>Tidy up</button>
          </div>
          <div className="canvas">
            <ReactFlow
              nodes={flowNodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={opening} minZoom={0.1} deleteKeyCode={null}
              onNodesChange={(c) => {
                setFlowNodes((old) => c.applyTo(old));
                const picked = c.getByType('select').find((x) => x.selected);
                if (picked && picked.id !== selected) select(picked.id);
              }}
              onNodeDragStop={(_, moved) => {
                const n = m.nodes.find((x) => x.id === moved.id);
                if (n && (n.position?.x !== moved.position.x || n.position?.y !== moved.position.y)) setNode({ ...n, position: moved.position }, '');
              }}
              onConnect={connect}
            >
              <Background />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <p className="hint map-hint">Drag from a dot to another node to link them, or choose the link in the form.</p>
        </section>

        <section className="inspector" aria-label="Details">
          <div className="tabs" role="tablist" aria-label="Details">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="panel" aria-selected={tab === t} onClick={() => setTab(t)}>
                {TABS[t]}{t === 'checks' && ` (${mustFix})`}
              </button>
            ))}
          </div>
          <div role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`} className="tabpanel">
            {tab === 'node' && (
              <>
                <Pick label="Editing" value={selected} onChange={(id) => id && select(id, true)}
                  options={m.nodes.map((n) => ({ value: n.id, label: `${n.title || 'Untitled'} (${NODE_LABEL[n.type]})` }))} />
                {node ? (
                  <div key={node.id}>
                    <IssueList issues={issues.filter((i) => i.nodeId === node.id)} />
                    <NodeForm module={m} node={node} onChange={setNode} />
                    <div className="row">
                      <button type="button" className="btn" onClick={() => setPreview(node.id)}>Preview from here</button>
                      {node.id !== m.startId && <button type="button" className="btn" onClick={() => edit({ ...m, startId: node.id })}>Make this the start</button>}
                      <button type="button" className="btn" onClick={() => remove(node.id)}>Delete node</button>
                    </div>
                  </div>
                ) : <p>Choose a node on the map, or add one.</p>}
              </>
            )}
            {tab === 'module' && <ModuleForm module={m} onChange={(x) => edit(x, 'module')} />}
            {tab === 'languages' && <Languages module={m} />}
            {tab === 'checks' && <Checks module={m} issues={issues} onSelect={(id) => select(id, true)} onMessage={setMessage} />}
          </div>
        </section>
      </div>

      {preview !== null && <Preview module={m} from={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function fillPositions(m: Module): Module {
  const laid = new Map(autoLayout(m).nodes.map((n) => [n.id, n.position]));
  return { ...m, nodes: m.nodes.map((n) => (n.position ? n : { ...n, position: laid.get(n.id) })) };
}

function Preview({ module, from, onClose }: { module: Module; from: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  // Close events from the nested emergency dialog bubble in React, so check the target.
  return (
    <dialog ref={ref} className="overlay" aria-label="Preview" onClose={(e) => e.target === ref.current && onClose()}>
      <Player module={module} previewFrom={from} onExit={() => ref.current?.close()} />
    </dialog>
  );
}

const IssueList = ({ issues }: { issues: Issue[] }) =>
  issues.length ? <ul className="issues">{issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul> : null;

function ModuleForm({ module: m, onChange }: { module: Module; onChange: (m: Module) => void }) {
  const config = AUDIENCES[m.audience];
  const u = m.urgentCare ?? { heading: '', intro: '', signs: [], action: '' };
  const setUrgent = (patch: Partial<typeof u>) => onChange({ ...m, urgentCare: { ...u, ...patch } });
  return (
    <>
      <Text label="Module title" value={m.title} onChange={(title) => onChange({ ...m, title })} />
      <Text label="Topic" value={m.topic} onChange={(topic) => onChange({ ...m, topic })} hint="Modules with the same topic are listed together." />
      <Pick label="Audience" value={m.audience} options={AUDIENCE_IDS.map((a) => ({ value: a, label: AUDIENCES[a].label }))}
        onChange={(v) => {
          const audience = v as AudienceId;
          const next = AUDIENCES[audience];
          onChange({
            ...m, audience,
            urgentCare: next.urgentCare ? m.urgentCare ?? defaultUrgentCare() : m.urgentCare,
            // Unscored audiences can't carry scores or tags; those fields would be hidden and stuck.
            nodes: next.scored ? m.nodes : m.nodes.map((n) => (n.type === 'question' ? { ...n, options: n.options.map((o) => ({ ...o, score: 0, tags: [] })) } : n)),
          });
        }} />
      <p className="hint">Ends with: {config.goalLabel.toLowerCase()}.</p>
      <Text label="Goal" rows={2} value={m.goal} onChange={(goal) => onChange({ ...m, goal })} />
      <Text label="Where the content came from" rows={2} value={m.provenance} onChange={(provenance) => onChange({ ...m, provenance })} />
      {config.urgentCare && (
        <fieldset className="group">
          <legend>Emergency advice</legend>
          <p className="hint">One tap away on every screen of this module.</p>
          <Text label="Heading" value={u.heading} onChange={(heading) => setUrgent({ heading })} />
          <Text label="Introduction" value={u.intro} onChange={(intro) => setUrgent({ intro })} />
          <Lines label="Signs" value={u.signs} onChange={(signs) => setUrgent({ signs })} />
          <Text label="What to do" rows={2} value={u.action} onChange={(action) => setUrgent({ action })} />
        </fieldset>
      )}
    </>
  );
}

function Checks({ module: m, issues, onSelect, onMessage }: { module: Module; issues: Issue[]; onSelect: (id: string) => void; onMessage: (s: string) => void }) {
  const [reviewer, setReviewer] = useState('');
  const [role, setRole] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const groups: [string, Issue[]][] = [
    ['Fix before review', issues.filter((i) => i.blocks === 'reviewed')],
    ['Fix before publishing', issues.filter((i) => i.blocks === 'published')],
    ['Worth checking', issues.filter((i) => !i.blocks)],
  ];
  const run = (r: ReturnType<typeof publish>, success: string) => {
    if (r.ok) putModule(r.module);
    onMessage(r.ok ? success : r.reason);
  };
  const title = (id: string) => m.nodes.find((n) => n.id === id)?.title || 'Untitled';
  return (
    <>
      <ol className="stages">
        {(['draft', 'reviewed', 'published'] as const).map((s) => <li key={s} aria-current={m.status === s ? 'step' : undefined}><StatusChip status={s} /></li>)}
      </ol>
      {m.status === 'draft' && (
        <fieldset className="group">
          <legend>Clinician review</legend>
          <Text label="Reviewer name" value={reviewer} onChange={setReviewer} />
          <Text label="Role" value={role} onChange={setRole} />
          <Check label="I am a clinician and I have read all of this module" checked={confirmed} onChange={setConfirmed} />
          <button type="button" className="btn btn-primary" disabled={!confirmed}
            onClick={() => run(markReviewed(m, { reviewer: reviewer.trim(), role: role.trim(), date: new Date().toISOString().slice(0, 10) }), 'Marked as clinician reviewed.')}>
            Mark as reviewed
          </button>
        </fieldset>
      )}
      {m.status !== 'draft' && m.review && (
        <>
          <p>Reviewed by {m.review.reviewer}, {m.review.role}, on {m.review.date}.</p>
          <div className="row">
            {m.status === 'reviewed' && <button type="button" className="btn btn-primary" onClick={() => run(publish(m), 'Published.')}>Publish</button>}
            <button type="button" className="btn" onClick={() => { putModule(toDraft(m)); onMessage('Returned to draft.'); }}>Return to draft</button>
          </div>
        </>
      )}
      {!issues.length && <p>No problems found.</p>}
      {groups.map(([name, list]) => list.length > 0 && (
        <section key={name}>
          <h2>{name} ({list.length})</h2>
          <ul className="check-list">
            {list.map((i, k) => (
              <li key={k}>
                {i.nodeId && <button type="button" className="link" onClick={() => onSelect(i.nodeId!)}>{title(i.nodeId)}</button>} {i.message}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
