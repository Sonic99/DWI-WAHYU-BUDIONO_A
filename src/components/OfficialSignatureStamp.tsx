import React from 'react';
import { SchoolProfile, TtdStampAlignmentConfig } from '../types';
import { KepalaSekolahSignatureSvg, SchoolStampSvg } from './OfficialStamps';
import {
  getEffectiveStempelUrl,
  getEffectiveTtdKsUrl,
  getEffectiveTtdStampConfig,
  getEffectiveTtdTuUrl
} from '../utils/ttdStampHelpers';

type SignatureSize = 'xs' | 'sm' | 'md' | 'lg';

const BOX_METRICS: Record<
  SignatureSize,
  { boxW: number; boxH: number; stampBase: number; ttdH: number; ttdMaxW: number; factor: number }
> = {
  xs: { boxW: 132, boxH: 40, stampBase: 46, ttdH: 38, ttdMaxW: 124, factor: 0.62 },
  sm: { boxW: 176, boxH: 52, stampBase: 64, ttdH: 48, ttdMaxW: 162, factor: 0.8 },
  md: { boxW: 216, boxH: 64, stampBase: 78, ttdH: 60, ttdMaxW: 196, factor: 1.0 },
  lg: { boxW: 256, boxH: 78, stampBase: 92, ttdH: 72, ttdMaxW: 232, factor: 1.18 }
};

interface AlignedKsSignatureStampProps {
  profile: Partial<SchoolProfile>;
  fallbackTtdKsUrl?: string;
  fallbackStempelUrl?: string;
  configOverride?: TtdStampAlignmentConfig;
  size?: SignatureSize;
  showStamp?: boolean;
  showSignature?: boolean;
  monoMode?: boolean;
  className?: string;
}

/**
 * Merender paduan presisi Stempel Sekolah + Scan TTD Kepala Sekolah
 * berdasarkan konfigurasi default dari Profil Sekolah (offset X/Y, skala, rotasi, opacity, multiply).
 */
export const AlignedKsSignatureStamp: React.FC<AlignedKsSignatureStampProps> = ({
  profile,
  fallbackTtdKsUrl,
  fallbackStempelUrl,
  configOverride,
  size = 'md',
  showStamp = true,
  showSignature = true,
  monoMode = false,
  className = ''
}) => {
  const cfg = configOverride || getEffectiveTtdStampConfig(profile);
  const ttdUrl = getEffectiveTtdKsUrl(profile, fallbackTtdKsUrl);
  const stempelUrl = getEffectiveStempelUrl(profile, fallbackStempelUrl);
  const m = BOX_METRICS[size];
  const blend = cfg.multiplyInk ? 'multiply' : 'normal';

  const stampSizePx = Math.round(m.stampBase * cfg.stampScale);
  const stampX = Math.round(cfg.stampOffsetX * m.factor);
  const stampY = Math.round(cfg.stampOffsetY * m.factor);
  const ttdX = Math.round(cfg.ttdKsOffsetX * m.factor);
  const ttdY = Math.round(cfg.ttdKsOffsetY * m.factor);

  return (
    <div
      className={`relative mx-auto flex items-center justify-center overflow-visible isolate select-none pointer-events-none ${className}`}
      style={{ width: `${m.boxW}px`, height: `${m.boxH}px` }}
    >
      {showStamp && (
        <div
          className={`absolute z-20 ${monoMode ? 'grayscale contrast-125' : ''}`}
          style={{
            width: `${stampSizePx}px`,
            height: `${stampSizePx}px`,
            left: '50%',
            top: '50%',
            transform: `translate(-50%, -50%) translate(${stampX}px, ${stampY}px) rotate(${cfg.stampRotation}deg)`,
            opacity: cfg.stampOpacity,
            mixBlendMode: blend
          }}
        >
          {stempelUrl ? (
            <img
              src={stempelUrl}
              alt="Stempel Resmi Sekolah"
              className="w-full h-full object-contain"
            />
          ) : (
            <SchoolStampSvg schoolName={profile.namaSekolah} className="w-full h-full" />
          )}
        </div>
      )}

      {showSignature && (
        <div
          className={`relative z-10 flex items-center justify-center ${
            monoMode ? 'grayscale contrast-150' : ''
          }`}
          style={{
            transform: `translate(${ttdX}px, ${ttdY}px) scale(${cfg.ttdKsScale})`,
            mixBlendMode: blend
          }}
        >
          {ttdUrl ? (
            <img
              src={ttdUrl}
              alt={`Tanda Tangan ${profile.kepalaSekolah || 'Kepala Sekolah'}`}
              style={{ height: `${m.ttdH}px`, maxWidth: `${m.ttdMaxW}px` }}
              className="w-auto object-contain"
            />
          ) : (
            <KepalaSekolahSignatureSvg
              className={
                size === 'xs'
                  ? 'w-[84px] h-[34px]'
                  : size === 'sm'
                  ? 'w-[104px] h-[44px]'
                  : size === 'lg'
                  ? 'w-[144px] h-[60px]'
                  : 'w-[124px] h-[52px]'
              }
            />
          )}
        </div>
      )}
    </div>
  );
};

