import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addNewProduct,
  addToCart,
  checkoutCart,
  computeCashSummary,
  computeInventoryValuation,
  createInitialEventState,
  exportDatabaseJSON,
  exportReportsCSV,
  extractTicketCode,
  issueTickets,
  parseImportedDatabaseJSON,
  redeemTicketComboDrink,
  restockProduct,
  undoLastSale,
  validateAndScanTicket,
} from './eventLogic';

test('initial inventory matches exact specification and valuation math', () => {
  const state = createInitialEventState();
  assert.equal(state.products.length, 7);

  const mikes = state.products.find((p) => p.name === "Mike's");
  assert.ok(mikes);
  assert.equal(mikes.stock, 12);
  assert.equal(mikes.unitCost, 6.5);
  assert.equal(mikes.salePrice, 10);

  const valuation = computeInventoryValuation(state.products);
  // 12*6.5 + 7*6 + 3*3 + 2*1.2 + 1*12 + 2*15 + 1*1.8 = 78 + 42 + 9 + 2.4 + 12 + 30 + 1.8 = 175.20
  assert.equal(valuation.totalCost, 175.2);
  // 12*10 + 7*10 + 3*5 + 2*3 + 1*18 + 2*20 + 1*3 = 120 + 70 + 15 + 6 + 18 + 40 + 3 = 272.00
  assert.equal(valuation.totalRetail, 272);
  assert.equal(valuation.potentialProfit, 96.8);
  assert.equal(valuation.totalUnits, 28);
});

test('POS checkout deducts stock, calculates cash change, and undoLastSale restores stock', () => {
  let state = createInitialEventState();
  const mikes = state.products.find((p) => p.id === 'prod-mikes')!;
  const pilsen = state.products.find((p) => p.id === 'prod-pilsen')!;

  let cartRes = addToCart([], mikes, 1);
  cartRes = addToCart(cartRes.cart, pilsen, 2);
  assert.equal(cartRes.cart.length, 2);

  const checkout = checkoutCart(
    state,
    cartRes.cart,
    'Romario',
    'EFECTIVO',
    50,
    '2026-12-01T23:10:00.000Z'
  );
  assert.equal(checkout.error, undefined);
  assert.ok(checkout.sale);
  assert.equal(checkout.sale.total, 30);
  assert.equal(checkout.sale.changeGiven, 20);
  state = checkout.state;

  assert.equal(state.products.find((p) => p.id === 'prod-mikes')!.stock, 11);
  assert.equal(state.products.find((p) => p.id === 'prod-pilsen')!.stock, 5);

  const summaryAfterSale = computeCashSummary(state);
  assert.equal(summaryAfterSale.barRevenue, 30);
  assert.equal(summaryAfterSale.byCashier.Romario.bar, 30);
  assert.equal(summaryAfterSale.byPayment.EFECTIVO.bar, 30);

  const undo = undoLastSale(state, 'Romario', '2026-12-01T23:11:00.000Z');
  assert.equal(undo.error, undefined);
  state = undo.state;
  assert.equal(state.products.find((p) => p.id === 'prod-mikes')!.stock, 12);
  assert.equal(state.products.find((p) => p.id === 'prod-pilsen')!.stock, 7);

  const summaryAfterUndo = computeCashSummary(state);
  assert.equal(summaryAfterUndo.barRevenue, 0);
  assert.equal(summaryAfterUndo.activeSalesCount, 0);
});

test('cannot add or checkout beyond available stock', () => {
  const state = createInitialEventState();
  const fourLoko = state.products.find((p) => p.id === 'prod-fourloko')!;
  assert.equal(fourLoko.stock, 1);

  const cartRes = addToCart([], fourLoko, 4);
  assert.equal(cartRes.cart[0].quantity, 1);
  assert.ok(cartRes.error);

  const emptyCheckout = checkoutCart(state, [], 'Shander', 'YAPE / PLIN');
  assert.ok(emptyCheckout.error);
});

