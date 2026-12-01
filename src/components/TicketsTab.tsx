import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  QrCode,
  Search,
  Ticket,
  Wine,
} from 'lucide-react';
import {
  Cashier,
  TicketPaymentMethod,
  TicketRecord,
  TicketStatus,
} from '../types/event';
import {
  buildWhatsAppTicketMessage,
  CASHIERS,
  formatPEN,
  formatTimeShort,
  TICKET_PAYMENT_METHODS,
  TICKET_TYPES,
} from '../utils/eventLogic';
import { renderQrToCanvas, renderVipPassPng } from '../utils/vipPassRenderer';
import { GoldenLogo } from './GoldenLogo';

interface TicketsTabProps {
  tickets: TicketRecord[];
  activeCashier: Cashier;
  onChangeCashier: (c: Cashier) => void;
  onIssueTickets: (params: {
    typeId: string;
    quantity: number;
    customPrice?: number;
    attendeeName?: string;
    attendeeNote?: string;
    cashier: Cashier;
    paymentMethod: TicketPaymentMethod;
  }) => { created: TicketRecord[]; error?: string };
}

export const TicketsTab: React.FC<TicketsTabProps> = ({
  tickets,
  activeCashier,
  onChangeCashier,
  onIssueTickets,
}) => {
  const [selectedTypeId, setSelectedTypeId] = useState(TICKET_TYPES[0].id);
  const [quantity, setQuantity] = useState(1);
  const [priceStr, setPriceStr] = useState(
    TICKET_TYPES[0].defaultPrice.toFixed(2)
  );
  const [attendeeName, setAttendeeName] = useState('');
  const [attendeeNote, setAttendeeNote] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<TicketPaymentMethod>('YAPE / PLIN');
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issueSuccess, setIssueSuccess] = useState<string | null>(null);

  const [previewTicket, setPreviewTicket] = useState<TicketRecord | null>(
    tickets[0] || null
  );
  const [vipPngUrl, setVipPngUrl] = useState<string>('');
  const [copiedTicket, setCopiedTicket] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedType = useMemo(
    () => TICKET_TYPES.find((t) => t.id === selectedTypeId) || TICKET_TYPES[0],
    [selectedTypeId]
  );

  const handleSelectType = (typeId: string) => {
    setSelectedTypeId(typeId);
    const found = TICKET_TYPES.find((t) => t.id === typeId);
    if (found) {
      setPriceStr(found.defaultPrice.toFixed(2));
      if (found.isCourtesy) {
        setPaymentMethod('CORTESÍA');
      } else if (paymentMethod === 'CORTESÍA') {
        setPaymentMethod('YAPE / PLIN');
      }
    }
  };

  // Sync preview QR canvas and high-res VIP PNG whenever previewTicket changes
  useEffect(() => {
    let active = true;
    if (!previewTicket) {
      setVipPngUrl('');
      return;
    }
    if (qrCanvasRef.current) {
      renderQrToCanvas(qrCanvasRef.current, previewTicket.code, 190).catch(
        () => {}
      );
    }
    renderVipPassPng(previewTicket)
      .then((url) => {
        if (active) setVipPngUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [previewTicket]);

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    setIssueError(null);
    setIssueSuccess(null);

    const parsedPrice = parseFloat(priceStr);
    const customPrice =
      paymentMethod === 'CORTESÍA'
        ? 0
        : Number.isNaN(parsedPrice)
        ? selectedType.defaultPrice
        : parsedPrice;

    const res = onIssueTickets({
      typeId: selectedTypeId,
      quantity,
      customPrice,
      attendeeName,
      attendeeNote,
      cashier: activeCashier,
      paymentMethod,
    });

    if (res.error) {
      setIssueError(res.error);
      return;
    }

    if (res.created.length > 0) {
      setPreviewTicket(res.created[0]);
      setIssueSuccess(
        res.created.length === 1
          ? `Entrada ${res.created[0].code} emitida correctamente.`
          : `${res.created.length} entradas emitidas (${res.created[0].code} ... ${
              res.created[res.created.length - 1].code
            }).`
      );
      setAttendeeName('');
      setAttendeeNote('');
      setQuantity(1);
    }
  };

  const handleDownloadPng = async (ticket: TicketRecord) => {
    const url =
      previewTicket?.id === ticket.id && vipPngUrl
        ? vipPngUrl
        : await renderVipPassPng(ticket);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `Pase-VIP-${ticket.code}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyTicket = async (ticket: TicketRecord) => {
    const text = buildWhatsAppTicketMessage(ticket);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedTicket(true);
    setTimeout(() => setCopiedTicket(false), 2500);
  };

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.code.toLowerCase().includes(q) ||
        t.attendeeName.toLowerCase().includes(q) ||
        t.typeName.toLowerCase().includes(q) ||
        t.attendeeNote.toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, statusFilter]);

  const batchTotal = useMemo(() => {
    if (paymentMethod === 'CORTESÍA') return 0;
    const p = parseFloat(priceStr);
    const safePrice = Number.isNaN(p) ? selectedType.defaultPrice : Math.max(0, p);
    return safePrice * quantity;
  }, [priceStr, quantity, paymentMethod, selectedType.defaultPrice]);

  return (
    <div className="space-y-6">
      {/* Top 2-Column Split: Ticket Emitter + VIP Pass Digital Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Emitter Form */}
        <section className="lg:col-span-7 bg-[#0D0F14] border border-white/10 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Ticket className="w-5 h-5 text-[#F6D365]" />
              <h2 className="font-display text-lg font-bold text-white">
                Emisión Rápida de Entradas QR
              </h2>
            </div>
            <span className="text-xs font-mono-num text-neutral-400">
              Formato GE-2026-XXXX
            </span>
          </div>

          <form onSubmit={handleIssue} className="space-y-4">
            {/* Ticket Type Selection */}
            <div>
              <span className="block text-xs font-medium text-neutral-400 mb-2">
                Tipo de Entrada
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TICKET_TYPES.map((type) => {
                  const active = selectedTypeId === type.id;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => handleSelectType(type.id)}
                      className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'bg-[#D4AF37]/15 border-[#F6D365] text-white'
                          : 'bg-[#141720] border-white/10 text-neutral-300 hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {type.name}
                        </div>
                        {type.includesDrinkName && (
                          <div className="text-[11px] text-[#00E5FF]">
                            Incluye 1× {type.includesDrinkName} en barra
                          </div>
                        )}
                      </div>
                      <span className="font-mono-num text-sm font-bold text-[#F6D365] shrink-0">
                        {formatPEN(type.defaultPrice)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity (1-10) & Editable Unit Price */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-neutral-400 mb-2">
                  Cantidad en Lote (1 a 10)
                </span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setQuantity(num)}
                      className={`min-h-[40px] rounded-lg font-mono-num text-xs font-bold border transition-colors ${
                        quantity === num
                          ? 'bg-[#00A8FF] text-[#050507] border-[#00E5FF]'
                          : 'bg-[#141720] text-neutral-300 border-white/10 hover:border-white/30'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="ticket-custom-price"
                  className="block text-xs font-medium text-neutral-400 mb-2"
                >
                  Precio unitario editable (S/)
                </label>
                <input
                  id="ticket-custom-price"
                  type="number"
                  min="0"
                  step="0.5"
                  disabled={paymentMethod === 'CORTESÍA'}
                  value={paymentMethod === 'CORTESÍA' ? '0.00' : priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 font-mono-num text-base font-bold text-[#F6D365] focus:border-[#00E5FF] outline-none disabled:opacity-50"
                />
              </div>
            </div>

            {/* Optional Attendee Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="ticket-attendee-name"
                  className="block text-xs font-medium text-neutral-400 mb-1.5"
                >
                  Nombre del asistente (opcional)
                </label>
                <input
                  id="ticket-attendee-name"
                  type="text"
                  placeholder="Ej. Carlos Mendoza"
                  value={attendeeName}
                  onChange={(e) => setAttendeeName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 text-sm text-white focus:border-[#00E5FF] outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="ticket-attendee-note"
                  className="block text-xs font-medium text-neutral-400 mb-1.5"
                >
                  Teléfono o nota (opcional)
                </label>
                <input
                  id="ticket-attendee-note"
                  type="text"
                  placeholder="Ej. 999 888 777 · Lista DJ"
                  value={attendeeNote}
                  onChange={(e) => setAttendeeNote(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 text-sm text-white focus:border-[#00E5FF] outline-none"
                />
              </div>
            </div>

            {/* Cashier & Payment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-neutral-400 mb-1.5">
                  Responsable de Caja
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {CASHIERS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onChangeCashier(c)}
                      className={`min-h-[42px] px-2 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap ${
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

              <div>
                <span className="block text-xs font-medium text-neutral-400 mb-1.5">
                  Medio de Pago
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {TICKET_PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentMethod(pm)}
                      className={`min-h-[42px] px-2 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap ${
                        paymentMethod === pm
                          ? pm === 'YAPE / PLIN'
                            ? 'bg-[#00A8FF] text-[#050507] border-[#00E5FF]'
                            : 'bg-[#F6D365] text-[#050507] border-[#F6D365]'
                          : 'bg-[#141720] text-neutral-300 border-white/10'
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {issueError && (
              <p className="text-xs font-medium text-red-400">{issueError}</p>
            )}
            {issueSuccess && (
              <p className="text-xs font-medium text-emerald-400">
                {issueSuccess}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F6D365] text-[#050507] font-display font-bold text-base flex items-center justify-center gap-2 hover:brightness-110 transition-all"
            >
              <QrCode className="w-5 h-5" />
              <span>
                Emitir {quantity === 1 ? '1 Entrada' : `${quantity} Entradas`} ·{' '}
                {formatPEN(batchTotal)}
              </span>
            </button>
          </form>
        </section>

        {/* VIP Pass Digital Preview & PNG Download */}
        <section
          className="lg:col-span-5 bg-[#0D0F14] border border-[#D4AF37]/40 rounded-xl p-5 space-y-4"
          aria-label="Vista previa del Pase VIP Digital"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold text-white">
              Pase VIP Digital
            </h2>
            {previewTicket && (
              <span className="font-mono-num text-xs font-bold text-[#00E5FF]">
                {previewTicket.code}
              </span>
            )}
          </div>

          {!previewTicket ? (
            <div className="py-16 text-center space-y-2">
              <QrCode className="w-10 h-10 text-neutral-600 mx-auto" />
              <p className="text-sm text-neutral-300 font-medium">
                Sin pase seleccionado
              </p>
              <p className="text-xs text-neutral-500">
                Emite una entrada o selecciona cualquiera de la lista para ver y descargar su Pase VIP PNG.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Vertical VIP Pass Visual Preview */}
              <div className="mx-auto max-w-[320px] rounded-2xl bg-[#050507] border-2 border-[#D4AF37]/70 p-5 text-center space-y-3.5">
                <div className="text-[11px] font-mono-num font-semibold text-[#00E5FF] tracking-wider">
                  PASE VIP DIGITAL · ACCESO OFICIAL
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <GoldenLogo size={46} />
                  <div className="font-display text-xl font-extrabold text-[#F6D365] tracking-tight">
                    GOLDEN ENERGY
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    {previewTicket.eventName}
                  </div>
                </div>

                <div className="py-2 px-3 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-sm font-display font-bold text-[#F6D365]">
                  {previewTicket.typeName}
                </div>

                <div className="inline-block p-2.5 bg-white rounded-xl border-2 border-[#00A8FF]">
                  <canvas
                    ref={qrCanvasRef}
                    data-testid="vip-qr-canvas"
                    className="block w-[176px] h-[176px]"
                  />
                </div>

                <div
                  data-testid="vip-preview-code"
                  className="font-mono-num text-xl font-bold text-[#00E5FF]"
                >
                  {previewTicket.code}
                </div>

                <div className="border-t border-white/10 pt-3 flex items-center justify-between text-left text-xs">
                  <div>
                    <div className="text-neutral-500">Asistente</div>
                    <div className="font-semibold text-white">
                      {previewTicket.attendeeName}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-neutral-500">Valor</div>
                    <div className="font-mono-num font-bold text-[#F6D365]">
                      {previewTicket.price === 0
                        ? 'CORTESÍA'
                        : formatPEN(previewTicket.price)}
                    </div>
                  </div>
                </div>

                {previewTicket.includesDrinkName && (
                  <div className="text-xs font-medium text-[#00E5FF] flex items-center justify-center gap-1.5">
                    <Wine className="w-3.5 h-3.5" />
                    <span>Incluye en barra: 1× {previewTicket.includesDrinkName}</span>
                  </div>
                )}
              </div>

              {/* Download PNG & Copy Text Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDownloadPng(previewTicket)}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#00A8FF] text-[#050507] font-bold text-sm flex items-center justify-center gap-2 hover:brightness-110 transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyTicket(previewTicket)}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#141720] border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 hover:border-white/30 transition-colors"
                >
                  {copiedTicket ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>Datos Copiados</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copiar Datos</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Issued Tickets Searchable & Filterable List */}
      <section className="bg-[#0D0F14] border border-white/10 rounded-xl overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Entradas Emitidas ({tickets.length})
            </h2>
            <p className="text-xs text-neutral-400">
              Busca por código, asistente o tipo y reabre cualquier Pase VIP
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Buscar entradas emitidas"
                placeholder="Buscar código o nombre..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#050507] border border-white/15 text-sm text-white focus:border-[#00E5FF] outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#050507] border border-white/10 rounded-lg">
              {(['ALL', 'PENDIENTE', 'INGRESADO'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#D4AF37] text-[#050507]'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {st === 'ALL'
                    ? 'Todas'
                    : st === 'PENDIENTE'
                    ? 'Pendientes'
                    : 'Ingresadas'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredTickets.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-400">
            {tickets.length === 0
              ? 'Todavía no se han emitido entradas QR. Usa el formulario superior para crear la primera.'
              : 'No hay entradas que coincidan con tu búsqueda o filtro.'}
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {filteredTickets.map((t) => (
              <div
                key={t.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono-num text-sm font-bold text-[#00E5FF]">
                      {t.code}
                    </span>
                    <span className="text-sm font-bold text-white truncate">
                      {t.attendeeName}
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        t.status === 'INGRESADO'
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      · {t.status}
                    </span>
                  </div>
                  <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-2">
                    <span>{t.typeName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num text-[#F6D365]">
                      {t.price === 0 ? 'CORTESÍA' : formatPEN(t.price)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.cashier} / {t.paymentMethod}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTimeShort(t.issuedAt)}</span>
                    {t.attendeeNote && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-neutral-300">{t.attendeeNote}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewTicket(t)}
                    className="min-h-[40px] px-3 rounded-lg bg-[#141720] border border-white/15 hover:border-[#00E5FF] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Ver Pase</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPng(t)}
                    aria-label={`Descargar PNG de ${t.code}`}
                    className="min-h-[40px] px-3 rounded-lg bg-[#141720] border border-white/15 hover:border-[#F6D365] text-xs font-semibold text-[#F6D365] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PNG</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
