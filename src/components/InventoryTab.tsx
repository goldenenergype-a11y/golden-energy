import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  History,
  PackagePlus,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  Cashier,
  InventoryMovement,
  Product,
  SaleRecord,
} from '../types/event';
import {
  computeInventoryValuation,
  formatPEN,
  formatTimeShort,
} from '../utils/eventLogic';

interface InventoryTabProps {
  products: Product[];
  sales: SaleRecord[];
  movements: InventoryMovement[];
  activeCashier: Cashier;
  onRestock: (productId: string, delta: number) => void;
  onSetExactStock: (productId: string, exactStock: number) => void;
  onUpdatePricing: (productId: string, unitCost: number, salePrice: number) => void;
  onAddProduct: (input: {
    name: string;
    category: string;
    stock: number;
    unitCost: number;
    salePrice: number;
  }) => string | null;
  onUndoLastSale: () => string | null;
}

export const InventoryTab: React.FC<InventoryTabProps> = ({
  products,
  sales,
  movements,
  onRestock,
  onSetExactStock,
  onUpdatePricing,
  onAddProduct,
  onUndoLastSale,
}) => {
  const valuation = useMemo(
    () => computeInventoryValuation(products),
    [products]
  );

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Bebida Alcohólica');
  const [newStock, setNewStock] = useState('12');
  const [newCost, setNewCost] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [undoMsg, setUndoMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStock, setEditStock] = useState('');
  const [editCost, setEditCost] = useState('');
  const [editPrice, setEditPrice] = useState('');

  const hasActiveSale = sales.some((s) => !s.reverted);

  const startEditing = (p: Product) => {
    setEditingId(p.id);
    setEditStock(String(p.stock));
    setEditCost(String(p.unitCost));
    setEditPrice(String(p.salePrice));
  };

  const saveEdit = (p: Product) => {
    const s = parseInt(editStock, 10);
    const c = parseFloat(editCost);
    const pr = parseFloat(editPrice);
    if (!Number.isNaN(s) && s >= 0 && s !== p.stock) {
      onSetExactStock(p.id, s);
    }
    if (!Number.isNaN(c) && !Number.isNaN(pr) && c >= 0 && pr >= 0) {
      onUpdatePricing(p.id, c, pr);
    }
    setEditingId(null);
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onAddProduct({
      name: newName,
      category: newCategory,
      stock: Number(newStock),
      unitCost: Number(newCost),
      salePrice: Number(newPrice),
    });
    if (err) {
      setFormMsg(err);
      return;
    }
    setFormMsg(`Producto "${newName.trim()}" agregado al inventario y al POS.`);
    setNewName('');
    setNewStock('12');
    setNewCost('');
    setNewPrice('');
  };

  const handleUndo = () => {
    const err = onUndoLastSale();
    if (err) {
      setUndoMsg(err);
    } else {
      setUndoMsg('Última venta anulada: dinero revertido y stock devuelto.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Valuation Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0D0F14] border border-white/10 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-400">
            Inversión Total en Costo
          </div>
          <div
            data-testid="inv-total-cost"
            className="font-mono-num text-2xl sm:text-3xl font-bold text-white mt-1.5"
          >
            {formatPEN(valuation.totalCost)}
          </div>
          <div className="text-xs text-neutral-500 mt-1 tabular-nums">
            {valuation.totalUnits} unidades totales en stock
          </div>
        </div>

        <div className="bg-[#0D0F14] border border-white/10 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-400">
            Valor Total de Venta
          </div>
          <div
            data-testid="inv-total-retail"
            className="font-mono-num text-2xl sm:text-3xl font-bold text-[#F6D365] mt-1.5"
          >
            {formatPEN(valuation.totalRetail)}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            Ingreso proyectado al 100% de venta
          </div>
        </div>

        <div className="bg-[#0D0F14] border border-[#00A8FF]/30 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-400">
            Ganancia Potencial Estimada
          </div>
          <div
            data-testid="inv-potential-profit"
            className="font-mono-num text-2xl sm:text-3xl font-bold text-[#00E5FF] mt-1.5"
          >
            {formatPEN(valuation.potentialProfit)}
          </div>
          <div className="text-xs text-neutral-400 mt-1 tabular-nums">
            {valuation.lowStockCount > 0
              ? `${valuation.lowStockCount} productos con alerta de stock (≤ 3)`
              : 'Todos los productos con stock óptimo'}
          </div>
        </div>
      </div>

      {/* Product Stock Table / List */}
      <section className="bg-[#0D0F14] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Control de Stock en Tiempo Real
            </h2>
            <p className="text-xs text-neutral-400">
              Alerta roja automática cuando quedan 3 unidades o menos
            </p>
          </div>
          <span className="text-xs font-mono-num text-neutral-400">
            {products.length} productos activos
          </span>
        </div>

        <div className="divide-y divide-white/10">
          {products.map((p) => {
            const isOut = p.stock === 0;
            const isLow = p.stock > 0 && p.stock <= 3;
            const baseline = Math.max(p.initialStock, p.stock, 12);
            const pct = Math.min(100, Math.round((p.stock / baseline) * 100));
            const isEditing = editingId === p.id;

            return (
              <div
                key={p.id}
                className={`p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                  isOut || isLow ? 'bg-red-950/20' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="font-display text-base font-bold text-white">
                      {p.name}
                    </h3>
                    <span className="text-xs text-neutral-400">
                      · {p.category}
                    </span>
                    {(isOut || isLow) && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>
                          {isOut ? 'AGOTADO' : 'STOCK CRÍTICO (≤ 3)'}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Stock progress bar + tabular figures */}
                  <div className="flex items-center gap-3 max-w-md">
                    <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isOut || isLow
                            ? 'bg-red-500'
                            : pct <= 45
                            ? 'bg-[#D4AF37]'
                            : 'bg-[#00A8FF]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span
                      className={`font-mono-num text-sm font-bold min-w-[68px] ${
                        isOut || isLow ? 'text-red-400' : 'text-white'
                      }`}
                    >
                      {p.stock} u.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-400 font-mono-num">
                    <span>Costo: {formatPEN(p.unitCost)}</span>
                    <span>Venta: {formatPEN(p.salePrice)}</span>
                    <span className="text-[#F6D365]">
                      Margen: {formatPEN(p.salePrice - p.unitCost)} / u.
                    </span>
                  </div>
                </div>

                {/* Actions: Quick Restock + Manual Edit */}
                {isEditing ? (
                  <div className="flex flex-wrap items-end gap-2 bg-[#050507] p-3 rounded-xl border border-white/15">
                    <label className="text-xs text-neutral-400 flex flex-col gap-1">
                      Stock
                      <input
                        type="number"
                        min="0"
                        value={editStock}
                        onChange={(e) => setEditStock(e.target.value)}
                        className="w-20 min-h-[38px] px-2 rounded bg-[#0D0F14] border border-white/15 font-mono-num text-sm text-white"
                      />
                    </label>
                    <label className="text-xs text-neutral-400 flex flex-col gap-1">
                      Costo (S/)
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={editCost}
                        onChange={(e) => setEditCost(e.target.value)}
                        className="w-24 min-h-[38px] px-2 rounded bg-[#0D0F14] border border-white/15 font-mono-num text-sm text-white"
                      />
                    </label>
                    <label className="text-xs text-neutral-400 flex flex-col gap-1">
                      Venta (S/)
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        className="w-24 min-h-[38px] px-2 rounded bg-[#0D0F14] border border-white/15 font-mono-num text-sm text-white"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => saveEdit(p)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#D4AF37] text-[#050507] text-xs font-bold flex items-center gap-1"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Guardar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#141720] text-neutral-300 text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestock(p.id, 1)}
                      aria-label={`Reponer 1 unidad de ${p.name}`}
                      className="min-h-[42px] px-3.5 rounded-lg bg-[#141720] border border-white/10 hover:border-[#00E5FF] font-mono-num text-xs font-bold text-white transition-colors"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => onRestock(p.id, 6)}
                      aria-label={`Reponer 6 unidades de ${p.name}`}
                      className="min-h-[42px] px-3.5 rounded-lg bg-[#141720] border border-white/10 hover:border-[#00E5FF] font-mono-num text-xs font-bold text-white transition-colors"
                    >
                      +6
                    </button>
                    <button
                      type="button"
                      onClick={() => onRestock(p.id, 12)}
                      aria-label={`Reponer 12 unidades de ${p.name}`}
                      className="min-h-[42px] px-3.5 rounded-lg bg-[#141720] border border-white/10 hover:border-[#D4AF37] font-mono-num text-xs font-bold text-[#F6D365] transition-colors"
                    >
                      +12
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditing(p)}
                      aria-label={`Editar ${p.name}`}
                      className="min-h-[42px] px-3.5 rounded-lg bg-[#050507] border border-white/15 hover:border-white/40 text-xs font-semibold text-neutral-200 transition-colors"
                    >
                      Ajustar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Add New Product + Sales/Movements History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add New Product Form */}
        <section className="lg:col-span-5 bg-[#0D0F14] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-[#00E5FF]" />
            <h2 className="font-display text-lg font-bold text-white">
              Agregar Nuevo Producto
            </h2>
          </div>

          <form onSubmit={handleCreateProduct} className="space-y-3">
            <div>
              <label
                htmlFor="new-prod-name"
                className="block text-xs font-medium text-neutral-400 mb-1"
              >
                Nombre del producto
              </label>
              <input
                id="new-prod-name"
                type="text"
                required
                placeholder="Ej. Red Bull, Vodka Shot, Jäger..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 text-sm text-white focus:border-[#00E5FF] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="new-prod-cat"
                  className="block text-xs font-medium text-neutral-400 mb-1"
                >
                  Categoría
                </label>
                <input
                  id="new-prod-cat"
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 text-sm text-white focus:border-[#00E5FF] outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="new-prod-stock"
                  className="block text-xs font-medium text-neutral-400 mb-1"
                >
                  Stock inicial
                </label>
                <input
                  id="new-prod-stock"
                  type="number"
                  min="0"
                  required
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 font-mono-num text-sm text-white focus:border-[#00E5FF] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="new-prod-cost"
                  className="block text-xs font-medium text-neutral-400 mb-1"
                >
                  Costo unitario (S/)
                </label>
                <input
                  id="new-prod-cost"
                  type="number"
                  min="0"
                  step="0.1"
                  required
                  placeholder="6.00"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 font-mono-num text-sm text-white focus:border-[#00E5FF] outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="new-prod-price"
                  className="block text-xs font-medium text-neutral-400 mb-1"
                >
                  Precio venta (S/)
                </label>
                <input
                  id="new-prod-price"
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  placeholder="12.00"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#050507] border border-white/15 font-mono-num text-sm text-white focus:border-[#00E5FF] outline-none"
                />
              </div>
            </div>

            {formMsg && (
              <p className="text-xs text-[#F6D365] font-medium">{formMsg}</p>
            )}

            <button
              type="submit"
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#00A8FF] text-[#050507] font-display font-bold text-sm hover:brightness-110 transition-all"
            >
              Registrar Producto
            </button>
          </form>
        </section>

        {/* Sales & Inventory Movements History */}
        <section className="lg:col-span-7 bg-[#0D0F14] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <History className="w-5 h-5 text-[#F6D365]" />
              <h2 className="font-display text-lg font-bold text-white">
                Historial de Ventas y Movimientos
              </h2>
            </div>

            <button
              type="button"
              disabled={!hasActiveSale}
              onClick={handleUndo}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-red-500/25 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Deshacer última venta</span>
            </button>
          </div>

          {undoMsg && (
            <div className="text-xs text-[#00E5FF] bg-[#00A8FF]/10 border border-[#00A8FF]/30 rounded-lg px-3 py-2">
              {undoMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Recent Bar Sales */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-neutral-400">
                Últimas Ventas de Barra ({sales.length})
              </h3>
              {sales.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4">
                  Aún no hay ventas de barra registradas.
                </p>
              ) : (
                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {sales.slice(0, 15).map((s) => (
                    <div
                      key={s.id}
                      className={`p-3 rounded-lg border text-xs ${
                        s.reverted
                          ? 'bg-[#050507] border-red-900/40 opacity-60 line-through'
                          : 'bg-[#141720] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono-num">
                        <span className="font-bold text-white">
                          {s.receiptCode}
                        </span>
                        <span className="font-bold text-[#F6D365]">
                          {formatPEN(s.total)}
                        </span>
                      </div>
                      <div className="text-neutral-300 mt-1">
                        {s.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </div>
                      <div className="text-neutral-500 mt-1 flex items-center justify-between">
                        <span>
                          {s.cashier} · {s.paymentMethod}
                        </span>
                        <span>{formatTimeShort(s.timestamp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Inventory Movements */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-neutral-400">
                Movimientos de Stock ({movements.length})
              </h3>
              {movements.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4">
                  Los descuentos por venta y reposiciones aparecerán aquí.
                </p>
              ) : (
                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {movements.slice(0, 20).map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-lg bg-[#141720] border border-white/10 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">
                          {m.productName}
                        </span>
                        <span
                          className={`font-mono-num font-bold ${
                            m.delta >= 0 ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {m.delta > 0 ? `+${m.delta}` : m.delta} (Queda: {m.stockAfter})
                        </span>
                      </div>
                      <div className="text-neutral-400 mt-1 flex items-center justify-between">
                        <span className="truncate">{m.note}</span>
                        <span className="shrink-0 ml-2">
                          {formatTimeShort(m.timestamp)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
