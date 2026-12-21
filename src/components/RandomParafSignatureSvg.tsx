import React, { useMemo } from 'react';
import { computeParafSeed } from '../utils/programKerjaTuPresets';

interface RandomParafSignatureSvgProps {
  seedKey: string;
  seedNumber?: number;
  rowIndex?: number;
  className?: string;
  compact?: boolean;
}

const createMulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const INK_PALETTE = ['#0f172a', '#1e3a8a', '#172554', '#1e293b', '#1d4ed8'];

export const RandomParafSignatureSvg: React.FC<RandomParafSignatureSvgProps> = ({
  seedKey,
  seedNumber,
  rowIndex = 0,
  className,
  compact = false
}) => {
  const art = useMemo(() => {
    const baseSeed = seedNumber ?? computeParafSeed(seedKey, rowIndex);
    const rnd = createMulberry32(baseSeed ^ ((rowIndex + 1) * 2654435761));
    const variant = Math.floor(rnd() * 8);
    const ink = INK_PALETTE[Math.floor(rnd() * INK_PALETTE.length)];
    const slantDeg = (rnd() * 16 - 8).toFixed(1);
    const strokeW = (1.35 + rnd() * 0.45).toFixed(2);
    const sx = (0.86 + rnd() * 0.24).toFixed(2);
    const sy = (0.86 + rnd() * 0.24).toFixed(2);

    const r = (min: number, max: number) => (min + rnd() * (max - min)).toFixed(1);

    let paths: string[] = [];
    let dot: { cx: string; cy: string } | null = null;

    switch (variant) {
      case 0: {
        // Cursive capital loop + rolling scribble + long tail
        paths = [
          `M ${r(6, 12)} ${r(28, 34)} C ${r(8, 16)} ${r(6, 12)}, ${r(26, 34)} ${r(4, 10)}, ${r(20, 26)} ${r(24, 30)} C ${r(15, 22)} ${r(34, 38)}, ${r(28, 35)} ${r(16, 22)}, ${r(36, 44)} ${r(22, 28)} Q ${r(46, 54)} ${r(14, 20)} ${r(54, 62)} ${r(25, 30)} Q ${r(66, 74)} ${r(16, 22)} ${r(84, 94)} ${r(20, 27)}`,
          `M ${r(18, 28)} ${r(33, 37)} Q ${r(48, 56)} ${r(31, 35)} ${r(76, 88)} ${r(31, 36)}`
        ];
        break;
      }
      case 1: {
        // Sharp initial peak + oval loop + fast underline flourish
        paths = [
          `M ${r(8, 14)} ${r(32, 36)} L ${r(18, 24)} ${r(7, 13)} L ${r(25, 31)} ${r(28, 34)} C ${r(30, 38)} ${r(10, 16)}, ${r(46, 54)} ${r(12, 18)}, ${r(42, 48)} ${r(26, 32)} C ${r(38, 44)} ${r(34, 37)}, ${r(54, 62)} ${r(18, 23)}, ${r(66, 74)} ${r(23, 28)} L ${r(86, 95)} ${r(21, 26)}`,
          `M ${r(32, 40)} ${r(35, 38)} C ${r(48, 56)} ${r(33, 36)}, ${r(68, 76)} ${r(32, 36)}, ${r(82, 92)} ${r(34, 37)}`
        ];
        if (rnd() > 0.4) dot = { cx: r(56, 64), cy: r(11, 16) };
        break;
      }
      case 2: {
        // Tall ascender + figure-eight swirl + trailing wave
        paths = [
          `M ${r(14, 22)} ${r(14, 20)} C ${r(30, 38)} ${r(2, 8)}, ${r(28, 36)} ${r(34, 38)}, ${r(16, 24)} ${r(30, 35)} C ${r(8, 14)} ${r(24, 29)}, ${r(34, 42)} ${r(12, 18)}, ${r(46, 54)} ${r(22, 28)} Q ${r(56, 62)} ${r(30, 35)} ${r(64, 72)} ${r(18, 24)} T ${r(86, 95)} ${r(24, 29)}`
        ];
        dot = { cx: r(70, 78), cy: r(12, 16) };
        break;
      }
      case 3: {
        // Diagonal italic monogram + double zig-zag tail
        paths = [
          `M ${r(10, 16)} ${r(12, 18)} Q ${r(24, 32)} ${r(6, 12)} ${r(22, 28)} ${r(26, 32)} L ${r(34, 42)} ${r(10, 16)} L ${r(38, 46)} ${r(30, 34)} Q ${r(50, 58)} ${r(18, 24)} ${r(60, 68)} ${r(28, 32)} L ${r(72, 78)} ${r(19, 25)} L ${r(84, 94)} ${r(26, 31)}`,
          `M ${r(12, 20)} ${r(35, 38)} Q ${r(46, 54)} ${r(30, 34)} ${r(84, 92)} ${r(33, 37)}`
        ];
        break;
      }
      case 4: {
        // Compact spiral paraf with sweeping arc over top
        paths = [
          `M ${r(26, 34)} ${r(26, 32)} C ${r(14, 22)} ${r(32, 37)}, ${r(16, 24)} ${r(10, 16)}, ${r(32, 40)} ${r(14, 20)} C ${r(44, 52)} ${r(18, 25)}, ${r(36, 44)} ${r(34, 38)}, ${r(28, 36)} ${r(28, 33)} Q ${r(52, 60)} ${r(20, 26)} ${r(64, 72)} ${r(25, 30)} Q ${r(76, 84)} ${r(16, 22)} ${r(90, 96)} ${r(22, 27)}`,
          `M ${r(8, 14)} ${r(20, 26)} Q ${r(40, 52)} ${r(4, 10)} ${r(78, 88)} ${r(14, 20)}`
        ];
        break;
      }
      case 5: {
        // Fast M-wave strokes + downward hook
        paths = [
          `M ${r(8, 14)} ${r(30, 35)} Q ${r(16, 22)} ${r(8, 14)} ${r(24, 30)} ${r(26, 31)} Q ${r(32, 38)} ${r(10, 16)} ${r(40, 46)} ${r(27, 32)} Q ${r(50, 56)} ${r(14, 20)} ${r(60, 68)} ${r(25, 30)} C ${r(74, 82)} ${r(20, 25)}, ${r(76, 84)} ${r(36, 39)}, ${r(86, 94)} ${r(28, 33)}`
        ];
        dot = { cx: r(44, 52), cy: r(9, 13) };
        break;
      }
      case 6: {
        // Bold left vertical stroke + circular loop + crossing flourish
        paths = [
          `M ${r(16, 22)} ${r(6, 11)} L ${r(12, 18)} ${r(34, 38)}`,
          `M ${r(14, 20)} ${r(20, 25)} C ${r(28, 36)} ${r(8, 14)}, ${r(48, 56)} ${r(12, 18)}, ${r(42, 48)} ${r(27, 32)} C ${r(36, 42)} ${r(34, 38)}, ${r(54, 62)} ${r(22, 27)}, ${r(68, 76)} ${r(22, 27)} L ${r(88, 95)} ${r(18, 24)}`,
          `M ${r(22, 30)} ${r(32, 36)} L ${r(74, 84)} ${r(34, 37)}`
        ];
        break;
      }
      default: {
        // Double overlapping loops + neat dotted end
        paths = [
          `M ${r(10, 16)} ${r(24, 30)} C ${r(20, 28)} ${r(6, 12)}, ${r(36, 44)} ${r(8, 14)}, ${r(30, 36)} ${r(26, 32)} C ${r(25, 31)} ${r(35, 38)}, ${r(44, 52)} ${r(12, 18)}, ${r(56, 64)} ${r(22, 28)} C ${r(64, 70)} ${r(28, 34)}, ${r(72, 80)} ${r(16, 22)}, ${r(84, 92)} ${r(24, 29)}`
        ];
        dot = { cx: r(91, 96), cy: r(29, 34) };
        break;
      }
    }

    return { paths, dot, ink, slantDeg, strokeW, sx, sy };
  }, [seedKey, seedNumber, rowIndex]);

  return (
    <svg
      viewBox="0 0 100 42"
      className={
        className || (compact ? 'w-[76px] h-[28px] inline-block' : 'w-[96px] h-[34px] inline-block')
      }
      aria-label="Paraf / Tanda Tangan"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g
        transform={`translate(50, 21) skewX(${art.slantDeg}) scale(${art.sx}, ${art.sy}) translate(-50, -21)`}
        fill="none"
        stroke={art.ink}
        strokeWidth={art.strokeW}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {art.paths.map((d, idx) => (
          <path key={`p-${idx}`} d={d} />
        ))}
        {art.dot && <circle cx={art.dot.cx} cy={art.dot.cy} r="1.4" fill={art.ink} stroke="none" />}
      </g>
    </svg>
  );
};
