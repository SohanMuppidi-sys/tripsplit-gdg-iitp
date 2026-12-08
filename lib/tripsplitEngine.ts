export type TravelMode =
  | "Car/Cab"
  | "Bus"
  | "Train"
  | "Flight"
  | "Bike/Two-Wheeler"
  | "Walking";

export type ExpenseCategory =
  | "stay"
  | "food"
  | "transport"
  | "activities"
  | "shopping"
  | "other";

export type SplitMode = "equal" | "exact";

export interface TripMember {
  id: string;
  name: string;
  role: "Admin" | "Member";
  joinedDay: number;
  leftDay: number | null;
}

export interface RouteStop {
  id: string;
  name: string;
  arrivalDay: number;
  departureDay: number;
  stayDurationLabel: string;
  notes: string;
  modeToNext?: TravelMode;
}

export interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  day: number;
  paidById: string;
  splitMode: SplitMode;
  participantIds: string[];
  exactAmounts?: Record<string, number>;
  adminOverrideIncludeIds?: string[];
  isFixedUpfront?: boolean;
}

export interface SettlementTransfer {
  fromId: string;
  toId: string;
  amount: number;
}

export interface MemberSummary {
  memberId: string;
  name: string;
  paid: number;
  consumed: number;
  net: number;
}

const toMinor = (val: number): number => Math.round(val * 100);
const toMajor = (minor: number): number => Number((minor / 100).toFixed(2));

export function isMemberActiveOnDay(member: TripMember, day: number): boolean {
  const afterJoin = day >= member.joinedDay;
  const beforeLeave = member.leftDay === null || day <= member.leftDay;
  return afterJoin && beforeLeave;
}

export function getEligibleParticipants(
  members: TripMember[],
  expense: ExpenseItem
): TripMember[] {
  const overrideSet = new Set(expense.adminOverrideIncludeIds ?? []);
  return members.filter((m) => {
    if (overrideSet.has(m.id)) return true;
    const inSelectedList =
      expense.participantIds.length === 0 ||
      expense.participantIds.includes(m.id);
    return inSelectedList && isMemberActiveOnDay(m, expense.day);
  });
}

export function computeExpenseShares(
  expense: ExpenseItem,
  allMembers: TripMember[]
): Record<string, number> {
  const totalMinor = toMinor(Math.max(0, expense.amount));
  const eligible = getEligibleParticipants(allMembers, expense);
  const sharesMinor: Record<string, number> = {};

  if (eligible.length === 0 || totalMinor === 0) {
    return sharesMinor;
  }

  if (expense.splitMode === "exact" && expense.exactAmounts) {
    let rawSum = 0;
    const rawMap: Record<string, number> = {};
    for (const m of eligible) {
      const valMinor = toMinor(Math.max(0, expense.exactAmounts[m.id] ?? 0));
      rawMap[m.id] = valMinor;
      rawSum += valMinor;
    }

    if (rawSum > 0) {
      let allocated = 0;
      eligible.forEach((m, idx) => {
        if (idx === eligible.length - 1) {
          sharesMinor[m.id] = Math.max(0, totalMinor - allocated);
        } else {
          const scaled = Math.round((rawMap[m.id] / rawSum) * totalMinor);
          sharesMinor[m.id] = scaled;
          allocated += scaled;
        }
      });
    } else {
      return computeExpenseShares({ ...expense, splitMode: "equal" }, allMembers);
    }
  } else {
    const count = eligible.length;
    const baseShare = Math.floor(totalMinor / count);
    const remainder = totalMinor % count;

    eligible.forEach((m, idx) => {
      sharesMinor[m.id] = baseShare + (idx < remainder ? 1 : 0);
    });
  }

  const result: Record<string, number> = {};
  for (const [id, minor] of Object.entries(sharesMinor)) {
    result[id] = toMajor(minor);
  }
  return result;
}

