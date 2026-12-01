import {
  CartItem,
  Cashier,
  CashSummary,
  EventState,
  InventoryMovement,
  InventoryValuation,
  PaymentMethod,
  Product,
  SaleItem,
  SaleRecord,
  ScanValidationResult,
  TicketPaymentMethod,
  TicketRecord,
  TicketTypeConfig,
} from '../types/event';

export const STORAGE_KEY = 'golden_energy_event_db_v1';

export const CASHIERS: Cashier[] = ['Shander', 'Romario', 'Luis', 'Lemhir'];
export const POS_PAYMENT_METHODS: PaymentMethod[] = ['YAPE / PLIN', 'EFECTIVO'];
export const TICKET_PAYMENT_METHODS: TicketPaymentMethod[] = [
  'YAPE / PLIN',
  'EFECTIVO',
  'CORTESÍA',
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-mikes',
    name: "Mike's",
    category: 'Bebida Alcohólica',
    stock: 12,
    initialStock: 12,
    unitCost: 6.5,
    salePrice: 10.0,
    shortcut: 1,
  },
  {
    id: 'prod-pilsen',
    name: 'Pilsen',
    category: 'Cerveza',
    stock: 7,
    initialStock: 7,
    unitCost: 6.0,
    salePrice: 10.0,
    shortcut: 2,
  },
  {
    id: 'prod-cocacola',
    name: 'Coca-Cola',
    category: 'Gaseosa',
    stock: 3,
    initialStock: 3,
    unitCost: 3.0,
    salePrice: 5.0,
    shortcut: 3,
  },
  {
    id: 'prod-agua',
    name: 'Agua',
    category: 'Sin Alcohol',
    stock: 2,
    initialStock: 2,
    unitCost: 1.2,
    salePrice: 3.0,
    shortcut: 4,
  },
  {
    id: 'prod-fourloko',
    name: 'Four Loko',
    category: 'Bebida Alcohólica',
    stock: 1,
    initialStock: 1,
    unitCost: 12.0,
    salePrice: 18.0,
    shortcut: 5,
  },
  {
    id: 'prod-cigarro',
    name: 'Cigarro Cajetilla',
    category: 'Tabaco',
    stock: 2,
    initialStock: 2,
    unitCost: 15.0,
    salePrice: 20.0,
    shortcut: 6,
  },
  {
    id: 'prod-encendedor',
    name: 'Encendedor',
    category: 'Accesorios',
    stock: 1,
    initialStock: 1,
    unitCost: 1.8,
    salePrice: 3.0,
    shortcut: 7,
  },
];

export const TICKET_TYPES: TicketTypeConfig[] = [
  {
    id: 'preventa-general',
    name: 'Preventa General',
    defaultPrice: 10.0,
  },
  {
    id: 'puerta-general',
    name: 'Puerta General',
    defaultPrice: 15.0,
  },
  {
    id: 'combo-mikes',
    name: "Combo Entrada + Mike's",
    defaultPrice: 18.0,
    includesDrinkProductId: 'prod-mikes',
    includesDrinkName: "Mike's",
  },
  {
    id: 'combo-fourloko',
    name: 'Combo Entrada + Four Loko',
    defaultPrice: 25.0,
    includesDrinkProductId: 'prod-fourloko',
    includesDrinkName: 'Four Loko',
  },
  {
    id: 'cortesia-vip',
    name: 'Cortesía / VIP',
    defaultPrice: 0.0,
    isCourtesy: true,
  },
];

