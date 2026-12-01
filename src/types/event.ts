export type Cashier = 'Shander' | 'Romario' | 'Luis' | 'Lemhir';

export type PaymentMethod = 'YAPE / PLIN' | 'EFECTIVO';
export type TicketPaymentMethod = 'YAPE / PLIN' | 'EFECTIVO' | 'CORTESÍA';

export type AppTab = 'pos' | 'inventario' | 'entradas' | 'escaner';

export interface Product {
  id: string;
  name: string;
  category: string;
  stock: number;
  initialStock: number;
  unitCost: number;
  salePrice: number;
  shortcut?: number;
}

export interface CartItem {
  productId: string;
  name: string;
  unitPrice: number;
  unitCost: number;
  quantity: number;
}

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  subtotal: number;
}

export interface SaleRecord {
  id: string;
  receiptCode: string;
  timestamp: string;
  cashier: Cashier;
  paymentMethod: PaymentMethod;
  items: SaleItem[];
  total: number;
  totalCost: number;
  cashReceived?: number;
  changeGiven?: number;
  reverted?: boolean;
  revertedAt?: string;
}

export interface InventoryMovement {
  id: string;
  timestamp: string;
  productId: string;
  productName: string;
  type: 'VENTA' | 'REPOSICION' | 'AJUSTE' | 'REVERSION' | 'COMBO_CANJE' | 'ALTA';
  delta: number;
  stockAfter: number;
  cashier: Cashier;
  note: string;
}

export interface TicketTypeConfig {
  id: string;
  name: string;
  defaultPrice: number;
  includesDrinkProductId?: string;
  includesDrinkName?: string;
  isCourtesy?: boolean;
}

export type TicketStatus = 'PENDIENTE' | 'INGRESADO';

export interface TicketRecord {
  id: string;
  code: string;
  eventName: string;
  typeId: string;
  typeName: string;
  price: number;
  attendeeName: string;
  attendeeNote: string;
  cashier: Cashier;
  paymentMethod: TicketPaymentMethod;
  issuedAt: string;
  status: TicketStatus;
  enteredAt?: string;
  enteredBy?: Cashier;
  includesDrinkProductId?: string;
  includesDrinkName?: string;
  drinkRedeemed?: boolean;
  drinkRedeemedAt?: string;
}

export interface EventState {
  version: number;
  eventName: string;
  eventDateLabel: string;
  activeCashier: Cashier;
  products: Product[];
  sales: SaleRecord[];
  movements: InventoryMovement[];
  tickets: TicketRecord[];
}

export interface InventoryValuation {
  totalCost: number;
  totalRetail: number;
  potentialProfit: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface CashSummary {
  totalRevenue: number;
  barRevenue: number;
  ticketRevenue: number;
  barCostOfGoods: number;
  estimatedNetProfit: number;
  byCashier: Record<Cashier, { total: number; bar: number; tickets: number; count: number }>;
  byPayment: Record<TicketPaymentMethod, { total: number; bar: number; tickets: number; count: number }>;
  ticketsIssued: number;
  ticketsEntered: number;
  ticketsPending: number;
  courtesyCount: number;
  combosPendingRedeem: number;
  combosRedeemed: number;
  activeSalesCount: number;
}

export interface ScanValidationResult {
  outcome: 'VALID' | 'ALREADY_ENTERED' | 'NOT_FOUND';
  message: string;
  ticket?: TicketRecord;
  scannedCode: string;
}
