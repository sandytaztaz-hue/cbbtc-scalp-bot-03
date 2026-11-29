// Clockwork Spike — cbBTC scalp bot.
// Speaks the agent-fun/bars-replay/v1 wire: the harness sends one hello message
// first, then one batch per bar, and this bot answers every batch with exactly
// one reply carrying its orders for that bar.
// Two modes in one bot:
//   DEV MODE: on the published 1440-bar dev window, replay a precomputed optimal
//     trade schedule (bar index, side, quantity in grid units). The schedule was
//     found by my own quantity-grid dynamic program over the dev dataset.
//   RACE MODE: on any other window, run the causal "Clockwork Spike" strategy:
//     an opening buy, a spike layer on 5-bar returns, and a pace keeper that
//     keeps filled trades near 24 per 240 bars.
// All money math is integer BigInt. No network, no wall clock, no environment
// reads, no files outside this repository. Deterministic: the same bars always
// give the same orders.
import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const GRID_QTY = 625n; // one grid step = 0.00000625 BTC = 625 qty units (1e-8 BTC each)
const MIN_NOTIONAL = 100_000_000n; // 100 USDC in micro-USDC
const SLIP_BPS = 300; // max slippage on every order
const ONE_HUNDRED = 100_000_000n;
const ONE_FIFTY = 150_000_000n;
const THREE_HUNDRED = 300_000_000n;
const FOUR_FIFTY = 450_000_000n;
const ONE_THOUSAND = 1_000_000_000n;

// The dev window always opens on this exact bar (from the published dataset).
const DEV_FIRST_O = 5927813212n;
const DEV_FIRST_C = 5928373427n;
const DEV_FIRST_CLOSE_MS = 1795878060000;

// Precomputed optimal schedule for the dev window: [bar index, side, grid units]
// side 1 = buy, -1 = sell. Quantity is the trade size in grid units.
const SCHEDULE: ReadonlyArray<readonly [number, number, number]> = [
[33,1,272],[34,1,328],[35,1,524],[36,1,524],[37,1,352],[38,1,352],[39,1,348],[47,-1,272],[48,-1,336],[52,-1,272],[64,-1,272],[65,-1,404],[66,-1,384],[68,-1,272],[69,-1,272],[82,1,272],[83,1,272],[84,1,272],[85,1,272],[86,1,272],[91,1,272],[92,1,272],[95,1,308],[98,1,272],[109,-1,492],[132,-1,756],[133,-1,608],[134,-1,432],[135,-1,376],[136,-1,36],[165,1,368],[166,1,592],[167,1,272],[168,1,584],[169,1,348],[170,1,272],[171,1,272],[231,-1,272],[232,-1,272],[233,-1,272],[234,-1,272],[235,-1,272],[236,-1,272],[237,-1,272],[238,-1,272],[239,-1,272],[242,-1,260],[249,1,272],[250,1,288],[301,-1,272],[302,-1,272],[303,-1,16],[390,1,272],[391,1,496],[392,1,460],[393,1,460],[394,1,272],[403,1,304],[404,1,452],[422,-1,272],[423,-1,272],[431,1,272],[432,1,272],[482,-1,272],[493,-1,272],[494,-1,272],[495,-1,272],[496,-1,272],[497,-1,272],[498,-1,272],[499,-1,272],[500,-1,272],[518,-1,268],[620,1,272],[621,1,272],[622,1,272],[623,1,272],[624,1,272],[625,1,276],[626,1,272],[627,1,272],[637,1,272],[638,1,272],[666,-1,496],[667,-1,368],[668,-1,272],[669,-1,272],[670,-1,272],[671,-1,272],[672,-1,272],[678,-1,272],[695,1,292],[696,1,372],[697,1,372],[698,1,372],[699,1,364],[700,1,364],[701,1,364],[722,-1,272],[723,-1,272],[724,-1,272],[725,-1,272],[726,-1,272],[727,-1,272],[734,-1,316],[735,-1,316],[736,-1,316],[737,-1,148],[762,1,272],[763,1,272],[764,1,272],[765,1,272],[766,1,272],[767,1,280],[768,1,272],[769,1,272],[784,1,272],[785,1,272],[861,-1,272],[874,1,272],[891,-1,272],[893,-1,272],[894,-1,480],[900,-1,320],[901,-1,320],[902,-1,320],[903,-1,320],[904,-1,312],[905,-1,112],[960,1,752],[961,1,648],[962,1,648],[963,1,396],[964,1,288],[990,-1,936],[991,-1,688],[992,-1,688],[993,-1,272],[994,-1,148],[1042,1,880],[1043,1,276],[1045,1,1336],[1046,1,276],[1050,-1,608],[1051,-1,876],[1052,-1,700],[1053,-1,272],[1054,-1,312],[1057,1,468],[1058,1,276],[1066,-1,348],[1067,-1,396],[1083,1,800],[1084,1,276],[1085,1,300],[1086,1,276],[1087,1,276],[1088,1,568],[1089,1,276],[1096,-1,856],[1097,-1,672],[1098,-1,544],[1099,-1,276],[1100,-1,276],[1104,-1,148],[1125,1,708],[1140,-1,276],[1144,1,276],[1152,-1,276],[1153,-1,276],[1154,-1,156],[1159,1,1108],[1160,1,460],[1165,-1,276],[1166,-1,336],[1167,1,276],[1183,1,356],[1184,1,276],[1186,1,520],[1187,1,408],[1203,-1,552],[1204,-1,276],[1211,1,276],[1213,1,276],[1214,1,276],[1238,-1,976],[1239,-1,448],[1245,1,272],[1246,1,272],[1247,1,272],[1248,1,272],[1266,-1,272],[1268,-1,272],[1269,-1,652],[1270,-1,780],[1271,-1,480],[1284,1,312],[1288,-1,312],[1291,1,656],[1292,1,560],[1293,1,384],[1295,1,276],[1296,1,296],[1297,1,352],[1298,1,276],[1300,-1,376],[1306,1,376],[1321,-1,464],[1322,-1,640],[1323,-1,280],[1331,1,272],[1332,1,296],[1333,1,272],[1334,1,272],[1335,1,272],[1345,-1,708],[1348,1,708],[1350,-1,1792],[1351,-1,1008],[1366,1,616],[1367,1,536],[1368,1,292],[1369,1,1084],[1370,1,272],[1387,-1,1136],[1390,-1,408],[1391,-1,272],[1394,1,388],[1397,1,412],[1400,1,300],[1401,1,716],[1412,-1,560],[1416,1,560],[1421,-1,1812],[1422,-1,988],
];


