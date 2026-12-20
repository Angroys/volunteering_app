import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import jsQR from 'jsqr';
import { Icon } from './Icon';
import { tr } from '../../i18n/tr';

interface QRScannerViewProps {
  /** Called once per pass. Scanning pauses until it settles. */
  onScan: (text: string) => Promise<void>;
  label: string;
}

export const QRScannerView: React.FC<QRScannerViewProps> = ({ onScan, label }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const [torch, setTorch] = useState(false);
  const [locking, setLocking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let busy = false;
    let stream: MediaStream | null = null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

    const read = async () => {
      const video = videoRef.current;
      if (busy || !video || video.readyState < 2) return;
      const scale = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = video.videoWidth * scale;
      canvas.height = video.videoHeight * scale;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (!code?.data) return;
      busy = true;
      setLocking(true);
      await onScanRef.current(code.data);
      // After a rejected pass, give the person time to move it away.
      setTimeout(() => {
        busy = false;
        if (!stopped) setLocking(false);
      }, 2000);
    };

    (async () => {
      if (!navigator.mediaDevices) {
        setProblem(tr('The camera needs HTTPS. Open the app over a secure link.'));
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 } },
        });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        trackRef.current = stream.getVideoTracks()[0];
        videoRef.current!.srcObject = stream;
        await videoRef.current!.play();
      } catch {
        if (!stopped) setProblem(tr('Allow camera access, then try again.'));
      }
    })();

    const timer = setInterval(read, 150);
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleTorch = async () => {
    try {
      await trackRef.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      // this camera has no light
    }
  };

  return (
    <div className="relative h-[340px] w-full overflow-hidden rounded-[26px] bg-[#102D24] select-none">
      <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />
      {problem && (
        <p className="absolute inset-x-8 top-1/2 z-10 -translate-y-1/2 rounded-[16px] bg-white p-4 text-center text-[14px] font-bold text-[#B91C1C]">
          {problem}
        </p>
      )}

      {/* Center Reticle */}
      <motion.div
        animate={{ scale: locking ? 0.9 : 1 }}
        transition={{ type: 'spring', stiffness: 450, damping: 26 }}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2"
      >
        {/* 4 Corners */}
        <span
          className={`absolute left-0 top-0 h-[34px] w-[34px] rounded-tl-[10px] border-l-[4px] border-t-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />
        <span
          className={`absolute right-0 top-0 h-[34px] w-[34px] rounded-tr-[10px] border-r-[4px] border-t-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />
        <span
          className={`absolute bottom-0 left-0 h-[34px] w-[34px] rounded-bl-[10px] border-b-[4px] border-l-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />
        <span
          className={`absolute bottom-0 right-0 h-[34px] w-[34px] rounded-br-[10px] border-b-[4px] border-r-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />

        {/* Animated Scan Laser Line */}
        <motion.div
          animate={{ y: [12, 204, 12] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-x-3 h-[3px] rounded-full bg-[#E3F5CE] shadow-[0_0_16px_4px_rgba(227,245,206,0.75)]"
        />
      </motion.div>

      {/* Hint badge */}
      <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
        <span className="rounded-full bg-[#102D24]/70 px-3.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm">
          {locking ? tr('Reading QR pass…') : label}
        </span>
      </div>

      {/* Flashlight toggle button */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={toggleTorch}
        aria-label={tr('Toggle flashlight')}
        className={`absolute bottom-4 left-1/2 flex h-[48px] w-[48px] -translate-x-1/2 items-center justify-center rounded-full backdrop-blur-md transition-colors cursor-pointer ${
          torch
            ? 'bg-[#E3F5CE] text-[#00543B] shadow-[0_0_20px_rgba(227,245,206,0.7)]'
            : 'bg-white/20 text-white border border-white/40'
        }`}
      >
        <Icon name={torch ? 'flashlight_on' : 'flashlight_off'} size={22} />
      </motion.button>
    </div>
  );
};
