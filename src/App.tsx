import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  FileSpreadsheet,
  Package,
  QrCode,
  ScanLine,
  ShoppingBag,
} from 'lucide-react';
import { GoldenLogo } from './components/GoldenLogo';
import { InventoryTab } from './components/InventoryTab';
import { PosTab } from './components/PosTab';
import { ScannerTab } from './components/ScannerTab';
import { TicketsTab } from './components/TicketsTab';
import {
  AppTab,
  CartItem,
  Cashier,
  EventState,
  PaymentMethod,
  Product,
  SaleRecord,
  ScanValidationResult,
  TicketPaymentMethod,
  TicketRecord,
} from './types/event';
import {
  addNewProduct,
  addToCart,
  checkoutCart,
  createInitialEventState,
  exportReportsCSV,
  issueTickets,
  parseImportedDatabaseJSON,
  redeemTicketComboDrink,
  restockProduct,
  setProductStockExact,
  STORAGE_KEY,
  undoLastSale,
  updateCartQty,
  updateProductPricing,
  validateAndScanTicket,
} from './utils/eventLogic';

function loadSavedState(): EventState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialEventState();
    const parsed = parseImportedDatabaseJSON(raw);
    return parsed.state || createInitialEventState();
  } catch {
    return createInitialEventState();
  }
}

const NAV_TABS: {
  id: AppTab;
  label: string;
  mobileLabel: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'pos',
    label: 'POS Barra',
    mobileLabel: 'POS',
    description: 'Venta rápida y vuelto en caja',
    icon: ShoppingBag,
  },
  {
    id: 'inventario',
    label: 'Inventario',
    mobileLabel: 'Stock',
    description: 'Stock, costos y reposición',
    icon: Package,
  },
  {
    id: 'entradas',
    label: 'Entradas QR',
    mobileLabel: 'Entradas',
    description: 'Emisión y Pase VIP PNG',
    icon: QrCode,
  },
  {
    id: 'escaner',
    label: 'Escáner y Caja',
    mobileLabel: 'Escáner',
    description: 'Puerta QR, cierre y Excel',
    icon: ScanLine,
  },
];