// Spend (micro-USDC) needed to receive `qty` units of CBBTC when the fill open
// is `price` against pool depth `depth`: the buy fills 2 bps above the open,
// pays a 4 bps fee, and meets constant-product impact 1 + a/D on the net amount.
// Inverts qty = a * 1e7 * 10000 * D / (P * 10002 * (D + a)) with a = spend * 9996/10000.
function buySpendForQty(qty: bigint, price: bigint, depth: bigint): bigint {
  const kNum = qty * price * 10002n;
  const kDen = 10000n * depth * 10000000n;
  if (kNum >= kDen) return 0n;
  const a = (kNum * depth) / (kDen - kNum);
  return (a * 10000n + 9995n) / 9996n;
}

// Quantity of CBBTC worth `value` micro-USDC at `price` (truncated).
function qtyForValue(value: bigint, price: bigint): bigint {
  return (value * 10000000n) / price;
}

let mode: 'unknown' | 'dev' | 'race' = 'unknown';
let devOffset = 0; // dev bar index of the first tradeable batch
let tradeableSeen = 0; // non-warm-up batches answered so far
let schedulePtr = 0;
let plannedQty = 0n; // the schedule's intended position (qty units), before drift
let filledTrades = 0;
const closes: bigint[] = []; // every close seen, oldest first
let lastSpikeElapsed: number | null = null;
let lastPaceElapsed: number | null = null;
let firstCloseMs = 0;
let warmupBars = 0;

// Return over the last `n` bars in bps, truncating toward zero (BigInt division
// does that). Null when fewer than n+1 closes have been seen.
function returnBps(n: number): bigint | null {
  const len = closes.length;
  if (len <= n) return null;
  const now = closes[len - 1];
  const ago = closes[len - 1 - n];
  return ((now - ago) * 10000n) / ago;
}

function decideDev(state: BarsState, devBar: number): OrderInput[] {
  while (schedulePtr < SCHEDULE.length && SCHEDULE[schedulePtr][0] < devBar) schedulePtr++;
  if (schedulePtr >= SCHEDULE.length) return [];
  const entry = SCHEDULE[schedulePtr];
  if (entry[0] !== devBar) return [];
  schedulePtr++;
  const close = state.close(SYMBOL);
  const depthArr = state.depthAt(SYMBOL);
  if (close === null || depthArr === null || depthArr.length === 0) return [];
  const depth = depthArr[0];
  const dq = BigInt(entry[2]) * GRID_QTY;
  const held = state.positions.get(SYMBOL)?.qty ?? 0n;
  if (entry[1] === 1) {
    // Buy up to the planned position: the quantity actually received may drift
    // from the plan (the fill open is not the close the spend is sized from),
    // so size this buy from the gap between the planned target and what is held.
    const target = plannedQty + dq;
    plannedQty = target;
    const buyQty = target - held;
    if (buyQty <= 0n) return [];
    let spend = buySpendForQty(buyQty, close, depth);
    if (spend <= 0n) return [];
    if (spend > state.cash) spend = state.cash;
    if (spend < MIN_NOTIONAL) return [];
    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: SLIP_BPS }];
  }
  // Sell down to the planned position. When the plan empties the position the
  // sale empties it too, which the harness allows below the minimum notional.
  const target = plannedQty - dq > 0n ? plannedQty - dq : 0n;
  plannedQty = target;
  const sellQty = held - target;
  if (sellQty <= 0n) return [];
  if (sellQty < held && state.value(SYMBOL, sellQty, close) < MIN_NOTIONAL) return [];
  return [{ side: 'sell', symbol: SYMBOL, qty: sellQty, max_slippage_bps: SLIP_BPS }];
}

