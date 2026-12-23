import { useEffect, useState } from 'react';
import { isSafeUrl } from '../engine/io';
import { acceptFor, uploadMedia, useAssets, type MediaKind } from '../host';
import { Text } from './fields';

/** Upload from this device where the page allows it. Everywhere else, only the link box shows. */
export function MediaField({ kind, label, value, onChange }: { kind: MediaKind; label: string; value: string | undefined; onChange: (src: string | undefined) => void }) {
  const [assets, setAssets] = useState<Awaited<ReturnType<typeof useAssets>>>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void useAssets().then((a) => setAssets(() => a), () => {}); }, []);
  const uploaded = value?.startsWith('/_blob/');
  return (
    <>
      {assets && (
        <label className="btn file-btn">
          {busy ? 'Uploading…' : `${value ? 'Replace' : 'Add'} ${kind === 'video' ? 'video' : 'picture'}`}
          <input type="file" className="sr-only" accept={acceptFor(kind)} disabled={busy} aria-label={`${value ? 'Replace' : 'Add'} ${label}`}
            onChange={async (e) => {
              const input = e.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              setBusy(true);
              setMessage(null);
              const r = await uploadMedia(assets, kind, file);
              input.value = '';
              setBusy(false);
              if ('problem' in r) return setMessage(r.problem);
              onChange(r.url);
              setMessage('Added.');
            }} />
        </label>
      )}
      <p role="status">{message}</p>
      {uploaded ? (
        <p>Uploaded. <button type="button" className="link" onClick={() => { onChange(undefined); setMessage(null); }}>Remove from this page</button></p>
      ) : (
        <Text label={`${label} link`} value={value} onChange={(src) => onChange(src || undefined)}
          hint={value && !isSafeUrl(value) ? 'Use a web address starting with https://, or a file name.' : `A direct link to ${kind === 'video' ? 'an MP4 or WebM' : 'a picture'} file${assets ? ', if it isn’t on this device' : ''}`} />
      )}
    </>
  );
}

export function CaptionsField({ value, onChange }: { value: string | undefined; onChange: (v: string | undefined) => void }) {
  return (
    <>
      <Text label="Captions" rows={4} value={value} onChange={(v) => onChange(v || undefined)} hint="Paste WebVTT text, or choose a .vtt file. It starts with WEBVTT." />
      <label className="btn btn-small file-btn">
        Choose captions file
        <input type="file" className="sr-only" accept=".vtt,text/vtt" onChange={async (e) => {
          const input = e.currentTarget;
          const text = await input.files?.[0]?.text();
          input.value = '';
          if (text) onChange(text.replace(/^\uFEFF/, ''));
        }} />
      </label>
    </>
  );
}
