import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  Copy,
  Minus,
  Plus,
  Receipt,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CartItem,
  Cashier,
  PaymentMethod,
  Product,
  SaleRecord,
} from '../types/event';
import {
  buildWhatsAppSaleReceipt,
  CASHIERS,
  computeCartTotal,
  formatPEN,
  formatTimeShort,
  POS_PAYMENT_METHODS,
} from '../utils/eventLogic';
import { GoldenLogo } from './GoldenLogo';

interface PosTabProps {
  products: Product[];
  activeCashier: Cashier;
  onChangeCashier: (c: Cashier) => void;
  cart: CartItem[];
  onAddProduct: (product: Product, qty: number) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onClearCart: () => void;
  onCheckout: (
    paymentMethod: PaymentMethod,
    cashReceived?: number
  ) => SaleRecord | null;
  feedbackMsg: string | null;
  onDismissFeedback: () => void;
}

const QUICK_BILLS = [10, 20, 50, 100];

export const PosTab: React.FC<PosTabProps> = ({
  products,
  activeCashier,
  onChangeCashier,
  cart,
  onAddProduct,
  onUpdateCartQty,
  onClearCart,
  onCheckout,
  feedbackMsg,
  onDismissFeedback,
}) => {
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('YAPE / PLIN');
  const [cashInput, setCashInput] = useState<string>('');
  const [lastReceipt, setLastReceipt] = useState<SaleRecord | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const cartTotal = useMemo(() => computeCartTotal(cart), [cart]);
  const totalItemsCount = useMemo(
    () => cart.reduce((acc, i) => acc + i.quantity, 0),
    [cart]
  );

  const numericCash = parseFloat(cashInput);
  const cashValid =
    paymentMethod !== 'EFECTIVO' ||
    cashInput.trim() === '' ||
    (!Number.isNaN(numericCash) && numericCash >= cartTotal);
  const computedChange =
    paymentMethod === 'EFECTIVO' &&
    !Number.isNaN(numericCash) &&
    numericCash >= cartTotal
      ? numericCash - cartTotal
      : 0;

  const handleConfirmSale = () => {
    const received =
      paymentMethod === 'EFECTIVO' &&
      cashInput.trim() !== '' &&
      !Number.isNaN(numericCash)
        ? numericCash
        : undefined;
    const sale = onCheckout(paymentMethod, received);
    if (sale) {
      setLastReceipt(sale);
      setCashInput('');
      setCopiedReceipt(false);
    }
  };

  // Keyboard shortcuts: 1-9 add product, Enter charges when cart non-empty
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (lastReceipt) {
        if (e.key === 'Escape') {
          setLastReceipt(null);
        }
        return;
      }
      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const prod = products[idx];
        if (prod && prod.stock > 0) {
          e.preventDefault();
          onAddProduct(prod, 1);
        }
      } else if (e.key === 'Enter' && cart.length > 0 && cashValid) {
        e.preventDefault();
        handleConfirmSale();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleCopyReceipt = async () => {
    if (!lastReceipt) return;
    const text = buildWhatsAppSaleReceipt(lastReceipt);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2500);
    } catch {
      // Fallback copy
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2500);
    }
  };

  return (
    <div className="space-y-5">
      {/* Control Toolbar: Cashier & Payment Method */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#0D0F14] border border-white/10 rounded-xl p-4">
        <div>
          <span className="block text-xs font-medium text-neutral-400 mb-2">
            Responsable de Caja Activo
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Responsable de caja">
            {CASHIERS.map((c) => {
              const active = activeCashier === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChangeCashier(c)}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
                    active
                      ? 'bg-[#D4AF37] text-[#050507] border-[#F6D365]'
                      : 'bg-[#141720] text-neutral-300 border-white/10 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>{c}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-neutral-400 mb-2">
            Medio de Pago
          </span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Medio de pago">
            {POS_PAYMENT_METHODS.map((m) => {
              const active = paymentMethod === m;
              const isDigital = m === 'YAPE / PLIN';
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 border ${
                    active
                      ? isDigital
                        ? 'bg-[#00A8FF] text-[#050507] border-[#00E5FF]'
                        : 'bg-[#F6D365] text-[#050507] border-[#F6D365]'
                      : 'bg-[#141720] text-neutral-300 border-white/10 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {isDigital ? (
                    <Smartphone className="w-4 h-4 shrink-0" />
                  ) : (
                    <Banknote className="w-4 h-4 shrink-0" />
                  )}
                  <span>{m}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {feedbackMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 bg-[#1A140A] border border-[#D4AF37]/40 text-[#F6D365] rounded-xl px-4 py-3 text-sm"
        >
          <span>{feedbackMsg}</span>
          <button
            type="button"
            onClick={onDismissFeedback}
            aria-label="Cerrar aviso"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Quick Cart Jump Bar (no extra fixed sticky chrome) */}
      {cart.length > 0 && (
        <div className="lg:hidden flex items-center justify-between gap-3 bg-[#121622] border border-[#D4AF37]/60 rounded-xl px-4 py-3">
          <div className="text-xs">
            <span className="text-neutral-300 font-medium">
              Orden ({totalItemsCount} {totalItemsCount === 1 ? 'ítem' : 'ítems'}):
            </span>{' '}
            <span className="font-mono-num text-base font-bold text-[#F6D365] ml-1">
              {formatPEN(cartTotal)}
            </span>
          </div>
          <a
            href="#pos-cart-panel"
            className="min-h-[40px] px-4 py-2 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F6D365] text-[#050507] text-xs font-bold flex items-center whitespace-nowrap shrink-0"
          >
            Ir a Cobrar
          </a>
        </div>
      )}

      {/* Main Split: Fast-Tap Grid + Live Cart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Product Grid */}
        <section className="lg:col-span-7 xl:col-span-8 space-y-3" aria-label="Productos de barra">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white whitespace-nowrap">
              Catálogo Fast-Tap Barra
            </h2>
            <span className="hidden sm:inline text-xs text-neutral-400">
              Atajos: Teclas 1–9 suman · Enter cobra
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {products.map((product, index) => {
              const outOfStock = product.stock <= 0;
              const lowStock = product.stock > 0 && product.stock <= 3;
              const inCartQty =
                cart.find((c) => c.productId === product.id)?.quantity || 0;

              return (
                <div
                  key={product.id}
                  className={`flex flex-col justify-between rounded-xl border transition-colors ${
                    outOfStock
                      ? 'bg-[#090A0E] border-red-900/50 opacity-60'
                      : inCartQty > 0
                      ? 'bg-[#121622] border-[#00A8FF]/70'
                      : lowStock
                      ? 'bg-[#140B0E] border-red-500/40 hover:border-red-400/70'
                      : 'bg-[#0D0F14] border-white/10 hover:border-[#D4AF37]/50'
                  }`}
                >
                  {/* Primary +1 tap button */}
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onAddProduct(product, 1)}
                    aria-label={`Agregar 1 ${product.name} (${formatPEN(
                      product.salePrice
                    )})`}
                    className="w-full text-left p-4 flex-1 flex flex-col justify-between gap-3 rounded-t-xl disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <span className="text-xs text-neutral-400 truncate">
                        {index < 9 ? `[${index + 1}] ` : ''}
                        {product.category}
                      </span>
                      {inCartQty > 0 && (
                        <span className="font-mono-num text-xs font-bold text-[#00E5FF]">
                          ×{inCartQty}
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="font-display text-base sm:text-lg font-bold text-white leading-tight">
                        {product.name}
                      </div>
                      <div className="font-mono-num text-xl font-bold text-[#F6D365] mt-1">
                        {formatPEN(product.salePrice)}
                      </div>
                    </div>

                    <div
                      className={`text-xs font-semibold tabular-nums ${
                        outOfStock || lowStock
                          ? 'text-red-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {outOfStock
                        ? 'AGOTADO (0 disp.)'
                        : lowStock
                        ? `STOCK BAJO: ${product.stock} disp.`
                        : `Stock: ${product.stock} disp.`}
                    </div>
                  </button>

                  {/* Fast-tap +2 and +4 round buttons */}
                  <div className="grid grid-cols-2 border-t border-white/10 divide-x divide-white/10">
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => onAddProduct(product, 2)}
                      aria-label={`Sumar 2 ${product.name}`}
                      className="min-h-[44px] py-2 text-xs font-mono-num font-semibold text-neutral-200 hover:bg-white/10 hover:text-[#F6D365] disabled:opacity-30 disabled:cursor-not-allowed rounded-bl-xl transition-colors"
                    >
                      +2
                    </button>
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => onAddProduct(product, 4)}
                      aria-label={`Sumar 4 ${product.name}`}
                      className="min-h-[44px] py-2 text-xs font-mono-num font-semibold text-neutral-200 hover:bg-white/10 hover:text-[#00E5FF] disabled:opacity-30 disabled:cursor-not-allowed rounded-br-xl transition-colors"
                    >
                      +4
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Live Cart & Checkout Panel */}
        <aside
          id="pos-cart-panel"
          className="lg:col-span-5 xl:col-span-4 bg-[#0D0F14] border border-white/10 rounded-xl p-5 lg:sticky lg:top-20 space-y-4"
          aria-label="Carrito de venta actual"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#F6D365]" />
              <h2 className="font-display text-lg font-bold text-white">
                Orden Actual
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                className="text-xs font-medium text-neutral-400 hover:text-red-400 px-2 py-1 rounded transition-colors whitespace-nowrap shrink-0"
              >
                Vaciar ({totalItemsCount})
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-300">
                Carrito vacío
              </p>
              <p className="text-xs text-neutral-500">
                Toca cualquier producto o usa +2 / +4 para armar la ronda.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {cart.map((item) => {
                const prod = products.find((p) => p.id === item.productId);
                const maxStock = prod ? prod.stock : item.quantity;
                return (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2 py-2 border-b border-white/5 last:border-b-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-xs font-mono-num text-neutral-400">
                        {formatPEN(item.unitPrice)} c/u
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCartQty(item.productId, item.quantity - 1)
                        }
                        aria-label={`Quitar 1 ${item.name}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#141720] border border-white/10 text-white hover:border-white/30"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-num w-7 text-center text-sm font-bold text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= maxStock}
                        onClick={() =>
                          onUpdateCartQty(item.productId, item.quantity + 1)
                        }
                        aria-label={`Agregar 1 más ${item.name}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#141720] border border-white/10 text-white hover:border-white/30 disabled:opacity-30"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(item.productId, 0)}
                        aria-label={`Eliminar ${item.name} del carrito`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="font-mono-num text-sm font-bold text-[#F6D365] w-20 text-right shrink-0">
                      {formatPEN(item.unitPrice * item.quantity)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Cash Calculator when EFECTIVO is active */}
          {paymentMethod === 'EFECTIVO' && cart.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="pos-cash-received"
                  className="text-xs font-medium text-neutral-300"
                >
                  Efectivo recibido (S/)
                </label>
                <button
                  type="button"
                  onClick={() => setCashInput(cartTotal.toFixed(2))}
                  className="text-xs font-semibold text-[#00E5FF] hover:underline"
                >
                  Monto exacto
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {QUICK_BILLS.map((bill) => (
                  <button
                    key={bill}
                    type="button"
                    onClick={() => setCashInput(String(bill))}
                    className={`min-h-[40px] rounded-lg font-mono-num text-xs font-bold border transition-colors ${
                      numericCash === bill
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F6D365]'
                        : 'bg-[#141720] border-white/10 text-neutral-200 hover:border-white/30'
                    }`}
                  >
                    S/ {bill}
                  </button>
                ))}
              </div>
              <input
                id="pos-cash-received"
                type="number"
                min="0"
                step="0.5"
                placeholder={`Mínimo ${formatPEN(cartTotal)}`}
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 font-mono-num text-sm text-white focus:border-[#00E5FF] outline-none"
              />
              {cashInput.trim() !== '' && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-neutral-400">Vuelto a entregar:</span>
                  {cashValid ? (
                    <span className="font-mono-num font-bold text-[#00E5FF] text-base">
                      {formatPEN(computedChange)}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-red-400">
                      Monto insuficiente
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Totals & Primary CTA */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-neutral-400">
                Total a cobrar ({activeCashier})
              </span>
              <span
                data-testid="pos-cart-total"
                className="font-mono-num text-2xl font-bold text-[#F6D365]"
              >
                {formatPEN(cartTotal)}
              </span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || !cashValid}
              onClick={handleConfirmSale}
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F6D365] text-[#050507] font-display font-bold text-base flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-[0.99]"
            >
              <Receipt className="w-5 h-5" />
              <span>Cobrar Ahora · {formatPEN(cartTotal)}</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Digital Receipt Modal */}
      {lastReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#0D0F14] border border-[#D4AF37]/50 rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <GoldenLogo size={42} />
                <div>
                  <h3
                    id="receipt-modal-title"
                    className="font-display text-lg font-bold text-white"
                  >
                    Venta Confirmada
                  </h3>
                  <p className="text-xs font-mono-num text-[#00E5FF]">
                    {lastReceipt.receiptCode} · {formatTimeShort(lastReceipt.timestamp)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                aria-label="Cerrar comprobante"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#141720] text-neutral-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-neutral-300 flex items-center justify-between border-y border-white/10 py-2.5">
              <span>Responsable: <strong className="text-white">{lastReceipt.cashier}</strong></span>
              <span>Pago: <strong className="text-[#00E5FF]">{lastReceipt.paymentMethod}</strong></span>
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto">
              {lastReceipt.items.map((item) => (
                <div
                  key={item.productId}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="text-neutral-200">
                    <span className="font-mono-num font-bold text-[#F6D365]">
                      {item.quantity}×
                    </span>{' '}
                    {item.name}
                  </span>
                  <span className="font-mono-num font-semibold text-white">
                    {formatPEN(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-white/10 pt-3 space-y-1">
              <div className="flex items-center justify-between text-base font-bold">
                <span className="text-neutral-300">Total Pagado</span>
                <span className="font-mono-num text-xl text-[#F6D365]">
                  {formatPEN(lastReceipt.total)}
                </span>
              </div>
              {lastReceipt.paymentMethod === 'EFECTIVO' &&
                lastReceipt.cashReceived !== undefined && (
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span>Recibido: {formatPEN(lastReceipt.cashReceived)}</span>
                    <span className="text-[#00E5FF] font-mono-num font-semibold">
                      Vuelto: {formatPEN(lastReceipt.changeGiven || 0)}
                    </span>
                  </div>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyReceipt}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#00A8FF] text-[#050507] font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 transition-all"
              >
                {copiedReceipt ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar WhatsApp</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#141720] border border-white/15 text-white font-semibold text-sm hover:border-white/30 transition-colors"
              >
                Nueva Venta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
