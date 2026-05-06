import { useEffect, useRef } from "react";
import Hls from "hls.js";

/**
 * HLS preview player — plays the local encoded output of a channel.
 * Falls back to native HLS on Safari.
 */
export default function HlsPlayer({ src, muted = true, poster }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    if (Hls.isSupported()) {
      const hls = new Hls({ liveDurationInfinity: true, lowLatencyMode: true });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          // likely 404 during engine startup — retry after a beat
          setTimeout(() => { try { hls.loadSource(src); } catch {} }, 1500);
        }
      });
      return () => { try { hls.destroy(); } catch {} };
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    }
  }, [src]);

  return (
    <video
      ref={videoRef}
      data-testid="hls-player"
      muted={muted}
      autoPlay
      playsInline
      controls
      poster={poster}
      className="w-full h-full object-cover bg-black"
    />
  );
}
