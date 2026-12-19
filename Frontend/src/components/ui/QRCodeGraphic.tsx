import React, { useMemo } from 'react';
import { motion } from 'framer-motion';

interface QRCodeGraphicProps {
  value?: string;
  size?: number;
}

export const QRCodeGraphic: React.FC<QRCodeGraphicProps> = ({
  value = 'RELAY-VM-2026-ARTIOM',
  size = 180,
}) => {
  // Deterministic crisp 21x21 QR-like matrix with real finder patterns
  const cells = useMemo(() => {
    const N = 21;
    const grid: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
          const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = isOuter || isInner;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);

    // Timing patterns
    for (let i = 8; i < N - 8; i++) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    // Seed hash from value
    let seed = 0;
    for (let i = 0; i < value.length; i++) {
      seed = (seed * 31 + value.charCodeAt(i)) >>> 0;
    }
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= N - 8;
        const inBottomLeft = r >= N - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft || r === 6 || c === 6) continue;
        grid[r][c] = nextRand() > 0.48;
      }
    }
    return grid;
  }, [value]);

  const N = cells.length;
  const cell = size / N;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="relative flex h-[288px] w-[288px] items-center justify-center overflow-hidden rounded-[32px] border border-[#DDE8DF] bg-[#F3F8F0] p-6"
    >
      {/* Subtle animated scan beam across QR card */}
      <motion.div
        animate={{ y: [-140, 140, -140] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-x-0 h-[36px] bg-gradient-to-b from-transparent via-[#E3F5CE]/65 to-transparent"
      />
      <div className="relative rounded-[20px] bg-white p-4 shadow-[0_8px_24px_rgba(16,45,36,0.06)]">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="Shift QR Pass"
        >
          {cells.map((row, r) =>
            row.map((on, c) =>
              on ? (
                <rect
                  key={`${r}-${c}`}
                  x={c * cell}
                  y={r * cell}
                  width={cell - 0.35}
                  height={cell - 0.35}
                  rx={1.8}
                  fill="#102D24"
                />
              ) : null
            )
          )}
        </svg>
      </div>
    </motion.div>
  );
};
