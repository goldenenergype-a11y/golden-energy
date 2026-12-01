import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ImagePlus,
  RotateCcw,
  ScanLine,
  Upload,
  Wine,
} from 'lucide-react';
import {
  Cashier,
  EventState,
  ScanValidationResult,
  TicketRecord,
} from '../types/event';
import {
  CASHIERS,
  computeCashSummary,
  exportDatabaseJSON,
  exportReportsCSV,
  formatPEN,
  formatTimeShort,
} from '../utils/eventLogic';

interface ScannerTabProps {
  state: EventState;
  activeCashier: Cashier;
  onChangeCashier: (c: Cashier) => void;
  onValidateCode: (rawCode: string) => ScanValidationResult;
  onRedeemComboDrink: (ticketId: string) => string | null;
  onImportJson: (rawJson: string) => string | null;
  onResetEvent: () => void;
}

export const ScannerTab: React.FC<ScannerTabProps> = ({
  state,
  activeCashier,
  onChangeCashier,
  onValidateCode,
  onRedeemComboDrink,
  onImportJson,
  onResetEvent,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [scanResult, setScanResult] = useState<ScanValidationResult | null>(
    null
  );
  const [comboFeedback, setComboFeedback] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [dataMsg, setDataMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hiddenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({
    code: '',
    at: 0,
  });
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement | null>(null);

  const summary = useMemo(() => computeCashSummary(state), [state]);

  // Keep scanResult ticket synced if combo redeemed or state updates
  const latestTicketForResult: TicketRecord | undefined = useMemo(() => {
    if (!scanResult?.ticket) return undefined;
    return (
      state.tickets.find((t) => t.id === scanResult.ticket!.id) ||
      scanResult.ticket
    );
  }, [scanResult, state.tickets]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!cameraActive) return;
    let rafId = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = hiddenCanvasRef.current;
      if (
        video &&
        canvas &&
        video.readyState === video.HAVE_ENOUGH_DATA &&
        video.videoWidth > 0
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (code && code.data) {
            const now = Date.now();
            if (
              code.data !== lastScannedRef.current.code ||
              now - lastScannedRef.current.at > 2500
            ) {
              lastScannedRef.current = { code: code.data, at: now };
              const res = onValidateCode(code.data);
              setScanResult(res);
              setComboFeedback(null);
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [cameraActive, onValidateCode]);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Este navegador no permite acceso a cámara. Usa el ingreso manual o sube una imagen del QR.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setCameraError(
        'No se pudo abrir la cámara (permiso denegado o sin dispositivo). Usa el código manual o sube una imagen QR.'
      );
      setCameraActive(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onValidateCode(manualCode);
    setScanResult(res);
    setComboFeedback(null);
    if (res.outcome === 'VALID') {
      setManualCode('');
    }
  };

  const handleQrImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          const res = onValidateCode(decoded.data);
          setScanResult(res);
          setComboFeedback(null);
        } else {
          setScanResult({
            outcome: 'NOT_FOUND',
            message: 'No se detectó ningún código QR legible en la imagen.',
            scannedCode: '',
          });
        }
      }
      URL.revokeObjectURL(objectUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setCameraError('No se pudo leer el archivo de imagen.');
    };
    img.src = objectUrl;
  };

  const handleRedeemDrink = (ticketId: string) => {
    const err = onRedeemComboDrink(ticketId);
    if (err) {
      setComboFeedback(err);
    } else {
      setComboFeedback(
        'Trago de combo canjeado y descontado del inventario de barra.'
      );
    }
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    const csv = exportReportsCSV(state);
    downloadFile(
      csv,
      `Golden-Energy-Reporte-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
    setDataMsg('Reporte Excel (CSV UTF-8) descargado.');
  };

  const handleExportJSON = () => {
    const json = exportDatabaseJSON(state);
    downloadFile(
      json,
      `Golden-Energy-Respaldo-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    setDataMsg('Respaldo JSON completo descargado.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const err = onImportJson(String(reader.result || ''));
      if (err) {
        setDataMsg(err);
      } else {
        setDataMsg('Base de datos importada y sincronizada correctamente.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Scanner Section + Validation Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:items-stretch">
        <section className="lg:col-span-6 bg-[#0D0F14] border border-white/10 rounded-xl p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <ScanLine className="w-5 h-5 text-[#00E5FF]" />
                <h2 className="font-display text-lg font-bold text-white">
                  Escáner de Puerta QR
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {CASHIERS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChangeCashier(c)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap ${
                      activeCashier === c
                        ? 'bg-[#D4AF37] text-[#050507] border-[#F6D365]'
                        : 'bg-[#141720] text-neutral-300 border-white/10'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Camera & Image Upload Controls */}
            <div className="flex flex-wrap gap-2.5">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00A8FF] text-[#050507] font-bold text-sm flex items-center gap-2 hover:brightness-110"
                >
                  <Camera className="w-4 h-4" />
                  <span>Activar Cámara QR</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-red-500 text-white font-bold text-sm flex items-center gap-2"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Detener Cámara</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => qrImageInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#141720] border border-white/15 text-neutral-200 font-semibold text-sm flex items-center gap-2 hover:border-white/35"
              >
                <ImagePlus className="w-4 h-4" />
                <span>Escanear Imagen QR</span>
              </button>
              <input
                ref={qrImageInputRef}
                type="file"
                accept="image/*"
                onChange={handleQrImageFile}
                className="hidden"
              />
            </div>

            {cameraError && (
              <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                {cameraError}
              </div>
            )}

            {cameraActive && (
              <div className="relative rounded-xl overflow-hidden bg-black border border-[#00E5FF]/50 aspect-video">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-48 h-48 border-2 border-[#00E5FF] rounded-2xl shadow-[0_0_0_9999px_rgba(5,5,7,0.45)]" />
                </div>
              </div>
            )}
            <canvas ref={hiddenCanvasRef} className="hidden" />
          </div>

          {/* Manual / Barcode Reader Input */}
          <form onSubmit={handleManualSubmit} className="space-y-2 pt-2 border-t border-white/10">
            <label
              htmlFor="scanner-manual-code"
              className="block text-xs font-medium text-neutral-400"
            >
              Validación manual o lectora USB (ej. GE-2026-ABCD)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="scanner-manual-code"
                type="text"
                placeholder="GE-2026-XXXX"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#050507] border border-white/15 font-mono-num text-base font-bold text-[#00E5FF] placeholder:text-neutral-600 tracking-wider focus:border-[#00E5FF] outline-none"
              />
              <button
                type="submit"
                className="min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F6D365] text-[#050507] font-display font-bold text-sm whitespace-nowrap shrink-0 hover:brightness-110"
              >
                Validar Entrada
              </button>
            </div>
          </form>
        </section>

        {/* Scan Validation Feedback Card */}
        <section
          className="lg:col-span-6 bg-[#0D0F14] border border-white/10 rounded-xl p-5 min-h-[260px] flex flex-col justify-between"
          aria-label="Resultado de validación"
        >
          {!scanResult ? (
            <div className="my-auto text-center space-y-2 py-8">
              <ScanLine className="w-10 h-10 text-neutral-600 mx-auto" />
              <p className="text-sm font-medium text-neutral-300">
                Listo para validar accesos
              </p>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                Escanea un código QR con la cámara o ingresa el código GE-2026-XXXX para verificar el ingreso y canjear tragos de combo.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                data-testid="scan-result-banner"
                className={`rounded-xl p-4 border flex items-start gap-3 ${
                  scanResult.outcome === 'VALID'
                    ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-300'
                    : scanResult.outcome === 'ALREADY_ENTERED'
                    ? 'bg-amber-950/40 border-amber-500/60 text-amber-300'
                    : 'bg-red-950/40 border-red-500/60 text-red-300'
                }`}
              >
                {scanResult.outcome === 'VALID' ? (
                  <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-display text-base font-bold">
                    {scanResult.outcome === 'VALID'
                      ? 'INGRESO AUTORIZADO'
                      : scanResult.outcome === 'ALREADY_ENTERED'
                      ? 'YA INGRESADO ANTERIORMENTE'
                      : 'CÓDIGO NO VÁLIDO'}
                  </div>
                  <p className="text-sm">{scanResult.message}</p>
                </div>
              </div>

              {latestTicketForResult && (
                <div className="bg-[#050507] border border-white/10 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-base font-bold text-[#00E5FF]">
                      {latestTicketForResult.code}
                    </span>
                    <span className="font-mono-num text-sm font-bold text-[#F6D365]">
                      {latestTicketForResult.price === 0
                        ? 'CORTESÍA VIP'
                        : formatPEN(latestTicketForResult.price)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-neutral-500 block">Asistente</span>
                      <span className="font-semibold text-white">
                        {latestTicketForResult.attendeeName}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Tipo</span>
                      <span className="font-semibold text-white">
                        {latestTicketForResult.typeName}
                      </span>
                    </div>
                  </div>

                  {latestTicketForResult.includesDrinkName && (
                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs text-[#00E5FF]">
                        <Wine className="w-4 h-4" />
                        <span>
                          Combo incluye: 1× {latestTicketForResult.includesDrinkName}
                        </span>
                      </div>

                      {latestTicketForResult.drinkRedeemed ? (
                        <span className="text-xs font-bold text-emerald-400">
                          TRAGO CANJEADO (
                          {formatTimeShort(
                            latestTicketForResult.drinkRedeemedAt || ''
                          )}
                          )
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleRedeemDrink(latestTicketForResult.id)
                          }
                          className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#00A8FF] text-[#050507] text-xs font-bold hover:brightness-110"
                        >
                          Canjear Trago en Barra
                        </button>
                      )}
                    </div>
                  )}

                  {comboFeedback && (
                    <p className="text-xs font-medium text-[#F6D365]">
                      {comboFeedback}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Attendance Mini Bar */}
          <div className="pt-4 mt-4 border-t border-white/10 grid grid-cols-3 gap-2 text-center">
            <div className="bg-[#141720] rounded-lg p-2.5">
              <div className="text-[11px] text-neutral-400">Emitidas</div>
              <div className="font-mono-num text-lg font-bold text-white">
                {summary.ticketsIssued}
              </div>
            </div>
            <div className="bg-[#141720] rounded-lg p-2.5">
              <div className="text-[11px] text-neutral-400">Ingresadas</div>
              <div className="font-mono-num text-lg font-bold text-emerald-400">
                {summary.ticketsEntered}
              </div>
            </div>
            <div className="bg-[#141720] rounded-lg p-2.5">
              <div className="text-[11px] text-neutral-400">Pendientes</div>
              <div className="font-mono-num text-lg font-bold text-amber-400">
                {summary.ticketsPending}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Real-Time Cash Close ("Cierre de Caja") */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-white">
            Cierre de Caja en Tiempo Real
          </h2>
          <span className="text-xs text-neutral-400">
            Sincronizado automáticamente con Barra, Inventario y Entradas
          </span>
        </div>

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0D0F14] border border-[#D4AF37]/40 rounded-xl p-4">
            <div className="text-xs text-neutral-400">Total Recaudado</div>
            <div
              data-testid="summary-total-revenue"
              className="font-mono-num text-2xl font-bold text-[#F6D365] mt-1"
            >
              {formatPEN(summary.totalRevenue)}
            </div>
            <div className="text-[11px] text-neutral-500 mt-1">
              Barra + Entradas
            </div>
          </div>

          <div className="bg-[#0D0F14] border border-white/10 rounded-xl p-4">
            <div className="text-xs text-neutral-400">Ventas Barra</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-1">
              {formatPEN(summary.barRevenue)}
            </div>
            <div className="text-[11px] text-neutral-500 mt-1">
              {summary.activeSalesCount} ventas activas
            </div>
          </div>

          <div className="bg-[#0D0F14] border border-white/10 rounded-xl p-4">
            <div className="text-xs text-neutral-400">Ventas Entradas</div>
            <div className="font-mono-num text-2xl font-bold text-[#00E5FF] mt-1">
              {formatPEN(summary.ticketRevenue)}
            </div>
            <div className="text-[11px] text-neutral-500 mt-1">
              {summary.courtesyCount} cortesías · {summary.combosRedeemed} combos canjeados
            </div>
          </div>

          <div className="bg-[#0D0F14] border border-white/10 rounded-xl p-4">
            <div className="text-xs text-neutral-400">Ganancia Neta Est.</div>
            <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-1">
              {formatPEN(summary.estimatedNetProfit)}
            </div>
            <div className="text-[11px] text-neutral-500 mt-1">
              Costo barra: {formatPEN(summary.barCostOfGoods)}
            </div>
          </div>
        </div>

        {/* Breakdown by Cashier & Payment Method */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#0D0F14] border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white border-b border-white/10 pb-2">
              Desglose por Responsable de Caja
            </h3>
            <div className="space-y-3">
              {CASHIERS.map((c) => {
                const row = summary.byCashier[c];
                return (
                  <div
                    key={c}
                    className="flex items-center justify-between text-sm py-1.5 border-b border-white/5 last:border-b-0"
                  >
                    <div>
                      <div className="font-bold text-white">{c}</div>
                      <div className="text-xs text-neutral-400 font-mono-num">
                        Barra: {formatPEN(row.bar)} · Entradas:{' '}
                        {formatPEN(row.tickets)}
                      </div>
                    </div>
                    <div className="font-mono-num text-lg font-bold text-[#F6D365]">
                      {formatPEN(row.total)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-[#0D0F14] border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white border-b border-white/10 pb-2">
              Desglose por Medio de Pago
            </h3>
            <div className="space-y-3">
              {(['YAPE / PLIN', 'EFECTIVO', 'CORTESÍA'] as const).map((pm) => {
                const row = summary.byPayment[pm];
                return (
                  <div
                    key={pm}
                    className="flex items-center justify-between text-sm py-1.5 border-b border-white/5 last:border-b-0"
                  >
                    <div>
                      <div className="font-bold text-white">{pm}</div>
                      <div className="text-xs text-neutral-400 font-mono-num">
                        Barra: {formatPEN(row.bar)} · Entradas:{' '}
                        {formatPEN(row.tickets)} ({row.count} mov.)
                      </div>
                    </div>
                    <div className="font-mono-num text-lg font-bold text-[#00E5FF]">
                      {formatPEN(row.total)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Offline Backup, Sync & Excel Export */}
      <section className="bg-[#0D0F14] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Respaldo Offline y Exportación de Reportes
            </h3>
            <p className="text-xs text-neutral-400">
              Todos los datos se guardan localmente en este dispositivo. Exporta a JSON para sincronizar entre laptop y celular o descarga el cierre en Excel (CSV).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-semibold text-sm flex items-center gap-2 hover:bg-emerald-500/25"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Reporte Excel (CSV)</span>
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00A8FF]/15 border border-[#00A8FF]/40 text-[#00E5FF] font-semibold text-sm flex items-center gap-2 hover:bg-[#00A8FF]/25"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Base JSON</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#141720] border border-white/15 text-white font-semibold text-sm flex items-center gap-2 hover:border-white/35"
          >
            <Upload className="w-4 h-4" />
            <span>Importar Respaldo JSON</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 font-semibold text-sm flex items-center gap-2 hover:bg-red-500/20 ml-auto"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reiniciar Evento</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 ml-auto bg-red-950/40 border border-red-500/50 rounded-xl px-3 py-1.5">
              <span className="text-xs text-red-200">¿Borrar ventas y restaurar stock inicial?</span>
              <button
                type="button"
                onClick={() => {
                  onResetEvent();
                  setConfirmReset(false);
                  setDataMsg('Evento reiniciado al inventario inicial.');
                }}
                className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-bold"
              >
                Sí, reiniciar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-neutral-200 text-xs"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {dataMsg && (
          <p className="text-xs font-medium text-[#F6D365]">{dataMsg}</p>
        )}
      </section>
    </div>
  );
};
