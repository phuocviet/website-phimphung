import { useEffect } from 'react';
import type { RefObject } from 'react';
import type HlsType from 'hls.js';

interface HlsPlayerProps {
  src: string;
  title: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  onPlay?: () => void;
  onPause?: () => void;
  onSeeked?: () => void;
  onLoadedMetadata?: () => void;
  onFatalError?: () => void;
}

export function HlsPlayer({
  src,
  title,
  videoRef,
  onPlay,
  onPause,
  onSeeked,
  onLoadedMetadata,
  onFatalError,
}: HlsPlayerProps) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls: HlsType | null = null;
    let cancelled = false;
    let networkRetries = 0;

    if (video.canPlayType('application/vnd.apple.mpegurl') && !window.MediaSource) {
      // Safari / iOS native HLS (no MSE) -> no need to load hls.js
      video.src = src;
    } else {
      // Lazy-load hls.js so it stays out of the main bundle
      import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          if (video.canPlayType('application/vnd.apple.mpegurl')) video.src = src;
          else onFatalError?.();
          return;
        }
        const instance = new Hls({ enableWorker: true, backBufferLength: 60 });
        hls = instance;
        instance.loadSource(src);
        instance.attachMedia(video);
        instance.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 3) {
            networkRetries += 1;
            instance.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            instance.recoverMediaError();
          } else {
            instance.destroy();
            hls = null;
            onFatalError?.();
          }
        });
      }, () => onFatalError?.());
    }

    return () => {
      cancelled = true;
      hls?.destroy();
      video.removeAttribute('src');
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  return (
    <video
      ref={videoRef}
      title={title}
      controls
      playsInline
      preload="auto"
      onPlay={onPlay}
      onPause={onPause}
      onSeeked={onSeeked}
      onLoadedMetadata={onLoadedMetadata}
      className="absolute inset-0 w-full h-full bg-black"
    />
  );
}