export default function App() {
  const [state, setState] = useState<EventState>(() => loadSavedState());
  const stateRef = React.useRef<EventState>(state);
  const [activeTab, setActiveTab] = useState<AppTab>('pos');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = React.useRef<CartItem[]>(cart);
  const [posFeedback, setPosFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const activeNavItem = NAV_TABS.find((t) => t.id === activeTab) || NAV_TABS[0];
  const ActiveNavIcon = activeNavItem.icon;

  const commitState = useCallback((next: EventState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const commitCart = useCallback((next: CartItem[]) => {
    cartRef.current = next;
    setCart(next);
  }, []);

  useEffect(() => {
    stateRef.current = state;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsing contexts
    }
  }, [state]);

  const handleChangeCashier = useCallback(
    (cashier: Cashier) => {
      commitState({ ...stateRef.current, activeCashier: cashier });
    },
    [commitState]
  );

  const handleAddToCart = useCallback(
    (product: Product, qty: number) => {
      const res = addToCart(cartRef.current, product, qty);
      if (res.error) {
        setPosFeedback(res.error);
      } else {
        setPosFeedback(null);
      }
      commitCart(res.cart);
    },
    [commitCart]
  );

  const handleUpdateCartQty = useCallback(
    (productId: string, qty: number) => {
      const prod = stateRef.current.products.find((p) => p.id === productId);
      const maxStock = prod ? prod.stock : 0;
      const res = updateCartQty(cartRef.current, productId, qty, maxStock);
      if (res.error) setPosFeedback(res.error);
      else setPosFeedback(null);
      commitCart(res.cart);
    },
    [commitCart]
  );

  const handleClearCart = useCallback(() => {
    commitCart([]);
    setPosFeedback(null);
  }, [commitCart]);

  const handleCheckout = useCallback(
    (paymentMethod: PaymentMethod, cashReceived?: number): SaleRecord | null => {
      const current = stateRef.current;
      const res = checkoutCart(
        current,
        cartRef.current,
        current.activeCashier,
        paymentMethod,
        cashReceived
      );
      if (res.error || !res.sale) {
        setPosFeedback(res.error || 'No se pudo procesar la venta.');
        return null;
      }
      commitState(res.state);
      commitCart([]);
      setPosFeedback(null);
      return res.sale;
    },
    [commitCart, commitState]
  );

  const handleRestock = useCallback(
    (productId: string, delta: number) => {
      const current = stateRef.current;
      const res = restockProduct(current, productId, delta, current.activeCashier);
      commitState(res.state);
    },
    [commitState]
  );

  const handleSetExactStock = useCallback(
    (productId: string, exactStock: number) => {
      const current = stateRef.current;
      const res = setProductStockExact(
        current,
        productId,
        exactStock,
        current.activeCashier
      );
      commitState(res.state);
    },
    [commitState]
  );

  const handleUpdatePricing = useCallback(
    (productId: string, unitCost: number, salePrice: number) => {
      commitState(
        updateProductPricing(stateRef.current, productId, unitCost, salePrice)
      );
    },
    [commitState]
  );

  const handleAddProduct = useCallback(
    (input: {
      name: string;
      category: string;
      stock: number;
      unitCost: number;
      salePrice: number;
    }): string | null => {
      const current = stateRef.current;
      const res = addNewProduct(current, input, current.activeCashier);
      if (res.error) {
        return res.error;
      }
      commitState(res.state);
      return null;
    },
    [commitState]
  );

  const handleUndoLastSale = useCallback((): string | null => {
    const current = stateRef.current;
    const res = undoLastSale(current, current.activeCashier);
    if (res.error) {
      return res.error;
    }
    commitState(res.state);
    return null;
  }, [commitState]);

  const handleIssueTickets = useCallback(
    (params: {
      typeId: string;
      quantity: number;
      customPrice?: number;
      attendeeName?: string;
      attendeeNote?: string;
      cashier: Cashier;
      paymentMethod: TicketPaymentMethod;
    }): { created: TicketRecord[]; error?: string } => {
      const res = issueTickets(stateRef.current, params);
      if (!res.error) {
        commitState(res.state);
      }
      return { created: res.created, error: res.error };
    },
    [commitState]
  );

  const handleValidateCode = useCallback(
    (rawCode: string): ScanValidationResult => {
      const current = stateRef.current;
      const res = validateAndScanTicket(current, rawCode, current.activeCashier);
      commitState(res.state);
      return res.result;
    },
    [commitState]
  );

  const handleRedeemComboDrink = useCallback(
    (ticketId: string): string | null => {
      const current = stateRef.current;
      const res = redeemTicketComboDrink(
        current,
        ticketId,
        current.activeCashier
      );
      if (res.error) {
        return res.error;
      }
      commitState(res.state);
      return null;
    },
    [commitState]
  );

  const handleImportJson = useCallback(
    (rawJson: string): string | null => {
      const parsed = parseImportedDatabaseJSON(rawJson);
      if (parsed.error || !parsed.state) {
        return parsed.error || 'Error al importar JSON.';
      }
      commitState(parsed.state);
      commitCart([]);
      return null;
    },
    [commitCart, commitState]
  );

  const handleResetEvent = useCallback(() => {
    const fresh = createInitialEventState();
    commitState(fresh);
    commitCart([]);
    setPosFeedback(null);
  }, [commitCart, commitState]);

  const handleQuickExportCsv = useCallback(() => {
    const csv = exportReportsCSV(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Golden-Energy-Reporte-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [state]);

  return (
    <div className="min-h-screen bg-[#050507] text-[#F4F4F6] flex flex-col">
      {/* Top Bar: 3-zone single-row contract with dropdown window navigator */}
      <header className="md:sticky md:top-0 z-30 bg-[#050507]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('pos');
              setMenuOpen(false);
            }}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 text-left"
          >
            <GoldenLogo size={32} />
            <span className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-[#F6D365]">
              GOLDEN ENERGY
            </span>
          </button>

          {/* Zone 2: Dropdown Navigation Menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Menú de ventanas"
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                menuOpen
                  ? 'bg-[#141720] border-[#00E5FF] text-[#00E5FF]'
                  : 'bg-[#0D0F14] border-white/15 hover:border-[#00A8FF]/70 text-white'
              }`}
            >
              <ActiveNavIcon className="w-4 h-4 text-[#00E5FF] shrink-0" />
              <span>{activeNavItem.label}</span>
              <ChevronDown
                className={`w-4 h-4 text-neutral-400 transition-transform duration-150 ${
                  menuOpen ? 'rotate-180 text-[#00E5FF]' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Seleccionar ventana"
                className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 mt-2 w-72 rounded-2xl bg-[#0D0F14] border border-white/15 shadow-2xl shadow-black/80 p-2 space-y-1 z-50"
              >
                <div className="px-3 py-1.5 text-[11px] font-medium text-neutral-400 border-b border-white/10 mb-1">
                  Cambiar de ventana
                </div>
                {NAV_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setMenuOpen(false);
                      }}
                      className={`w-full min-h-[52px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors ${
                        active
                          ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/50 text-white'
                          : 'border border-transparent hover:bg-white/5 text-neutral-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#D4AF37] text-[#050507]'
                              : 'bg-[#141720] text-[#00E5FF]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold leading-tight truncate">
                            {tab.label}
                          </div>
                          <div className="text-[11px] text-neutral-400 truncate mt-0.5">
                            {tab.description}
                          </div>
                        </div>
                      </div>
                      {active && (
                        <Check className="w-4 h-4 text-[#F6D365] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Zone 3: Single Primary Header Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleQuickExportCsv}
              className="min-h-[40px] px-2.5 sm:px-3.5 py-2 rounded-lg bg-[#141720] border border-[#D4AF37]/40 hover:border-[#F6D365] text-xs font-semibold text-[#F6D365] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Exportar </span>Excel
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10">
        {activeTab === 'pos' && (
          <PosTab
            products={state.products}
            activeCashier={state.activeCashier}
            onChangeCashier={handleChangeCashier}
            cart={cart}
            onAddProduct={handleAddToCart}
            onUpdateCartQty={handleUpdateCartQty}
            onClearCart={handleClearCart}
            onCheckout={handleCheckout}
            feedbackMsg={posFeedback}
            onDismissFeedback={() => setPosFeedback(null)}
          />
        )}

        {activeTab === 'inventario' && (
          <InventoryTab
            products={state.products}
            sales={state.sales}
            movements={state.movements}
            activeCashier={state.activeCashier}
            onRestock={handleRestock}
            onSetExactStock={handleSetExactStock}
            onUpdatePricing={handleUpdatePricing}
            onAddProduct={handleAddProduct}
            onUndoLastSale={handleUndoLastSale}
          />
        )}

        {activeTab === 'entradas' && (
          <TicketsTab
            tickets={state.tickets}
            activeCashier={state.activeCashier}
            onChangeCashier={handleChangeCashier}
            onIssueTickets={handleIssueTickets}
          />
        )}

        {activeTab === 'escaner' && (
          <ScannerTab
            state={state}
            activeCashier={state.activeCashier}
            onChangeCashier={handleChangeCashier}
            onValidateCode={handleValidateCode}
            onRedeemComboDrink={handleRedeemComboDrink}
            onImportJson={handleImportJson}
            onResetEvent={handleResetEvent}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar (<= 8% viewport height) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0D0F14]/95 backdrop-blur-md border-t border-white/15 grid grid-cols-4 items-center"
      >
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-[#00E5FF]' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                {tab.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
