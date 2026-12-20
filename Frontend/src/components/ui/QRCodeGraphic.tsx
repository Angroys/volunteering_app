import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import { tr } from '../../i18n/tr';

interface QRCodeGraphicProps {
  /** null while the pass is loading */
  value: string | null;
  size?: number;
}

export const QRCodeGraphic: React.FC<QRCodeGraphicProps> = ({ value, size = 240 }) => {
  const qr = useMemo(() => {
    if (!value) return null;
    const { size: n, data } = QRCode.create(value, { errorCorrectionLevel: 'L' }).modules;
    let path = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (data[r * n + c]) path += `M${c} ${r}h1v1h-1z`;
    }
    return { n, path };
  }, [value]);

  return (
    <div className="flex h-[288px] w-[288px] items-center justify-center rounded-[32px] border border-[#DDE8DF] bg-[#F3F8F0]">
      <div className="rounded-[20px] bg-white p-4 shadow-[0_8px_24px_rgba(16,45,36,0.06)]">
        {qr ? (
          <svg width={size} height={size} viewBox={`0 0 ${qr.n} ${qr.n}`} shapeRendering="crispEdges" role="img" aria-label={tr('Shift QR Pass')}>
            <path d={qr.path} fill="#102D24" />
          </svg>
        ) : (
          <div style={{ width: size, height: size }} className="animate-pulse rounded-[12px] bg-[#F3F8F0]" />
        )}
      </div>
    </div>
  );
};
