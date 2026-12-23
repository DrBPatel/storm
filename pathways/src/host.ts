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
interface Assets { upload(b: Blob): Promise<{ url: string }> }
type Sample = { json(prompt: string, options: { signal?: AbortSignal; cache?: boolean }): Promise<unknown> };
interface Downloads { save(r: { filename: string; data: string }): Promise<unknown> }
declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

export const isHosted = typeof window !== 'undefined' && typeof window.claude?.use === 'function';
export const useDb = async () => (isHosted ? ((await window.claude!.use('db')) as Db | null) : null);

const useCapability = async <T,>(name: string) => (isHosted ? ((await window.claude!.use(name)) as T | null) : null);
/** Null where files can't be stored, or the person can't edit this page. */
export const useAssets = () => useCapability<Assets>('assets');
/** Asks Claude on the viewer's own account, and only after they agree. */
export const useSample = () => useCapability<Sample>('sample');

const MAX_UPLOAD = 32 * 1024 * 1024;
const UPLOADABLE = { video: ['video/mp4', 'video/webm'], image: ['image/jpeg', 'image/png', 'image/webp'] };
export type MediaKind = keyof typeof UPLOADABLE;
export const acceptFor = (kind: MediaKind) => (kind === 'video' ? 'video/*' : UPLOADABLE.image.join(','));

export async function uploadMedia(assets: Assets, kind: MediaKind, file: File): Promise<{ url: string } | { problem: string }> {
  if (!UPLOADABLE[kind].includes(file.type))
    return { problem: kind === 'video' ? 'This needs to be an MP4 file. iPhones record MOV files, so export the clip as MP4 first.' : 'Use a JPEG, PNG or WebP picture.' };
  if (file.size > MAX_UPLOAD)
    return { problem: `This file is ${Math.ceil(file.size / 1048576)} MB and the limit is 32 MB. Export the clip at 720p, or make it shorter.` };
  try {
    return { url: (await assets.upload(file)).url };
  } catch (e) {
    const { code, message } = e as { code?: string; message?: string };
    return { problem: code === 'unsupported_type' && message ? message : 'The file couldn’t be uploaded. Check your connection and try again.' };
  }
}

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
export function printableHtml(title: string, lang = 'en', dir = 'ltr'): string {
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
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title><style>${css}\n.print-only{display:block}</style></head><body>${body}</body></html>`;
}
