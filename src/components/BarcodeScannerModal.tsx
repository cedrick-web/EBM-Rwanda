import React, { useEffect, useRef, useState } from 'react';
import { Camera, Flashlight, FlashlightOff, QrCode, X } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import type { Language } from '../domain/types';

interface BarcodeScannerModalProps {
  language: Language;
  onDetected: (code: string) => void;
  onClose: () => void;
}

interface DetectedBarcodeItem {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcodeItem[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

function playScanChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 250);
  } catch {
    // Ignore audio context restrictions
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  language,
  onDetected,
  onClose,
}) => {
  const t = getTranslations(language);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number } | null>(null);
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'scanning' | 'unsupported' | 'denied'>('starting');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const onDetectedRef = useRef(onDetected);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    let active = true;
    let rafId = 0;

    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
      .BarcodeDetector;

    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unsupported');
      return () => {};
    }

    const detector = new Detector({
      formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
    });

    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          if (caps.torch) {
            setTorchSupported(true);
          }
        }

        setCameraStatus('scanning');

        const scanFrame = async () => {
          if (!active) return;
          const v = videoRef.current;
          if (v && v.readyState >= 2) {
            try {
              const results = await detector.detect(v);
              const hit = results.find((r) => typeof r.rawValue === 'string' && r.rawValue.trim().length > 0);
              if (hit?.rawValue) {
                const code = hit.rawValue.trim();
                const now = Date.now();
                const prev = lastCodeRef.current;
                if (!prev || prev.code !== code || now - prev.at > 1500) {
                  lastCodeRef.current = { code, at: now };
                  setLastScanned(code);
                  playScanChime();
                  if (navigator.vibrate) {
                    navigator.vibrate(60);
                  }
                  onDetectedRef.current(code);
                }
              }
            } catch {
              // Frame detection retry
            }
          }
          if (active) {
            rafId = window.requestAnimationFrame(() => {
              window.setTimeout(() => void scanFrame(), 180);
            });
          }
        };

        void scanFrame();
      } catch {
        if (active) {
          setCameraStatus('denied');
        }
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== 'function') return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Torch unavailable on active device
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    setLastScanned(cleaned);
    playScanChime();
    onDetected(cleaned);
    setManualCode('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900" id="barcode-scanner-title">
            <Camera className="w-4 h-4 text-emerald-700" />
            <span>{t.posAdvanced.scannerTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600">{t.posAdvanced.scannerSubtitle}</p>

          <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center border border-slate-800">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraStatus === 'scanning' ? 'opacity-100' : 'opacity-25'}`}
            />
            {cameraStatus === 'scanning' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-3/4 h-24 border-2 border-emerald-400/90 rounded-lg shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
              </div>
            )}
            {cameraStatus !== 'scanning' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-xs text-slate-200 gap-2">
                <QrCode className="w-7 h-7 text-emerald-400" />
                <span>
                  {cameraStatus === 'starting'
                    ? t.posAdvanced.scannerLooking
                    : cameraStatus === 'denied'
                      ? t.posAdvanced.scannerPermissionDenied
                      : t.posAdvanced.scannerUnsupported}
                </span>
              </div>
            )}
            {torchSupported && cameraStatus === 'scanning' && (
              <button
                type="button"
                onClick={() => void handleToggleTorch()}
                className="absolute bottom-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 text-white text-[11px] font-medium inline-flex items-center gap-1 border border-slate-700 hover:bg-slate-800"
              >
                {torchOn ? <FlashlightOff className="w-3.5 h-3.5" /> : <Flashlight className="w-3.5 h-3.5" />}
                <span>{torchOn ? t.posAdvanced.scannerTorchOn : t.posAdvanced.scannerTorchOff}</span>
              </button>
            )}
          </div>

          {lastScanned && (
            <div className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-center justify-between font-mono">
              <span>{t.posAdvanced.scannerDetected}</span>
              <span className="font-bold">{lastScanned}</span>
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="space-y-2 pt-2 border-t border-slate-200">
            <label htmlFor="scanner-manual-input" className="block text-xs font-medium text-slate-700">
              {t.posAdvanced.scannerManualLabel}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="scanner-manual-input"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={t.posAdvanced.scannerManualPlaceholder}
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                className="px-3 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg whitespace-nowrap"
              >
                {t.posAdvanced.scannerApplyManual}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