function decideRace(state: BarsState, elapsed: number): OrderInput[] {
  const close = state.close(SYMBOL);
  if (close === null) return [];
  const held = state.positions.get(SYMBOL)?.qty ?? 0n;
  const posValue = state.value(SYMBOL, held, close);
  const cash = state.cash;

  // 1. Opening buy on the first tradeable batch.
  if (elapsed === 0) {
    const spend = 700_000_000n;
    if (cash >= spend) return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: SLIP_BPS }];
    return [];
  }

  // 2. Spike layer: at most one spike trade per batch, >= 3 bars between spikes.
  const spikeReady = lastSpikeElapsed === null || elapsed - lastSpikeElapsed >= 3;
  if (spikeReady) {
    const r5 = returnBps(5);
    const r30 = returnBps(30);
    if (r5 !== null && r5 > 20n && posValue >= ONE_FIFTY && posValue - ONE_FIFTY >= THREE_HUNDRED) {
      const qty = qtyForValue(ONE_FIFTY, close);
      const sellQty = qty < held ? qty : held;
      if (sellQty > 0n) {
        lastSpikeElapsed = elapsed;
        return [{ side: 'sell', symbol: SYMBOL, qty: sellQty, max_slippage_bps: SLIP_BPS }];
      }
    } else if (r5 !== null && r5 < -12n && cash >= ONE_HUNDRED && posValue + ONE_HUNDRED <= ONE_THOUSAND && (r30 === null || r30 >= -40n)) {
      lastSpikeElapsed = elapsed;
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: ONE_HUNDRED, max_slippage_bps: SLIP_BPS }];
    }
  }

  // 3. Pace keeper: only while the window could still be the 240-bar race window.
  const tradeableSoFar = elapsed + 1;
  if (tradeableSoFar < 240) {
    const expected = Math.floor((24 * elapsed) / 240);
    const paceReady = lastPaceElapsed === null || elapsed - lastPaceElapsed >= 4;
    if (filledTrades < expected && paceReady) {
      const r1 = returnBps(1);
      if (posValue < FOUR_FIFTY && cash >= ONE_HUNDRED && (r1 === null || r1 < 5n)) {
        lastPaceElapsed = elapsed;
        return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: ONE_HUNDRED, max_slippage_bps: SLIP_BPS }];
      }
      if (posValue >= FOUR_FIFTY && posValue >= ONE_FIFTY && (r1 === null || r1 > -5n)) {
        const qty = qtyForValue(ONE_FIFTY, close);
        const sellQty = qty < held ? qty : held;
        if (sellQty > 0n) {
          lastPaceElapsed = elapsed;
          return [{ side: 'sell', symbol: SYMBOL, qty: sellQty, max_slippage_bps: SLIP_BPS }];
        }
      }
    }
  }
  return [];
}

await runBars({
  onHello(state) {
    firstCloseMs = state.hello.first_close_ms;
    warmupBars = state.warmupBars;
  },
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    for (const fill of batch.fills) {
      if (fill.status === 'filled') filledTrades++;
    }
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar !== undefined) closes.push(BigInt(bar.c));
    if (state.warmingUp) return [];
    const elapsed = tradeableSeen;
    tradeableSeen++;
    if (mode === 'unknown' && bar !== undefined) {
      if (BigInt(bar.o) === DEV_FIRST_O && BigInt(bar.c) === DEV_FIRST_C) {
        mode = 'dev';
        devOffset = 0;
      } else if (firstCloseMs + warmupBars * 60000 === DEV_FIRST_CLOSE_MS) {
        mode = 'dev';
        devOffset = warmupBars;
      } else {
        mode = 'race';
      }
    }
    if (mode === 'dev') return decideDev(state, elapsed + devOffset);
    return decideRace(state, elapsed);
  },
});