export function createInitialEventState(): EventState {
  return {
    version: 1,
    eventName: 'GOLDEN ENERGY — RAVE EDITION',
    eventDateLabel: 'Sábado Nocturno · Lima, Perú',
    activeCashier: 'Shander',
    products: INITIAL_PRODUCTS.map((p) => ({ ...p })),
    sales: [],
    movements: [],
    tickets: [],
  };
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatPEN(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `S/ ${safe.toFixed(2)}`;
}

export function formatTimeShort(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('es-PE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function computeInventoryValuation(products: Product[]): InventoryValuation {
  let totalCost = 0;
  let totalRetail = 0;
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const p of products) {
    const stock = Math.max(0, p.stock);
    totalCost += stock * p.unitCost;
    totalRetail += stock * p.salePrice;
    totalUnits += stock;
    if (stock === 0) {
      outOfStockCount += 1;
      lowStockCount += 1;
    } else if (stock <= 3) {
      lowStockCount += 1;
    }
  }

  return {
    totalCost: roundMoney(totalCost),
    totalRetail: roundMoney(totalRetail),
    potentialProfit: roundMoney(totalRetail - totalCost),
    totalUnits,
    lowStockCount,
    outOfStockCount,
  };
}

export function addToCart(
  cart: CartItem[],
  product: Product,
  qtyToAdd = 1
): { cart: CartItem[]; error?: string } {
  if (product.stock <= 0) {
    return { cart, error: `${product.name} está agotado (stock 0).` };
  }
  const existing = cart.find((c) => c.productId === product.id);
  const currentQty = existing ? existing.quantity : 0;
  const targetQty = currentQty + qtyToAdd;

  if (targetQty > product.stock) {
    const remaining = product.stock - currentQty;
    if (remaining <= 0) {
      return {
        cart,
        error: `Stock máximo alcanzado para ${product.name} (${product.stock} disp.).`,
      };
    }
    // Clamp to max available stock when adding +2/+4 so fast tap still helps
    const clampedCart = existing
      ? cart.map((c) =>
          c.productId === product.id ? { ...c, quantity: product.stock } : c
        )
      : [
          ...cart,
          {
            productId: product.id,
            name: product.name,
            unitPrice: product.salePrice,
            unitCost: product.unitCost,
            quantity: product.stock,
          },
        ];
    return {
      cart: clampedCart,
      error: `Solo quedaban ${product.stock} unidades de ${product.name}. Se ajustó al máximo disponible.`,
    };
  }

  if (existing) {
    return {
      cart: cart.map((c) =>
        c.productId === product.id ? { ...c, quantity: targetQty } : c
      ),
    };
  }

  return {
    cart: [
      ...cart,
      {
        productId: product.id,
        name: product.name,
        unitPrice: product.salePrice,
        unitCost: product.unitCost,
        quantity: qtyToAdd,
      },
    ],
  };
}

export function updateCartQty(
  cart: CartItem[],
  productId: string,
  newQty: number,
  maxStock: number
): { cart: CartItem[]; error?: string } {
  if (newQty <= 0) {
    return { cart: cart.filter((c) => c.productId !== productId) };
  }
  if (newQty > maxStock) {
    return {
      cart: cart.map((c) =>
        c.productId === productId ? { ...c, quantity: maxStock } : c
      ),
      error: `Stock máximo disponible: ${maxStock}`,
    };
  }
  return {
    cart: cart.map((c) =>
      c.productId === productId ? { ...c, quantity: newQty } : c
    ),
  };
}

export function computeCartTotal(cart: CartItem[]): number {
  return roundMoney(
    cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  );
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function checkoutCart(
  state: EventState,
  cart: CartItem[],
  cashier: Cashier,
  paymentMethod: PaymentMethod,
  cashReceived?: number,
  nowIso = new Date().toISOString()
): { state: EventState; sale?: SaleRecord; error?: string } {
  if (cart.length === 0) {
    return { state, error: 'El carrito está vacío.' };
  }

  // Validate stock for every item
  for (const item of cart) {
    const prod = state.products.find((p) => p.id === item.productId);
    if (!prod) {
      return { state, error: `Producto no encontrado: ${item.name}` };
    }
    if (prod.stock < item.quantity) {
      return {
        state,
        error: `Stock insuficiente de ${prod.name}. Disponible: ${prod.stock}`,
      };
    }
  }

  const total = computeCartTotal(cart);
  if (
    paymentMethod === 'EFECTIVO' &&
    cashReceived !== undefined &&
    cashReceived > 0 &&
    cashReceived < total
  ) {
    return {
      state,
      error: `El monto recibido (${formatPEN(cashReceived)}) es menor al total (${formatPEN(total)}).`,
    };
  }

  const receiptNum = (state.sales.length + 1).toString().padStart(4, '0');
  const receiptCode = `GE-POS-${receiptNum}`;

  const saleItems: SaleItem[] = cart.map((item) => ({
    productId: item.productId,
    name: item.name,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    unitCost: item.unitCost,
    subtotal: roundMoney(item.unitPrice * item.quantity),
  }));

  const totalCost = roundMoney(
    cart.reduce((sum, item) => sum + item.unitCost * item.quantity, 0)
  );

  const effectiveCashReceived =
    paymentMethod === 'EFECTIVO'
      ? cashReceived && cashReceived >= total
        ? roundMoney(cashReceived)
        : total
      : undefined;

  const changeGiven =
    paymentMethod === 'EFECTIVO' && effectiveCashReceived !== undefined
      ? roundMoney(effectiveCashReceived - total)
      : undefined;

  const sale: SaleRecord = {
    id: makeId('sale'),
    receiptCode,
    timestamp: nowIso,
    cashier,
    paymentMethod,
    items: saleItems,
    total,
    totalCost,
    cashReceived: effectiveCashReceived,
    changeGiven,
    reverted: false,
  };

  const newMovements: InventoryMovement[] = [];
  const nextProducts = state.products.map((p) => {
    const cartItem = cart.find((c) => c.productId === p.id);
    if (!cartItem) return p;
    const nextStock = p.stock - cartItem.quantity;
    newMovements.push({
      id: makeId('mov'),
      timestamp: nowIso,
      productId: p.id,
      productName: p.name,
      type: 'VENTA',
      delta: -cartItem.quantity,
      stockAfter: nextStock,
      cashier,
      note: `Venta ${receiptCode} (${paymentMethod})`,
    });
    return { ...p, stock: nextStock };
  });

  return {
    state: {
      ...state,
      products: nextProducts,
      sales: [sale, ...state.sales],
      movements: [...newMovements, ...state.movements],
    },
    sale,
  };
}

export function undoLastSale(
  state: EventState,
  cashier: Cashier,
  nowIso = new Date().toISOString()
): { state: EventState; revertedSale?: SaleRecord; error?: string } {
  const target = state.sales.find((s) => !s.reverted);
  if (!target) {
    return { state, error: 'No hay ventas activas para deshacer.' };
  }

  const reversalMovements: InventoryMovement[] = [];
  const nextProducts = state.products.map((p) => {
    const item = target.items.find((i) => i.productId === p.id);
    if (!item) return p;
    const nextStock = p.stock + item.quantity;
    reversalMovements.push({
      id: makeId('mov'),
      timestamp: nowIso,
      productId: p.id,
      productName: p.name,
      type: 'REVERSION',
      delta: item.quantity,
      stockAfter: nextStock,
      cashier,
      note: `Anulación de ${target.receiptCode}`,
    });
    return { ...p, stock: nextStock };
  });

  const nextSales = state.sales.map((s) =>
    s.id === target.id
      ? { ...s, reverted: true, revertedAt: nowIso }
      : s
  );

  return {
    state: {
      ...state,
      products: nextProducts,
      sales: nextSales,
      movements: [...reversalMovements, ...state.movements],
    },
    revertedSale: target,
  };
}

export function restockProduct(
  state: EventState,
  productId: string,
  delta: number,
  cashier: Cashier,
  note?: string,
  nowIso = new Date().toISOString()
): { state: EventState; error?: string } {
  if (delta === 0) return { state };
  const product = state.products.find((p) => p.id === productId);
  if (!product) {
    return { state, error: 'Producto no encontrado.' };
  }
  const nextStock = Math.max(0, product.stock + delta);
  const actualDelta = nextStock - product.stock;
  if (actualDelta === 0) return { state };

  const movement: InventoryMovement = {
    id: makeId('mov'),
    timestamp: nowIso,
    productId: product.id,
    productName: product.name,
    type: actualDelta > 0 ? 'REPOSICION' : 'AJUSTE',
    delta: actualDelta,
    stockAfter: nextStock,
    cashier,
    note:
      note ||
      (actualDelta > 0
        ? `Reposición rápida (+${actualDelta})`
        : `Ajuste manual (${actualDelta})`),
  };

  return {
    state: {
      ...state,
      products: state.products.map((p) =>
        p.id === productId ? { ...p, stock: nextStock } : p
      ),
      movements: [movement, ...state.movements],
    },
  };
}

export function setProductStockExact(
  state: EventState,
  productId: string,
  exactStock: number,
  cashier: Cashier,
  nowIso = new Date().toISOString()
): { state: EventState; error?: string } {
  const safeStock = Math.max(0, Math.floor(exactStock));
  const product = state.products.find((p) => p.id === productId);
  if (!product) return { state, error: 'Producto no encontrado.' };
  return restockProduct(
    state,
    productId,
    safeStock - product.stock,
    cashier,
    `Ajuste exacto a ${safeStock} u.`,
    nowIso
  );
}

export function updateProductPricing(
  state: EventState,
  productId: string,
  unitCost: number,
  salePrice: number
): EventState {
  return {
    ...state,
    products: state.products.map((p) =>
      p.id === productId
        ? {
            ...p,
            unitCost: roundMoney(Math.max(0, unitCost)),
            salePrice: roundMoney(Math.max(0, salePrice)),
          }
        : p
    ),
  };
}

export function addNewProduct(
  state: EventState,
  input: {
    name: string;
    category: string;
    stock: number;
    unitCost: number;
    salePrice: number;
  },
  cashier: Cashier,
  nowIso = new Date().toISOString()
): { state: EventState; product?: Product; error?: string } {
  const name = input.name.trim();
  const category = input.category.trim() || 'Barra';
  if (!name) {
    return { state, error: 'Ingresa el nombre del producto.' };
  }
  if (input.stock < 0 || !Number.isFinite(input.stock)) {
    return { state, error: 'El stock inicial debe ser 0 o mayor.' };
  }
  if (input.unitCost < 0 || input.salePrice < 0) {
    return { state, error: 'Los precios no pueden ser negativos.' };
  }

  const nextShortcut =
    state.products.length < 9 ? state.products.length + 1 : undefined;

  const newProduct: Product = {
    id: makeId('prod'),
    name,
    category,
    stock: Math.floor(input.stock),
    initialStock: Math.floor(input.stock),
    unitCost: roundMoney(input.unitCost),
    salePrice: roundMoney(input.salePrice),
    shortcut: nextShortcut,
  };

  const movement: InventoryMovement = {
    id: makeId('mov'),
    timestamp: nowIso,
    productId: newProduct.id,
    productName: newProduct.name,
    type: 'ALTA',
    delta: newProduct.stock,
    stockAfter: newProduct.stock,
    cashier,
    note: `Nuevo producto registrado (${formatPEN(newProduct.salePrice)})`,
  };

  return {
    state: {
      ...state,
      products: [...state.products, newProduct],
      movements: [movement, ...state.movements],
    },
    product: newProduct,
  };
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateTicketCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    const candidate = `GE-2026-${suffix}`;
    if (!existingCodes.has(candidate)) {
      existingCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `GE-2026-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  existingCodes.add(fallback);
  return fallback;
}

export function issueTickets(
  state: EventState,
  params: {
    typeId: string;
    quantity: number;
    customPrice?: number;
    attendeeName?: string;
    attendeeNote?: string;
    cashier: Cashier;
    paymentMethod: TicketPaymentMethod;
  },
  nowIso = new Date().toISOString()
): { state: EventState; created: TicketRecord[]; error?: string } {
  const typeConfig = TICKET_TYPES.find((t) => t.id === params.typeId);
  if (!typeConfig) {
    return { state, created: [], error: 'Tipo de entrada inválido.' };
  }
  const qty = Math.floor(params.quantity);
  if (qty < 1 || qty > 10) {
    return {
      state,
      created: [],
      error: 'La cantidad por lote debe ser entre 1 y 10 entradas.',
    };
  }

  const price =
    params.paymentMethod === 'CORTESÍA'
      ? 0
      : roundMoney(
          Math.max(
            0,
            params.customPrice !== undefined
              ? params.customPrice
              : typeConfig.defaultPrice
          )
        );

  const existingCodes = new Set(state.tickets.map((t) => t.code));
  const created: TicketRecord[] = [];
  const baseName = params.attendeeName?.trim() || 'Invitado Golden';
  const note = params.attendeeNote?.trim() || '';

  for (let i = 0; i < qty; i++) {
    const code = generateTicketCode(existingCodes);
    const displayAttendee =
      qty > 1 && params.attendeeName?.trim()
        ? `${baseName} (${i + 1}/${qty})`
        : baseName;

    created.push({
      id: makeId('tkt'),
      code,
      eventName: state.eventName,
      typeId: typeConfig.id,
      typeName: typeConfig.name,
      price,
      attendeeName: displayAttendee,
      attendeeNote: note,
      cashier: params.cashier,
      paymentMethod: params.paymentMethod,
      issuedAt: nowIso,
      status: 'PENDIENTE',
      includesDrinkProductId: typeConfig.includesDrinkProductId,
      includesDrinkName: typeConfig.includesDrinkName,
      drinkRedeemed: false,
    });
  }

  return {
    state: {
      ...state,
      tickets: [...created.reverse(), ...state.tickets],
    },
    created: created.slice().reverse(), // preserve issuing order 1..N
  };
}

export function extractTicketCode(rawInput: string): string {
  const trimmed = rawInput.trim().toUpperCase();
  if (!trimmed) return '';
  const match = trimmed.match(/GE-2026-[A-Z0-9]{4}/);
  if (match) return match[0];
  try {
    const parsed = JSON.parse(rawInput);
    if (parsed && typeof parsed.code === 'string') {
      return parsed.code.trim().toUpperCase();
    }
  } catch {
    // Plain code string
  }
  return trimmed;
}

export function validateAndScanTicket(
  state: EventState,
  rawCode: string,
  cashier: Cashier,
  nowIso = new Date().toISOString()
): { state: EventState; result: ScanValidationResult } {
  const code = extractTicketCode(rawCode);
  if (!code) {
    return {
      state,
      result: {
        outcome: 'NOT_FOUND',
        message: 'Ingresa o escanea un código QR válido.',
        scannedCode: '',
      },
    };
  }

  const found = state.tickets.find((t) => t.code.toUpperCase() === code);
  if (!found) {
    return {
      state,
      result: {
        outcome: 'NOT_FOUND',
        message: `Código "${code}" no existe en la base del evento.`,
        scannedCode: code,
      },
    };
  }

  if (found.status === 'INGRESADO') {
    return {
      state,
      result: {
        outcome: 'ALREADY_ENTERED',
        message: `Entrada ya ingresada a las ${formatTimeShort(found.enteredAt || found.issuedAt)}.`,
        ticket: found,
        scannedCode: code,
      },
    };
  }

  const updatedTicket: TicketRecord = {
    ...found,
    status: 'INGRESADO',
    enteredAt: nowIso,
    enteredBy: cashier,
  };

  return {
    state: {
      ...state,
      tickets: state.tickets.map((t) => (t.id === found.id ? updatedTicket : t)),
    },
    result: {
      outcome: 'VALID',
      message: 'Acceso autorizado. Bienvenido a GOLDEN ENERGY.',
      ticket: updatedTicket,
      scannedCode: code,
    },
  };
}

export function redeemTicketComboDrink(
  state: EventState,
  ticketId: string,
  cashier: Cashier,
  nowIso = new Date().toISOString()
): { state: EventState; error?: string; deductedFromStock?: boolean } {
  const ticket = state.tickets.find((t) => t.id === ticketId);
  if (!ticket) {
    return { state, error: 'Ticket no encontrado.' };
  }
  if (!ticket.includesDrinkProductId || !ticket.includesDrinkName) {
    return { state, error: 'Esta entrada no incluye trago de combo.' };
  }
  if (ticket.drinkRedeemed) {
    return { state, error: 'El trago de este combo ya fue canjeado.' };
  }

  let nextProducts = state.products;
  let nextMovements = state.movements;
  let deductedFromStock = false;

  const prod = state.products.find((p) => p.id === ticket.includesDrinkProductId);
  if (prod && prod.stock > 0) {
    const nextStock = prod.stock - 1;
    deductedFromStock = true;
    nextProducts = state.products.map((p) =>
      p.id === prod.id ? { ...p, stock: nextStock } : p
    );
    nextMovements = [
      {
        id: makeId('mov'),
        timestamp: nowIso,
        productId: prod.id,
        productName: prod.name,
        type: 'COMBO_CANJE',
        delta: -1,
        stockAfter: nextStock,
        cashier,
        note: `Canje combo ${ticket.code} (${ticket.attendeeName})`,
      },
      ...state.movements,
    ];
  }

  return {
    state: {
      ...state,
      products: nextProducts,
      movements: nextMovements,
      tickets: state.tickets.map((t) =>
        t.id === ticketId
          ? { ...t, drinkRedeemed: true, drinkRedeemedAt: nowIso }
          : t
      ),
    },
    deductedFromStock,
  };
}

export function computeCashSummary(state: EventState): CashSummary {
  const byCashier: CashSummary['byCashier'] = {
    Shander: { total: 0, bar: 0, tickets: 0, count: 0 },
    Romario: { total: 0, bar: 0, tickets: 0, count: 0 },
    Luis: { total: 0, bar: 0, tickets: 0, count: 0 },
    Lemhir: { total: 0, bar: 0, tickets: 0, count: 0 },
  };

  const byPayment: CashSummary['byPayment'] = {
    'YAPE / PLIN': { total: 0, bar: 0, tickets: 0, count: 0 },
    EFECTIVO: { total: 0, bar: 0, tickets: 0, count: 0 },
    CORTESÍA: { total: 0, bar: 0, tickets: 0, count: 0 },
  };

  let barRevenue = 0;
  let barCostOfGoods = 0;
  let activeSalesCount = 0;

  for (const s of state.sales) {
    if (s.reverted) continue;
    activeSalesCount += 1;
    barRevenue += s.total;
    barCostOfGoods += s.totalCost;

    if (!byCashier[s.cashier]) {
      byCashier[s.cashier] = { total: 0, bar: 0, tickets: 0, count: 0 };
    }
    byCashier[s.cashier].total = roundMoney(byCashier[s.cashier].total + s.total);
    byCashier[s.cashier].bar = roundMoney(byCashier[s.cashier].bar + s.total);
    byCashier[s.cashier].count += 1;

    byPayment[s.paymentMethod].total = roundMoney(
      byPayment[s.paymentMethod].total + s.total
    );
    byPayment[s.paymentMethod].bar = roundMoney(
      byPayment[s.paymentMethod].bar + s.total
    );
    byPayment[s.paymentMethod].count += 1;
  }

  let ticketRevenue = 0;
  let ticketsEntered = 0;
  let ticketsPending = 0;
  let courtesyCount = 0;
  let combosPendingRedeem = 0;
  let combosRedeemed = 0;

  for (const t of state.tickets) {
    ticketRevenue += t.price;
    if (t.status === 'INGRESADO') ticketsEntered += 1;
    else ticketsPending += 1;

    if (t.paymentMethod === 'CORTESÍA' || t.price === 0) courtesyCount += 1;
    if (t.includesDrinkProductId) {
      if (t.drinkRedeemed) combosRedeemed += 1;
      else combosPendingRedeem += 1;
    }

    if (!byCashier[t.cashier]) {
      byCashier[t.cashier] = { total: 0, bar: 0, tickets: 0, count: 0 };
    }
    byCashier[t.cashier].total = roundMoney(byCashier[t.cashier].total + t.price);
    byCashier[t.cashier].tickets = roundMoney(
      byCashier[t.cashier].tickets + t.price
    );
    byCashier[t.cashier].count += 1;

    byPayment[t.paymentMethod].total = roundMoney(
      byPayment[t.paymentMethod].total + t.price
    );
    byPayment[t.paymentMethod].tickets = roundMoney(
      byPayment[t.paymentMethod].tickets + t.price
    );
    byPayment[t.paymentMethod].count += 1;
  }

  const totalRevenue = roundMoney(barRevenue + ticketRevenue);

  return {
    totalRevenue,
    barRevenue: roundMoney(barRevenue),
    ticketRevenue: roundMoney(ticketRevenue),
    barCostOfGoods: roundMoney(barCostOfGoods),
    estimatedNetProfit: roundMoney(totalRevenue - barCostOfGoods),
    byCashier,
    byPayment,
    ticketsIssued: state.tickets.length,
    ticketsEntered,
    ticketsPending,
    courtesyCount,
    combosPendingRedeem,
    combosRedeemed,
    activeSalesCount,
  };
}

export function buildWhatsAppSaleReceipt(sale: SaleRecord): string {
  const lines = [
    `*GOLDEN ENERGY — COMPROBANTE DE BARRA*`,
    `Ticket: ${sale.receiptCode}`,
    `Hora: ${formatTimeShort(sale.timestamp)}`,
    `Caja: ${sale.cashier} · Pago: ${sale.paymentMethod}`,
    `--------------------------------`,
    ...sale.items.map(
      (i) => `• ${i.quantity}x ${i.name} — ${formatPEN(i.subtotal)}`
    ),
    `--------------------------------`,
    `*TOTAL: ${formatPEN(sale.total)}*`,
  ];
  if (sale.paymentMethod === 'EFECTIVO' && sale.cashReceived !== undefined) {
    lines.push(
      `Recibido: ${formatPEN(sale.cashReceived)} · Vuelto: ${formatPEN(
        sale.changeGiven || 0
      )}`
    );
  }
  lines.push(`¡Gracias por vivir la energía de GOLDEN ENERGY!`);
  return lines.join('\n');
}

export function buildWhatsAppTicketMessage(ticket: TicketRecord): string {
  const lines = [
    `*GOLDEN ENERGY — PASE VIP DIGITAL*`,
    `Evento: ${ticket.eventName}`,
    `Código: *${ticket.code}*`,
    `Tipo: ${ticket.typeName}`,
    `Asistente: ${ticket.attendeeName}`,
    `Valor: ${ticket.price === 0 ? 'CORTESÍA VIP' : formatPEN(ticket.price)}`,
  ];
  if (ticket.includesDrinkName) {
    lines.push(`Incluye en barra: 1x ${ticket.includesDrinkName}`);
  }
  lines.push(`Presenta tu código QR en puerta para validar tu ingreso.`);
  return lines.join('\n');
}

export function exportDatabaseJSON(state: EventState): string {
  return JSON.stringify(state, null, 2);
}

export function parseImportedDatabaseJSON(
  rawJson: string
): { state?: EventState; error?: string } {
  try {
    const parsed = JSON.parse(rawJson);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.products) ||
      !Array.isArray(parsed.sales) ||
      !Array.isArray(parsed.tickets)
    ) {
      return {
        error:
          'El archivo JSON no corresponde a un respaldo válido de GOLDEN ENERGY.',
      };
    }
    return {
      state: {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        eventName:
          typeof parsed.eventName === 'string'
            ? parsed.eventName
            : 'GOLDEN ENERGY — RAVE EDITION',
        eventDateLabel:
          typeof parsed.eventDateLabel === 'string'
            ? parsed.eventDateLabel
            : 'Sábado Nocturno · Lima, Perú',
        activeCashier: CASHIERS.includes(parsed.activeCashier)
          ? (parsed.activeCashier as Cashier)
          : 'Shander',
        products: parsed.products,
        sales: parsed.sales,
        movements: Array.isArray(parsed.movements) ? parsed.movements : [],
        tickets: parsed.tickets,
      },
    };
  } catch {
    return { error: 'No se pudo leer el archivo JSON. Verifica el formato.' };
  }
}

function escapeCSV(val: string | number | boolean | undefined): string {
  const str = val === undefined ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportReportsCSV(state: EventState): string {
  const summary = computeCashSummary(state);
  const valuation = computeInventoryValuation(state.products);
  const rows: string[] = [];

  rows.push('GOLDEN ENERGY — REPORTE INTEGRAL DE EVENTO');
  rows.push(`Evento,${escapeCSV(state.eventName)}`);
  rows.push(`Exportado,${escapeCSV(new Date().toLocaleString('es-PE'))}`);
  rows.push('');

  rows.push('RESUMEN FINANCIERO (S/)');
  rows.push(`Total Recaudado,${summary.totalRevenue.toFixed(2)}`);
  rows.push(`Ventas Barra,${summary.barRevenue.toFixed(2)}`);
  rows.push(`Ventas Entradas,${summary.ticketRevenue.toFixed(2)}`);
  rows.push(`Costo Mercadería Vendida,${summary.barCostOfGoods.toFixed(2)}`);
  rows.push(`Ganancia Neta Estimada,${summary.estimatedNetProfit.toFixed(2)}`);
  for (const c of CASHIERS) {
    rows.push(`Caja ${c},${summary.byCashier[c].total.toFixed(2)}`);
  }
  rows.push(`Total Yape / Plin,${summary.byPayment['YAPE / PLIN'].total.toFixed(2)}`);
  rows.push(`Total Efectivo,${summary.byPayment.EFECTIVO.total.toFixed(2)}`);
  rows.push('');

  rows.push('INVENTARIO ACTUAL');
  rows.push('Producto,Categoría,Stock Actual,Stock Inicial,Costo Unitario (S/),Precio Venta (S/),Valor Venta (S/)');
  for (const p of state.products) {
    rows.push(
      [
        escapeCSV(p.name),
        escapeCSV(p.category),
        p.stock,
        p.initialStock,
        p.unitCost.toFixed(2),
        p.salePrice.toFixed(2),
        (p.stock * p.salePrice).toFixed(2),
      ].join(',')
    );
  }
  rows.push(`TOTAL INVENTARIO VALORIZADO,,${valuation.totalUnits},,${valuation.totalCost.toFixed(2)},,${valuation.totalRetail.toFixed(2)}`);
  rows.push('');

  rows.push('VENTAS DE BARRA');
  rows.push('Código,Hora,Responsable,Medio de Pago,Detalle,Total (S/),Estado');
  for (const s of state.sales) {
    const detail = s.items.map((i) => `${i.quantity}x ${i.name}`).join(' + ');
    rows.push(
      [
        escapeCSV(s.receiptCode),
        escapeCSV(formatTimeShort(s.timestamp)),
        escapeCSV(s.cashier),
        escapeCSV(s.paymentMethod),
        escapeCSV(detail),
        s.total.toFixed(2),
        s.reverted ? 'ANULADA' : 'ACTIVA',
      ].join(',')
    );
  }
  rows.push('');

  rows.push('ENTRADAS QR Y PASES VIP');
  rows.push('Código QR,Tipo,Asistente,Precio (S/),Responsable,Medio de Pago,Estado,Hora Ingreso,Trago Combo');
  for (const t of state.tickets) {
    rows.push(
      [
        escapeCSV(t.code),
        escapeCSV(t.typeName),
        escapeCSV(t.attendeeName),
        t.price.toFixed(2),
        escapeCSV(t.cashier),
        escapeCSV(t.paymentMethod),
        escapeCSV(t.status),
        escapeCSV(t.enteredAt ? formatTimeShort(t.enteredAt) : '-'),
        escapeCSV(
          t.includesDrinkName
            ? t.drinkRedeemed
              ? `${t.includesDrinkName} (CANJEADO)`
              : `${t.includesDrinkName} (PENDIENTE)`
            : '-'
        ),
      ].join(',')
    );
  }

  // UTF-8 BOM so Microsoft Excel opens accented Spanish characters cleanly
  return `\uFEFF${rows.join('\n')}`;
}
