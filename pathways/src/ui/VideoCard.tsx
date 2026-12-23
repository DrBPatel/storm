import { useEffect, useState, type ReactNode } from 'react';
import type { Module, TopicNode, VideoNode } from '../engine/types';
import { RichText } from './common';
import { useLanguage } from './language';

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

/** The player, or `children` when there is no video or it won't load. */
function Video({ node, children }: { node: VideoNode | TopicNode; children: (failed: boolean) => ReactNode }) {
  const { lang, source } = useLanguage();
  const captions = useCaptionUrl(node.captions);
  const [failed, setFailed] = useState(false);
  if (!node.src || failed) return children(failed);
  // Captions fall back to English when they aren't translated, so label them as what they are.
  const original = source?.nodes.find((n) => n.id === node.id) as VideoNode | TopicNode | undefined;
  const captionLang = original && original.captions !== node.captions ? lang : 'en';
  return (
    <video className="video" controls playsInline preload="metadata" src={node.src} onError={() => setFailed(true)} aria-label={node.title}>
      {captions && <track key={captions} kind="captions" src={captions} srcLang={captionLang} label={captionLang} default />}
    </video>
  );
}

const Play = () => <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>;

export function VideoCard({ node }: { node: VideoNode }) {
  const { t } = useLanguage();
  return (
    <>
      <Video node={node}>
        {(failed) => (
          <figure className="script-card">
            <figcaption><Play /><span>{t(failed ? 'videoFailed' : 'videoToCome')} {t('scriptHere')}</span></figcaption>
            <div className="script"><RichText text={node.script || '[CLINICIAN TO COMPLETE: script]'} /></div>
          </figure>
        )}
      </Video>
      {node.src && <details className="transcript"><summary>{t('transcript')}</summary><RichText text={node.script} /></details>}
    </>
  );
}

/** A topic's video and picture. Until they exist, a draft shows what will go there. */
export function TopicMedia({ node, module: m }: { node: TopicNode; module: Module }) {
  const { t } = useLanguage();
  const [broken, setBroken] = useState(false);
  const planning = m.status !== 'published';
  return (
    <>
      <Video node={node}>
        {(failed) => (failed || (planning && node.question)) && (
          <figure className="to-come">
            <Play />
            <figcaption><strong>{t(failed ? 'videoFailed' : 'videoToCome')}</strong>{!failed && <span lang="en">{node.question}</span>}</figcaption>
          </figure>
        )}
      </Video>
      {node.image && !broken ? (
        <figure className="picture">
          <img src={node.image.src} alt={node.image.alt} onError={() => setBroken(true)} />
          {node.image.caption && <figcaption>{node.image.caption}</figcaption>}
        </figure>
      ) : planning && node.imageIdea && (
        <figure className="to-come to-come-picture">
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6" /><circle cx="16" cy="9" r="1.5" /></svg>
          <figcaption><strong>{t('pictureToCome')}</strong><span lang="en">{node.imageIdea}</span></figcaption>
        </figure>
      )}
    </>
  );
}
