import { useRef, useState, useCallback } from 'react';
import { Camera, X, RotateCcw, CheckCircle2, AlertCircle, Loader2, CreditCard, ScanLine, FileText } from 'lucide-react';
import {
  extractIdData, extractLicenseData, extractVehicleData,
  type ScannedIdData, type ScannedLicenseData, type ScannedVehicleData,
} from '../lib/ocr';

type ScanStatus = 'idle' | 'scanning' | 'processing' | 'done' | 'error';

/** Grayscale + contrast boost — meaningfully improves Tesseract accuracy on noisy phone-camera photos. */
function applyGrayscaleContrast(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  const contrast = 1.35;
  const midpoint = 128;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const adjusted = Math.min(255, Math.max(0, (gray - midpoint) * contrast + midpoint));
    d[i] = d[i + 1] = d[i + 2] = adjusted;
  }
  ctx.putImageData(imageData, 0, 0);
}

interface PropsId {
  mode: 'id';
  onScanned: (data: ScannedIdData) => void;
  onClose: () => void;
}
interface PropsLicense {
  mode: 'license';
  onScanned: (data: ScannedLicenseData) => void;
  onClose: () => void;
}
interface PropsVehicle {
  mode: 'vehicle';
  onScanned: (data: ScannedVehicleData) => void;
  onClose: () => void;
}
type Props = PropsId | PropsLicense | PropsVehicle;

