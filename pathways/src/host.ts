/**
 * The app also runs as a private Claude artifact. That frame blocks printing, downloads and
 * browser dialogs, but offers saved data and file saving in their place. Anywhere else, `isHosted` is false.
 */
export interface Snapshot { docs: { id: string; data(): Record<string, unknown> | undefined }[]; metadata: { fromCache: boolean } }
export interface Db {
  collection(path: string): {
    onSnapshot(next: (s: Snapshot) => void, error?: (e: { code: string }) => void): () => void;
    doc(id: string): { set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
  };
}
interface Downloads { save(r: { filename: string; data: string }): Promise<unknown> }
declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

export const isHosted = typeof window !== 'undefined' && typeof window.claude?.use === 'function';
export const useDb = async () => (isHosted ? ((await window.claude!.use('db')) as Db | null) : null);

/** Returns a message to show if the file could not be saved. */
export async function saveFile(filename: string, data: string, type: string): Promise<string | null> {
  if (isHosted) {
    try {
      const downloads = (await window.claude!.use('downloads')) as Downloads | null;
      if (!downloads) return 'Files can’t be saved from this view. Open the page in a browser and try again.';
      await downloads.save({ filename, data });
      return null;
    } catch (e) {
      return (e as { code?: string }).code === 'declined' ? null : 'The file couldn’t be saved. Open the page in a browser and try again.';
    }
  }
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return null;
}

export const fileName = (title: string, ext: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'module'}.${ext}`;

/** The current page as one printable file, with everything that would appear on paper. */
export function printableHtml(title: string): string {
  const css = [...document.styleSheets].flatMap((s) => {
    try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; }
  }).filter((r) => !r.startsWith('@font-face')).join('\n');
  const body = [...document.querySelectorAll('.draft-banner, .stage')].map((e) => {
    const copy = e.cloneNode(true) as HTMLElement;
    const live = e.querySelectorAll('input');
    copy.querySelectorAll('input').forEach((i, k) => i.toggleAttribute('checked', live[k].checked));
    copy.querySelectorAll('.no-print, script').forEach((x) => x.remove());
    return copy.outerHTML;
  }).join('\n');
  const safe = title.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title><style>${css}\n.print-only{display:block}</style></head><body>${body}</body></html>`;
}
