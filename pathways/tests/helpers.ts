import type { Module, ModuleNode, Source } from '../src/engine/types';

export const goodSource: Source = { citation: 'Test source', reviewDate: '2026-01-01' };

export const mod = (nodes: ModuleNode[], over: Partial<Module> = {}): Module => ({
  schema: 1, id: 'm', title: 'Test', topic: 'T', audience: 'student', goal: 'G', provenance: 'P',
  status: 'draft', startId: nodes[0]?.id ?? '', nodes, updatedAt: '2026-01-01T00:00:00.000Z', ...over,
});

export const video = (id: string, next: string | null, over = {}): ModuleNode => ({
  id, type: 'video', title: id, script: 'Words', src: 'clip.mp4', captions: 'WEBVTT\n', next, ...over,
});
export const question = (id: string, options: [string, string | null, number, string[]?][], topic?: string): ModuleNode => ({
  id, type: 'question', title: id, prompt: '?', topic,
  options: options.map(([oid, next, score, tags = []]) => ({ id: oid, label: oid, next, score, tags })),
});
export const outcome = (id = 'end', sections: Record<string, { text: string; tag?: string }[]> = { review: [{ text: 'Read' }] }): ModuleNode => ({
  id, type: 'outcome', title: id, summary: '', sections,
});