export default function Scanner(props: Props) {
  const { mode, onClose } = props;

  const videoRef   = useRef<HTMLVideoElement>(null);
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const streamRef  = useRef<MediaStream | null>(null);

  const [status, setStatus]         = useState<ScanStatus>('idle');
  const [progress, setProgress]     = useState(0);
  const [error, setError]           = useState<string | null>(null);
  const [idResult, setIdResult]     = useState<ScannedIdData | null>(null);
  const [licResult, setLicResult]   = useState<ScannedLicenseData | null>(null);
  const [vehResult, setVehResult]   = useState<ScannedVehicleData | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const startCamera = useCallback(async () => {
    setError(null);
    setStatus('scanning');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setError('Kamerazugriff verweigert. Bitte Kameraberechtigungen prüfen.');
      setStatus('error');
    }
  }, [facingMode]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  const capture = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video  = videoRef.current;
    const canvas = canvasRef.current;

    // Crop to exactly the guide frame shown on screen (85%×70%, centered),
    // accounting for the video's object-cover scaling inside the 3:2 preview
    // box. Feeding OCR the whole camera frame — including everything outside
    // the guide — was the main source of garbage results (background text,
    // hands, table edges, etc. all got read as if they were on the document).
    const containerAspect = 3 / 2;
    const guideFracW = 0.85;
    const guideFracH = 0.70;
    const videoAspect = video.videoWidth / video.videoHeight;

    let visibleW: number, visibleH: number, offsetX: number, offsetY: number;
    if (videoAspect >= containerAspect) {
      visibleH = video.videoHeight;
      visibleW = video.videoHeight * containerAspect;
      offsetX  = (video.videoWidth - visibleW) / 2;
      offsetY  = 0;
    } else {
      visibleW = video.videoWidth;
      visibleH = video.videoWidth / containerAspect;
      offsetX  = 0;
      offsetY  = (video.videoHeight - visibleH) / 2;
    }

    const cropW = visibleW * guideFracW;
    const cropH = visibleH * guideFracH;
    const cropX = offsetX + (visibleW - cropW) / 2;
    const cropY = offsetY + (visibleH - cropH) / 2;

    // Upscale small crops — Tesseract reads higher-resolution text far more
    // reliably than the tiny cropped region a phone camera produces.
    const MIN_WIDTH = 1000;
    const scale = Math.max(1, MIN_WIDTH / cropW);
    canvas.width  = Math.round(cropW * scale);
    canvas.height = Math.round(cropH * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);
    applyGrayscaleContrast(ctx, canvas.width, canvas.height);

    stopCamera();
    setStatus('processing');
    setProgress(0);
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('blob failed')), 'image/jpeg', 0.92)
      );
      if (mode === 'license') {
        const data = await extractLicenseData(blob, p => setProgress(p));
        setLicResult(data);
      } else if (mode === 'vehicle') {
        const data = await extractVehicleData(blob, p => setProgress(p));
        setVehResult(data);
      } else {
        const data = await extractIdData(blob, p => setProgress(p));
        setIdResult(data);
      }
      setStatus('done');
    } catch {
      setError('OCR fehlgeschlagen. Bitte erneut versuchen.');
      setStatus('error');
    }
  }, [mode, stopCamera]);

  const handleClose = () => { stopCamera(); onClose(); };

  const retry = () => {
    setStatus('idle'); setError(null); setIdResult(null); setLicResult(null); setVehResult(null); setProgress(0);
  };

  const confirm = () => {
    if (mode === 'license' && licResult) {
      (props as PropsLicense).onScanned(licResult);
      handleClose();
    } else if (mode === 'vehicle' && vehResult) {
      (props as PropsVehicle).onScanned(vehResult);
      handleClose();
    } else if (mode === 'id' && idResult) {
      (props as PropsId).onScanned(idResult);
      handleClose();
    }
  };

  const modeConfig = {
    id:      { icon: ScanLine,   title: 'Ausweis / Pass scannen',  hint: 'Vorderseite des Ausweises, Passes oder der Aufenthaltsgenehmigung in den Rahmen halten.' },
    license: { icon: CreditCard, title: 'Führerausweis scannen',     hint: 'Rückseite des Führerausweises halten (wo die Kategorien aufgeführt sind). Für Personalien ggf. Vorderseite scannen.' },
    vehicle: { icon: FileText,   title: 'Fahrzeugausweis scannen',  hint: 'Fahrzeugausweis flach und gut beleuchtet in den Rahmen halten. Kontrollschild, Marke/Typ und Halterangaben werden automatisch erkannt.' },
  }[mode];
  const ModeIcon = modeConfig.icon;

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <button onClick={handleClose} className="p-2 text-white/80 hover:text-white"><X className="w-6 h-6" /></button>
        <span className="text-white font-semibold text-sm">{modeConfig.title}</span>
        {status === 'scanning'
          ? <button onClick={() => setFacingMode(m => m === 'environment' ? 'user' : 'environment')} className="p-2 text-white/80 hover:text-white"><RotateCcw className="w-5 h-5" /></button>
          : <div className="w-9" />
        }
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-4">
        {status === 'idle' && (
          <div className="flex flex-col items-center gap-6 text-center">
            <div className="w-20 h-20 rounded-full bg-police-700/20 flex items-center justify-center">
              <ModeIcon className="w-10 h-10 text-police-300" />
            </div>
            <div>
              <h2 className="text-white text-xl font-bold mb-2">{modeConfig.title}</h2>
              <p className="text-white/60 text-sm max-w-xs">{modeConfig.hint}</p>
              <p className="text-white/40 text-xs mt-3">
                Verarbeitung erfolgt lokal – kein Bild wird gespeichert oder übermittelt.
              </p>
            </div>
            <button onClick={startCamera} className="btn-primary text-base px-8">
              <Camera className="w-5 h-5" /> Kamera starten
            </button>
          </div>
        )}

        {status === 'scanning' && (
          <div className="w-full max-w-sm">
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-[3/2]">
              <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="relative w-[85%] h-[70%] rounded-xl border-2 border-police-400">
                  <Corner pos="tl" /><Corner pos="tr" /><Corner pos="bl" /><Corner pos="br" />
                  <div className="scan-line absolute left-0 right-0 h-0.5 bg-police-400/80 shadow-[0_0_8px_2px_rgba(96,165,250,0.6)]" />
                </div>
              </div>
            </div>
            <canvas ref={canvasRef} className="hidden" />
            <p className="text-white/60 text-xs text-center mt-3 mb-4">
              {mode === 'license' ? 'Rückseite des Führerausweises in den Rahmen halten'
                : mode === 'vehicle' ? 'Fahrzeugausweis in den Rahmen halten'
                : 'Ausweis in den Rahmen halten'}
            </p>
            <button onClick={capture} className="btn-primary w-full text-base">
              <Camera className="w-5 h-5" /> Aufnehmen
            </button>
          </div>
        )}

        {status === 'processing' && (
          <div className="flex flex-col items-center gap-4 text-center">
            <Loader2 className="w-12 h-12 text-police-400 animate-spin" />
            <p className="text-white font-medium">Daten werden extrahiert…</p>
            <div className="w-48 h-2 bg-white/20 rounded-full overflow-hidden">
              <div className="h-full bg-police-400 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-white/50 text-xs">{progress}%</p>
          </div>
        )}

        {status === 'done' && (
          <div className="w-full max-w-sm">
            <div className="flex items-center gap-2 mb-4">
              <CheckCircle2 className="w-6 h-6 text-green-400" />
              <span className="text-white font-semibold">Scan abgeschlossen</span>
            </div>
            <div className="bg-white/10 rounded-xl p-4 space-y-2 text-sm mb-4">
              {mode === 'id' && idResult && <IdResultRows data={idResult} />}
              {mode === 'license' && licResult && <LicenseResultRows data={licResult} />}
              {mode === 'vehicle' && vehResult && <VehicleResultRows data={vehResult} />}
            </div>
            <p className="text-white/40 text-xs text-center mb-4">
              Bild wird NICHT gespeichert – nur extrahierter Text
            </p>
            <div className="flex gap-3">
              <button onClick={retry} className="btn-secondary flex-1"><RotateCcw className="w-4 h-4" /> Erneut</button>
              <button onClick={confirm} className="btn-primary flex-1"><CheckCircle2 className="w-4 h-4" /> Übernehmen</button>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center gap-4 text-center">
            <AlertCircle className="w-12 h-12 text-red-400" />
            <p className="text-white font-medium">{error}</p>
            <button onClick={retry} className="btn-secondary"><RotateCcw className="w-4 h-4" /> Erneut</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Corner({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  const cls = {
    tl: 'top-0 left-0 border-t-4 border-l-4 rounded-tl-xl',
    tr: 'top-0 right-0 border-t-4 border-r-4 rounded-tr-xl',
    bl: 'bottom-0 left-0 border-b-4 border-l-4 rounded-bl-xl',
    br: 'bottom-0 right-0 border-b-4 border-r-4 rounded-br-xl',
  }[pos];
  return <div className={`absolute w-5 h-5 border-police-300 -m-px ${cls}`} />;
}

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-3">
      <span className="text-white/50 shrink-0">{label}</span>
      <span className="text-white font-medium text-right">{value}</span>
    </div>
  );
}

function IdResultRows({ data }: { data: ScannedIdData }) {
  return (
    <>
      <Row label="Nachname"    value={data.last_name} />
      <Row label="Vorname"     value={data.first_name} />
      <Row label="Geburtsdatum" value={data.date_of_birth} />
      <Row label="Ausweis-Nr." value={data.id_number} />
      <Row label="Nationalität" value={data.nationality} />
      <Row label="Ablaufdatum" value={data.expiry_date} />
      {!data.last_name && !data.id_number && (
        <p className="text-white/50 text-center py-1">Keine Daten erkannt – manuell ausfüllen.</p>
      )}
    </>
  );
}

function VehicleResultRows({ data }: { data: ScannedVehicleData }) {
  const hasAny = data.license_plate || data.vehicle_make || data.holder_name;
  return (
    <>
      <Row label="Kontrollschild" value={data.license_plate} />
      <Row label="Marke"          value={data.vehicle_make} />
      <Row label="Typ/Modell"     value={data.vehicle_model} />
      <Row label="Fahrzeugart"    value={data.vehicle_class} />
      <Row label="Halter/in"      value={data.holder_name} />
      <Row label="Adresse"        value={data.holder_address} />
      <Row label="PLZ/Ort"        value={data.holder_zip_city} />
      <Row label="Land"           value={data.registration_country} />
      {!hasAny && (
        <p className="text-white/50 text-center py-1">Keine Daten erkannt – manuell ausfüllen.</p>
      )}
    </>
  );
}

function LicenseResultRows({ data }: { data: ScannedLicenseData }) {
  return (
    <>
      <Row label="Nachname"     value={data.last_name} />
      <Row label="Vorname"      value={data.first_name} />
      <Row label="Geburtsdatum" value={data.date_of_birth} />
      <Row label="FS-Nummer"    value={data.license_number} />
      {data.categories.length > 0 ? (
        <div>
          <p className="text-white/50 text-xs mb-1">Erkannte Kategorien</p>
          <div className="flex flex-wrap gap-1.5">
            {data.categories.map(c => (
              <span key={c.code} className="bg-police-600/60 text-white text-xs font-bold px-2 py-0.5 rounded">
                {c.code}
              </span>
            ))}
          </div>
          <p className="text-white/40 text-xs mt-1">
            {data.categories.length} Kategorie{data.categories.length !== 1 ? 'n' : ''} erkannt – Details im nächsten Schritt prüfen
          </p>
        </div>
      ) : (
        <p className="text-white/50 text-center py-1">Keine Kategorien erkannt – im nächsten Schritt manuell erfassen.</p>
      )}
    </>
  );
}