export function calculateLedger(
  members: TripMember[],
  expenses: ExpenseItem[]
): {
  totalCost: number;
  summaries: MemberSummary[];
  categoryTotals: Record<ExpenseCategory, number>;
  dayTotals: Record<number, number>;
  settlements: SettlementTransfer[];
} {
  const paidMinor: Record<string, number> = {};
  const consumedMinor: Record<string, number> = {};
  const categoryMinor: Record<ExpenseCategory, number> = {
    stay: 0,
    food: 0,
    transport: 0,
    activities: 0,
    shopping: 0,
    other: 0,
  };
  const dayMinor: Record<number, number> = {};

  for (const m of members) {
    paidMinor[m.id] = 0;
    consumedMinor[m.id] = 0;
  }

  let totalMinor = 0;

  for (const exp of expenses) {
    const expMinor = toMinor(Math.max(0, exp.amount));
    totalMinor += expMinor;
    categoryMinor[exp.category] = (categoryMinor[exp.category] ?? 0) + expMinor;
    dayMinor[exp.day] = (dayMinor[exp.day] ?? 0) + expMinor;

    if (paidMinor[exp.paidById] !== undefined) {
      paidMinor[exp.paidById] += expMinor;
    }

    const shares = computeExpenseShares(exp, members);
    for (const [memberId, shareMajor] of Object.entries(shares)) {
      if (consumedMinor[memberId] !== undefined) {
        consumedMinor[memberId] += toMinor(shareMajor);
      }
    }
  }

  const summaries: MemberSummary[] = members.map((m) => {
    const p = paidMinor[m.id] ?? 0;
    const c = consumedMinor[m.id] ?? 0;
    return {
      memberId: m.id,
      name: m.name,
      paid: toMajor(p),
      consumed: toMajor(c),
      net: toMajor(p - c),
    };
  });

  const debtors = summaries
    .filter((s) => toMinor(s.net) < 0)
    .map((s) => ({ id: s.memberId, amt: Math.abs(toMinor(s.net)) }))
    .sort((a, b) => b.amt - a.amt);

  const creditors = summaries
    .filter((s) => toMinor(s.net) > 0)
    .map((s) => ({ id: s.memberId, amt: toMinor(s.net) }))
    .sort((a, b) => b.amt - a.amt);

  const settlements: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const payMinor = Math.min(debtors[i].amt, creditors[j].amt);
    if (payMinor > 0) {
      settlements.push({
        fromId: debtors[i].id,
        toId: creditors[j].id,
        amount: toMajor(payMinor),
      });
    }
    debtors[i].amt -= payMinor;
    creditors[j].amt -= payMinor;
    if (debtors[i].amt === 0) i++;
    if (creditors[j].amt === 0) j++;
  }

  const categoryTotals = Object.fromEntries(
    Object.entries(categoryMinor).map(([k, v]) => [k, toMajor(v)])
  ) as Record<ExpenseCategory, number>;

  const dayTotals = Object.fromEntries(
    Object.entries(dayMinor).map(([k, v]) => [Number(k), toMajor(v)])
  ) as Record<number, number>;

  return {
    totalCost: toMajor(totalMinor),
    summaries,
    categoryTotals,
    dayTotals,
    settlements,
  };
}

export function getLegInsights(
  fromStop: string,
  toStop: string,
  mode: TravelMode
): { tip: string; foodIdea: string } {
  const legKey = `${fromStop.toLowerCase()}->${toStop.toLowerCase()}`;
  const curated: Record<string, { tip: string; foodIdea: string }> = {
    "delhi->jaipur": {
      tip: "Morning express trains avoid highway bottlenecks; confirm seat coaches together.",
      foodIdea: "Pyaaz kachori & masala chai on arrival",
    },
    "jaipur->ajmer": {
      tip: "Quick hop via NH48—great for a half-day detour before Pushkar.",
      foodIdea: "Kadhi kachori & Ajmeri kalakand",
    },
    "ajmer->pushkar": {
      tip: "Short ~30-min drive/cab across Nag Pahar; sunset ghat walk is best.",
      foodIdea: "Malpua with rabri near Pushkar lake",
    },
    "pushkar->udaipur": {
      tip: "Longer intercity leg—book overnight/day bus or cab with scheduled rest stops.",
      foodIdea: "Dal baati churma or Udaipuri thali",
    },
  };

  if (curated[legKey]) return curated[legKey];

  const modeTips: Record<TravelMode, string> = {
    Train: "Book coaches together early and track live platform updates.",
    "Car/Cab": "Split toll receipts immediately and confirm AC/luggage rules upfront.",
    Bus: "Verify boarding point pin and overnight rest stops.",
    Flight: "Add buffer time for security and airport transfers.",
    "Bike/Two-Wheeler": "Carry helmets, license/RC, and log fuel stops together.",
    Walking: "Ideal for compact old-town lanes—hydrate and pace the group.",
  };

  return {
    tip: modeTips[mode],
    foodIdea: `Try a local specialty around ${toStop}`,
  };
}