interface AlignedTuSignatureProps {
  profile: Partial<SchoolProfile>;
  fallbackTtdTuUrl?: string;
  fallbackStempelUrl?: string;
  configOverride?: TtdStampAlignmentConfig;
  size?: SignatureSize;
  showStamp?: boolean;
  monoMode?: boolean;
  align?: 'center' | 'end';
  fallbackNode?: React.ReactNode;
  className?: string;
}

/**
 * Merender scan TTD Koordinator Tata Usaha sesuai skala & posisi default dari Profil Sekolah.
 */
export const AlignedTuSignature: React.FC<AlignedTuSignatureProps> = ({
  profile,
  fallbackTtdTuUrl,
  fallbackStempelUrl,
  configOverride,
  size = 'md',
  showStamp,
  monoMode = false,
  align = 'center',
  fallbackNode = null,
  className = ''
}) => {
  const cfg = configOverride || getEffectiveTtdStampConfig(profile);
  const ttdUrl = getEffectiveTtdTuUrl(profile, fallbackTtdTuUrl);
  const stempelUrl = getEffectiveStempelUrl(profile, fallbackStempelUrl);
  const m = BOX_METRICS[size];
  const blend = cfg.multiplyInk ? 'multiply' : 'normal';
  const shouldShowStamp = showStamp ?? cfg.showStampOnTu;
  const stampSizePx = Math.round(m.stampBase * cfg.stampScale * 0.92);

  return (
    <div
      className={`relative flex items-center overflow-visible isolate select-none pointer-events-none ${
        align === 'end' ? 'ml-auto justify-end' : 'mx-auto justify-center'
      } ${className}`}
      style={{ width: `${m.boxW}px`, height: `${m.boxH}px` }}
    >
      {shouldShowStamp && (
        <div
          className={`absolute z-20 ${monoMode ? 'grayscale contrast-125' : ''}`}
          style={{
            width: `${stampSizePx}px`,
            height: `${stampSizePx}px`,
            left: '50%',
            top: '50%',
            transform: `translate(-50%, -50%) translate(${Math.round(cfg.stampOffsetX * m.factor)}px, ${Math.round(cfg.stampOffsetY * m.factor)}px) rotate(${cfg.stampRotation}deg)`,
            opacity: cfg.stampOpacity,
            mixBlendMode: blend
          }}
        >
          {stempelUrl ? (
            <img
              src={stempelUrl}
              alt="Stempel Resmi Sekolah"
              className="w-full h-full object-contain"
            />
          ) : (
            <SchoolStampSvg schoolName={profile.namaSekolah} className="w-full h-full" />
          )}
        </div>
      )}

      {ttdUrl ? (
        <div
          className={`relative z-10 flex items-center justify-center ${
            monoMode ? 'grayscale contrast-150' : ''
          }`}
          style={{
            transform: `translateY(${Math.round(cfg.ttdTuOffsetY * m.factor)}px) scale(${cfg.ttdTuScale})`,
            mixBlendMode: blend
          }}
        >
          <img
            src={ttdUrl}
            alt={`Tanda Tangan ${profile.kepalaTU || 'Koordinator Tata Usaha'}`}
            style={{ height: `${m.ttdH}px`, maxWidth: `${m.ttdMaxW}px` }}
            className="w-auto object-contain"
          />
        </div>
      ) : (
        fallbackNode && <div className="relative z-10">{fallbackNode}</div>
      )}
    </div>
  );
};
