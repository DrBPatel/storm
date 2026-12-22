import { useEffect, useState } from 'react';
import type { VideoNode } from '../engine/types';
import { RichText } from './common';

function useCaptionUrl(vtt: string | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!vtt) return setUrl(undefined);
    const u = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [vtt]);
  return url;
}

export function VideoCard({ node }: { node: VideoNode }) {
  const captions = useCaptionUrl(node.captions);
  const [failed, setFailed] = useState(false);
  if (!node.src || failed)
    return (
      <figure className="script-card">
        <figcaption>
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>
          <span>{failed ? 'This video couldn’t load. Here is the script.' : 'Video to come. Here is the script.'}</span>
        </figcaption>
        <div className="script"><RichText text={node.script || '[CLINICIAN TO COMPLETE: script]'} /></div>
      </figure>
    );
  return (
    <>
      <video className="video" controls playsInline preload="metadata" src={node.src} onError={() => setFailed(true)} aria-label={node.title}>
        {captions && <track key={captions} kind="captions" src={captions} srcLang="en" label="English" default />}
      </video>
      <details className="transcript"><summary>Read the transcript</summary><RichText text={node.script} /></details>
    </>
  );
}