test('ticket emission, QR scanning, duplicate protection, and combo drink redemption work end-to-end', () => {
  let state = createInitialEventState();

  const issued = issueTickets(
    state,
    {
      typeId: 'combo-mikes',
      quantity: 2,
      attendeeName: 'Lucia Vega',
      cashier: 'Shander',
      paymentMethod: 'YAPE / PLIN',
    },
    '2026-12-01T22:00:00.000Z'
  );
  assert.equal(issued.error, undefined);
  assert.equal(issued.created.length, 2);
  assert.match(issued.created[0].code, /^GE-2026-[A-Z0-9]{4}$/);
  assert.notEqual(issued.created[0].code, issued.created[1].code);
  state = issued.state;

  const firstCode = issued.created[0].code;
  assert.equal(
    extractTicketCode(`https://golden.energy/pass?code=${firstCode}`),
    firstCode
  );

  const scan1 = validateAndScanTicket(
    state,
    firstCode,
    'Shander',
    '2026-12-01T23:30:00.000Z'
  );
  assert.equal(scan1.result.outcome, 'VALID');
  assert.equal(scan1.result.ticket?.status, 'INGRESADO');
  state = scan1.state;

  const scan2 = validateAndScanTicket(
    state,
    firstCode,
    'Romario',
    '2026-12-01T23:31:00.000Z'
  );
  assert.equal(scan2.result.outcome, 'ALREADY_ENTERED');

  const scanBad = validateAndScanTicket(state, 'GE-2026-0000', 'Shander');
  assert.equal(scanBad.result.outcome, 'NOT_FOUND');

  // Redeem combo drink -> deducts 1 Mike's from inventory
  const mikesBefore = state.products.find((p) => p.id === 'prod-mikes')!.stock;
  const redeemed = redeemTicketComboDrink(
    state,
    issued.created[0].id,
    'Shander'
  );
  assert.equal(redeemed.error, undefined);
  assert.equal(redeemed.deductedFromStock, true);
  state = redeemed.state;
  assert.equal(
    state.products.find((p) => p.id === 'prod-mikes')!.stock,
    mikesBefore - 1
  );

  const summary = computeCashSummary(state);
  assert.equal(summary.ticketRevenue, 36);
  assert.equal(summary.ticketsIssued, 2);
  assert.equal(summary.ticketsEntered, 1);
  assert.equal(summary.ticketsPending, 1);
  assert.equal(summary.combosRedeemed, 1);
  assert.equal(summary.combosPendingRedeem, 1);
});

test('restock, add new product, JSON roundtrip, and UTF-8 BOM CSV export work', () => {
  let state = createInitialEventState();
  state = restockProduct(state, 'prod-agua', 6, 'Shander').state;
  assert.equal(state.products.find((p) => p.id === 'prod-agua')!.stock, 8);

  const added = addNewProduct(
    state,
    {
      name: 'Red Bull',
      category: 'Energizante',
      stock: 10,
      unitCost: 6,
      salePrice: 12,
    },
    'Romario'
  );
  assert.equal(added.error, undefined);
  state = added.state;
  assert.equal(state.products.length, 8);

  const json = exportDatabaseJSON(state);
  const imported = parseImportedDatabaseJSON(json);
  assert.equal(imported.error, undefined);
  assert.equal(imported.state?.products.length, 8);

  const csv = exportReportsCSV(state);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Red Bull'));
  assert.ok(csv.includes('GOLDEN ENERGY'));
});

test('Luis and Lemhir cashiers are tracked in POS, tickets, cash summary, JSON, and CSV', () => {
  let state = createInitialEventState();
  const mikes = state.products.find((p) => p.id === 'prod-mikes')!;
  const cart = addToCart([], mikes, 1).cart;

  const saleLuis = checkoutCart(state, cart, 'Luis', 'YAPE / PLIN');
  assert.equal(saleLuis.error, undefined);
  state = saleLuis.state;

  const ticketLemhir = issueTickets(state, {
    typeId: 'puerta-general',
    quantity: 1,
    cashier: 'Lemhir',
    paymentMethod: 'EFECTIVO',
  });
  assert.equal(ticketLemhir.error, undefined);
  state = ticketLemhir.state;
  state.activeCashier = 'Lemhir';

  const summary = computeCashSummary(state);
  assert.equal(summary.byCashier.Luis.bar, 10);
  assert.equal(summary.byCashier.Lemhir.tickets, 15);
  assert.equal(summary.totalRevenue, 25);

  const roundtrip = parseImportedDatabaseJSON(exportDatabaseJSON(state));
  assert.equal(roundtrip.state?.activeCashier, 'Lemhir');

  const csv = exportReportsCSV(state);
  assert.ok(csv.includes('Caja Luis,10.00'));
  assert.ok(csv.includes('Caja Lemhir,15.00'));
});
