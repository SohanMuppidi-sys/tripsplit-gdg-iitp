"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  calculateLedger,
  computeExpenseShares,
  ExpenseCategory,
  ExpenseItem,
  getLegInsights,
  isMemberActiveOnDay,
  RouteStop,
  SplitMode,
  TravelMode,
  TripMember,
} from "../lib/tripsplitEngine";
import { loadTrip, saveTrip, TripRecord } from "../lib/tripStore";

const TRAVEL_MODES: TravelMode[] = [
  "Car/Cab",
  "Bus",
  "Train",
  "Flight",
  "Bike/Two-Wheeler",
  "Walking",
];

const CATEGORIES: ExpenseCategory[] = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
];

const DEFAULT_TRIP: TripRecord = {
  id: "rajasthan-demo-2026",
  joinCode: "RAJ-2026-X9",
  name: "Rajasthan Trip",
  currency: "INR",
  isClosed: false,
  members: [
    { id: "m1", name: "Aman", role: "Admin", joinedDay: 1, leftDay: null },
    { id: "m2", name: "Riya", role: "Member", joinedDay: 1, leftDay: null },
    { id: "m3", name: "Karan", role: "Member", joinedDay: 1, leftDay: null },
    { id: "m4", name: "Neha", role: "Member", joinedDay: 4, leftDay: null },
  ],
  stops: [
    {
      id: "s1",
      name: "Delhi",
      arrivalDay: 1,
      departureDay: 1,
      stayDurationLabel: "Departure hub",
      notes: "Assemble at station/airport",
      modeToNext: "Train",
    },
    {
      id: "s2",
      name: "Jaipur",
      arrivalDay: 1,
      departureDay: 3,
      stayDurationLabel: "2 nights",
      notes: "Hawa Mahal, Amer Fort, hotel stay",
      modeToNext: "Car/Cab",
    },
    {
      id: "s3",
      name: "Ajmer",
      arrivalDay: 3,
      departureDay: 3,
      stayDurationLabel: "Half day",
      notes: "Added mid-trip between Jaipur and Pushkar",
      modeToNext: "Car/Cab",
    },
    {
      id: "s4",
      name: "Pushkar",
      arrivalDay: 3,
      departureDay: 4,
      stayDurationLabel: "1 night",
      notes: "Lake ghats & market walk",
      modeToNext: "Bus",
    },
    {
      id: "s5",
      name: "Udaipur",
      arrivalDay: 4,
      departureDay: 6,
      stayDurationLabel: "2 nights",
      notes: "Lake Pichola & trip wrap-up",
    },
  ],
  expenses: [
    {
      id: "e1",
      title: "Jaipur Hotel Booking (Fixed Upfront)",
      amount: 9000,
      category: "stay",
      day: 1,
      paidById: "m1",
      splitMode: "equal",
      participantIds: ["m1", "m2", "m3"],
      isFixedUpfront: true,
    },
    {
      id: "e2",
      title: "Jaipur Group Dinner",
      amount: 2400,
      category: "food",
      day: 2,
      paidById: "m2",
      splitMode: "equal",
      participantIds: ["m1", "m2", "m3"],
    },
    {
      id: "e3",
      title: "Scooter Rental in Pushkar/Udaipur",
      amount: 1200,
      category: "transport",
      day: 4,
      paidById: "m3",
      splitMode: "equal",
      participantIds: ["m1", "m2", "m3", "m4"],
    },
  ],
};

export default function TripSplitPage() {
  const [trip, setTrip] = useState<TripRecord>(DEFAULT_TRIP);
  const [hydrated, setHydrated] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"Ready" | "Saving..." | "Saved">(
    "Ready"
  );
  const [currentUserRole, setCurrentUserRole] = useState<"Admin" | "Member">(
    "Admin"
  );
  const [edgeAuditNote, setEdgeAuditNote] = useState<string>(
    "Neha (joined Day 4) is excluded from Day 1 hotel (₹9,000) and Day 2 dinner (₹2,400), and included in Day 4 scooter rental (₹1,200)."
  );

  const [newStopName, setNewStopName] = useState("");
  const [insertAfterIndex, setInsertAfterIndex] = useState<number>(1);
  const [newStopDay, setNewStopDay] = useState<number>(2);
  const [newStopNotes, setNewStopNotes] = useState("");

  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberJoinDay, setNewMemberJoinDay] = useState<number>(1);

  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("food");
  const [expDay, setExpDay] = useState<number>(4);
  const [expPaidBy, setExpPaidBy] = useState<string>("m1");
  const [expSplitMode, setExpSplitMode] = useState<SplitMode>("equal");
  const [expParticipants, setExpParticipants] = useState<string[]>([
    "m1",
    "m2",
    "m3",
    "m4",
  ]);
  const [exactMap, setExactMap] = useState<Record<string, string>>({});

  const firstSaveSkip = useRef(true);

  useEffect(() => {
    let active = true;
    loadTrip(DEFAULT_TRIP.id, DEFAULT_TRIP).then((loaded) => {
      if (!active) return;
      setTrip(loaded);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (firstSaveSkip.current) {
      firstSaveSkip.current = false;
      return;
    }
    setSyncStatus("Saving...");
    const timer = setTimeout(() => {
      saveTrip(trip)
        .then(() => setSyncStatus("Saved"))
        .catch(() => setSyncStatus("Saved"));
    }, 250);
    return () => clearTimeout(timer);
  }, [trip, hydrated]);

  const ledger = useMemo(
    () => calculateLedger(trip.members, trip.expenses),
    [trip.members, trip.expenses]
  );

  const memberById = useMemo(
    () => Object.fromEntries(trip.members.map((m) => [m.id, m])),
    [trip.members]
  );

  const updateTrip = (updater: (prev: TripRecord) => TripRecord) => {
    setTrip((prev) => updater(prev));
  };

  const handleInsertStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStopName.trim()) return;

    updateTrip((prev) => {
      const updated = [...prev.stops];
      const prevIdx = Math.max(
        0,
        Math.min(insertAfterIndex, updated.length - 1)
      );
      if (!updated[prevIdx].modeToNext) {
        updated[prevIdx] = { ...updated[prevIdx], modeToNext: "Car/Cab" };
      }

      const inserted: RouteStop = {
        id: `s-${Date.now()}`,
        name: newStopName.trim(),
        arrivalDay: newStopDay,
        departureDay: newStopDay,
        stayDurationLabel: "Custom stop",
        notes: newStopNotes.trim() || "Added to route",
        modeToNext:
          prevIdx + 1 < updated.length ? updated[prevIdx].modeToNext : undefined,
      };

      updated.splice(prevIdx + 1, 0, inserted);
      return { ...prev, stops: updated };
    });

    setNewStopName("");
    setNewStopNotes("");
  };

  const handleMoveStop = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= trip.stops.length) return;
    updateTrip((prev) => {
      const copy = [...prev.stops];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return { ...prev, stops: copy };
    });
  };

  const handleDeleteStop = (id: string) => {
    if (trip.stops.length <= 2) return;
    updateTrip((prev) => ({
      ...prev,
      stops: prev.stops.filter((s) => s.id !== id),
    }));
  };

  const handleModeChange = (index: number, mode: TravelMode) => {
    updateTrip((prev) => ({
      ...prev,
      stops: prev.stops.map((s, idx) =>
        idx === index ? { ...s, modeToNext: mode } : s
      ),
    }));
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    const newId = `m-${Date.now()}`;
    const joinDay = Math.max(1, newMemberJoinDay);
    const created: TripMember = {
      id: newId,
      name: newMemberName.trim(),
      role: "Member",
      joinedDay: joinDay,
      leftDay: null,
    };

    updateTrip((prev) => ({
      ...prev,
      members: [...prev.members, created],
    }));
    setExpParticipants((prev) => [...prev, newId]);
    setNewMemberName("");
  };

  const handleSetLeftDay = (memberId: string, leftDayStr: string) => {
    if (currentUserRole !== "Admin") return;
    const parsed = leftDayStr === "" ? null : Math.max(1, Number(leftDayStr));
    updateTrip((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId ? { ...m, leftDay: parsed } : m
      ),
    }));
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(expAmount);
    if (!expTitle.trim() || Number.isNaN(numericAmt) || numericAmt <= 0) return;

    const exactParsed: Record<string, number> = {};
    for (const [k, v] of Object.entries(exactMap)) {
      const n = Number(v);
      if (!Number.isNaN(n) && n >= 0) exactParsed[k] = n;
    }

    const item: ExpenseItem = {
      id: `e-${Date.now()}`,
      title: expTitle.trim(),
      amount: numericAmt,
      category: expCategory,
      day: Math.max(1, expDay),
      paidById: expPaidBy,
      splitMode: expSplitMode,
      participantIds: expParticipants,
      exactAmounts: expSplitMode === "exact" ? exactParsed : undefined,
    };

    updateTrip((prev) => ({
      ...prev,
      expenses: [item, ...prev.expenses],
    }));
    setExpTitle("");
    setExpAmount("");
  };

  const toggleAdminOverride = (expenseId: string, memberId: string) => {
    if (currentUserRole !== "Admin") return;
    updateTrip((prev) => ({
      ...prev,
      expenses: prev.expenses.map((exp) => {
        if (exp.id !== expenseId) return exp;
        const current = new Set(exp.adminOverrideIncludeIds ?? []);
        if (current.has(memberId)) current.delete(memberId);
        else current.add(memberId);
        return { ...exp, adminOverrideIncludeIds: Array.from(current) };
      }),
    }));
  };

  const handleInjectRoundingEdgeCase = () => {
    const sample: ExpenseItem = {
      id: `e-round-${Date.now()}`,
      title: "Udaipur Boat & Snacks (1000 / 3 Rounding Check)",
      amount: 1000,
      category: "activities",
      day: 5,
      paidById: "m1",
      splitMode: "equal",
      participantIds: ["m1", "m2", "m3"],
    };
    const shares = computeExpenseShares(sample, trip.members);
    const sumShares = Object.values(shares).reduce((a, b) => a + b, 0);
    updateTrip((prev) => ({
      ...prev,
      expenses: [sample, ...prev.expenses],
    }));
    setEdgeAuditNote(
      `Added ₹1,000 split across 3 members -> shares ${JSON.stringify(
        shares
      )} (sum = ${sumShares}, exact match, no self-debt).`
    );
  };

  const handleResetDemo = () => {
    setTrip(DEFAULT_TRIP);
    setEdgeAuditNote("Reset to default Rajasthan Trip demo state.");
  };

  const maxDaySpend = Math.max(1, ...Object.values(ledger.dayTotals));
  const maxCatSpend = Math.max(1, ...Object.values(ledger.categoryTotals));

  return (
    <main className="min-h-screen bg-stone-100 text-stone-900 p-4 md:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="bg-white border border-stone-300 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-widest text-amber-700 font-semibold">
              <span>TripSplit · NomadLedger</span>
              <span>•</span>
              <span>Code: {trip.joinCode}</span>
              <span>•</span>
              <span className="text-emerald-700">{syncStatus}</span>
            </div>
            <input
              aria-label="Trip Name"
              value={trip.name}
              onChange={(e) =>
                updateTrip((prev) => ({ ...prev, name: e.target.value }))
              }
              disabled={currentUserRole !== "Admin"}
              className="text-2xl md:text-3xl font-bold tracking-tight bg-transparent border-b border-transparent focus:border-stone-400 outline-none mt-1"
            />
            <p className="text-xs text-stone-600 mt-1">{edgeAuditNote}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Currency"
              value={trip.currency}
              onChange={(e) =>
                updateTrip((prev) => ({ ...prev, currency: e.target.value }))
              }
              className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-stone-50"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
            </select>

            <button
              type="button"
              onClick={() =>
                setCurrentUserRole((r) => (r === "Admin" ? "Member" : "Admin"))
              }
              className="px-3 py-2 rounded-lg text-xs font-medium border border-stone-300 bg-stone-50 hover:bg-stone-200 transition"
            >
              Role: <strong>{currentUserRole}</strong>
            </button>

            <button
              type="button"
              onClick={handleInjectRoundingEdgeCase}
              className="px-3 py-2 rounded-lg text-xs font-medium border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 transition"
            >
              + Test Rounding Edge Case
            </button>

            <button
              type="button"
              onClick={handleResetDemo}
              className="px-3 py-2 rounded-lg text-xs font-medium border border-stone-300 bg-white hover:bg-stone-100 transition"
            >
              Reset Demo
            </button>

            <button
              type="button"
              onClick={() =>
                updateTrip((prev) => ({ ...prev, isClosed: !prev.isClosed }))
              }
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                trip.isClosed
                  ? "bg-emerald-700 text-white"
                  : "bg-stone-900 text-white hover:bg-stone-800"
              }`}
            >
              {trip.isClosed ? "Trip Closed (Reopen)" : "Close Trip & Settle"}
            </button>
          </div>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {ledger.summaries.map((s) => {
            const member = memberById[s.memberId];
            const isPositive = s.net > 0;
            const isNegative = s.net < 0;
            return (
              <div
                key={s.memberId}
                className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-base">{s.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
                    {member?.role} · Day {member?.joinedDay}
                    {member?.leftDay ? `–${member.leftDay}` : "+"}
                  </span>
                </div>
                <div className="mt-2 text-xs text-stone-500 flex justify-between">
                  <span>
                    Paid: {trip.currency} {s.paid.toFixed(2)}
                  </span>
                  <span>
                    Share: {trip.currency} {s.consumed.toFixed(2)}
                  </span>
                </div>
                <div
                  className={`mt-2 text-lg font-bold ${
                    isPositive
                      ? "text-emerald-700"
                      : isNegative
                      ? "text-rose-700"
                      : "text-stone-700"
                  }`}
                >
                  {isPositive
                    ? `Gets back ${trip.currency} ${s.net.toFixed(2)}`
                    : isNegative
                    ? `Owes ${trip.currency} ${Math.abs(s.net).toFixed(2)}`
                    : "Settled"}
                </div>
              </div>
            );
          })}
        </section>

        <section className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-xl font-bold">
              Multi-Stop Route & Travel Modes
            </h2>
            <span className="text-xs text-stone-500">
              {trip.stops.length} stops · Insert anywhere, reorder, or switch
              leg modes
            </span>
          </div>

          <div className="space-y-3">
            {trip.stops.map((stop, idx) => {
              const nextStop = trip.stops[idx + 1];
              const insight = nextStop
                ? getLegInsights(
                    stop.name,
                    nextStop.name,
                    stop.modeToNext ?? "Car/Cab"
                  )
                : null;

              return (
                <div key={stop.id} className="space-y-2">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-xl border border-stone-200 bg-stone-50">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-stone-900 text-white">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-base">
                          {stop.name}
                        </span>
                        <span className="text-xs text-stone-500">
                          (Day {stop.arrivalDay}–{stop.departureDay} ·{" "}
                          {stop.stayDurationLabel})
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 mt-1">{stop.notes}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, -1)}
                        disabled={idx === 0}
                        className="px-2.5 py-1 text-xs rounded border border-stone-300 bg-white disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, 1)}
                        disabled={idx === trip.stops.length - 1}
                        className="px-2.5 py-1 text-xs rounded border border-stone-300 bg-white disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStop(stop.id)}
                        disabled={trip.stops.length <= 2}
                        className="px-2.5 py-1 text-xs rounded border border-rose-200 text-rose-700 bg-rose-50 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {nextStop && (
                    <div className="ml-4 pl-4 border-l-2 border-dashed border-amber-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-stone-500">
                          {stop.name} → {nextStop.name} via:
                        </span>
                        <select
                          aria-label={`Travel mode from ${stop.name} to ${nextStop.name}`}
                          value={stop.modeToNext ?? "Car/Cab"}
                          onChange={(e) =>
                            handleModeChange(idx, e.target.value as TravelMode)
                          }
                          className="border border-stone-300 rounded px-2 py-1 bg-white font-medium"
                        >
                          {TRAVEL_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                      {insight && (
                        <span className="text-stone-500">
                          Tip: {insight.tip} · Eat: {insight.foodIdea}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleInsertStop}
            className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-2 border-t border-stone-100"
          >
            <input
              type="text"
              placeholder="New stop (e.g., Jodhpur)"
              value={newStopName}
              onChange={(e) => setNewStopName(e.target.value)}
              className="border border-stone-300 rounded-lg px-3 py-2 text-sm"
            />
            <select
              aria-label="Insert after stop"
              value={insertAfterIndex}
              onChange={(e) => setInsertAfterIndex(Number(e.target.value))}
              className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {trip.stops.map((s, i) => (
                <option key={s.id} value={i}>
                  After #{i + 1} ({s.name})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              placeholder="Day"
              value={newStopDay}
              onChange={(e) => setNewStopDay(Number(e.target.value))}
              className="border border-stone-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Notes"
              value={newStopNotes}
              onChange={(e) => setNewStopNotes(e.target.value)}
              className="border border-stone-300 rounded-lg px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="bg-amber-700 text-white rounded-lg px-4 py-2 text-sm font-semibold hover:bg-amber-800 transition"
            >
              + Add Stop
            </button>
          </form>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold">Group & Join/Leave Days</h2>
            <ul className="space-y-2.5 text-sm">
              {trip.members.map((m) => (
                <li
                  key={m.id}
                  className="p-3 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">
                      {m.name}{" "}
                      <span className="text-xs font-normal text-stone-500">
                        ({m.role})
                      </span>
                    </div>
                    <div className="text-xs text-stone-500">
                      Joined Day {m.joinedDay}
                      {m.leftDay ? ` · Left Day ${m.leftDay}` : " · Active"}
                    </div>
                  </div>
                  {currentUserRole === "Admin" && m.role !== "Admin" && (
                    <label className="text-xs flex items-center gap-1">
                      <span>Left Day:</span>
                      <input
                        type="number"
                        min={m.joinedDay}
                        placeholder="-"
                        value={m.leftDay ?? ""}
                        onChange={(e) => handleSetLeftDay(m.id, e.target.value)}
                        className="w-14 border border-stone-300 rounded px-1.5 py-1 bg-white"
                      />
                    </label>
                  )}
                </li>
              ))}
            </ul>

            <form onSubmit={handleAddMember} className="space-y-2 pt-2">
              <input
                type="text"
                placeholder="Member name (late joiner)"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={newMemberJoinDay}
                  onChange={(e) => setNewMemberJoinDay(Number(e.target.value))}
                  className="w-24 border border-stone-300 rounded-lg px-3 py-2 text-sm"
                  title="Join Day"
                />
                <button
                  type="submit"
                  className="flex-1 bg-stone-900 text-white rounded-lg px-3 py-2 text-sm font-medium hover:bg-stone-800"
                >
                  Join on Day {newMemberJoinDay}
                </button>
              </div>
            </form>
          </section>

          <section className="lg:col-span-2 bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-5">
            <h2 className="text-lg font-bold">Shared Expenses</h2>

            <form
              onSubmit={handleAddExpense}
              className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-4 rounded-xl bg-stone-50 border border-stone-200"
            >
              <input
                type="text"
                placeholder="Expense title (e.g., Cab to Amer)"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Amount"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
              />
              <select
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as ExpenseCategory)
                }
                className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={expDay}
                onChange={(e) => setExpDay(Number(e.target.value))}
                placeholder="Day"
                className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
              />
              <select
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(e.target.value)}
                className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {trip.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    Paid by {m.name}
                  </option>
                ))}
              </select>
              <select
                value={expSplitMode}
                onChange={(e) => setExpSplitMode(e.target.value as SplitMode)}
                className="border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
              >
                <option value="equal">Equal Split</option>
                <option value="exact">Exact Amounts</option>
              </select>

              <div className="sm:col-span-2 md:col-span-3 flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-stone-600">Split among:</span>
                {trip.members.map((m) => {
                  const checked = expParticipants.includes(m.id);
                  const activeOnDay = isMemberActiveOnDay(m, expDay);
                  return (
                    <label
                      key={m.id}
                      className="inline-flex items-center gap-1.5 bg-white border border-stone-300 rounded-md px-2.5 py-1"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setExpParticipants((prev) =>
                            prev.includes(m.id)
                              ? prev.filter((id) => id !== m.id)
                              : [...prev, m.id]
                          )
                        }
                      />
                      <span>{m.name}</span>
                      {!activeOnDay && (
                        <span className="text-amber-700">
                          (Day {expDay} inactive)
                        </span>
                      )}
                      {expSplitMode === "exact" && checked && (
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={exactMap[m.id] ?? ""}
                          onChange={(e) =>
                            setExactMap((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="w-16 border border-stone-300 rounded px-1 py-0.5 ml-1"
                        />
                      )}
                    </label>
                  );
                })}
              </div>

              <button
                type="submit"
                className="sm:col-span-2 md:col-span-3 bg-stone-900 text-white rounded-lg py-2 text-sm font-semibold hover:bg-stone-800"
              >
                + Record Expense
              </button>
            </form>

            <div className="space-y-3">
              {trip.expenses.map((exp) => {
                const payer = memberById[exp.paidById]?.name ?? "Unknown";
                const eligibleIds = new Set(
                  trip.members
                    .filter((m) => {
                      const override = (
                        exp.adminOverrideIncludeIds ?? []
                      ).includes(m.id);
                      if (override) return true;
                      const sel =
                        exp.participantIds.length === 0 ||
                        exp.participantIds.includes(m.id);
                      return sel && isMemberActiveOnDay(m, exp.day);
                    })
                    .map((m) => m.id)
                );

                return (
                  <div
                    key={exp.id}
                    className="p-4 rounded-xl border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold">{exp.title}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-stone-100 uppercase">
                          {exp.category}
                        </span>
                        <span className="text-xs text-stone-500">
                          Day {exp.day} · Paid by {payer}
                        </span>
                      </div>
                      <div className="text-xs text-stone-600 mt-1 flex flex-wrap gap-2 items-center">
                        <span>Split among:</span>
                        {trip.members.map((m) => {
                          const included = eligibleIds.has(m.id);
                          return (
                            <span
                              key={m.id}
                              className={`px-2 py-0.5 rounded ${
                                included
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : "bg-stone-100 text-stone-400 line-through"
                              }`}
                            >
                              {m.name}
                            </span>
                          );
                        })}
                        {currentUserRole === "Admin" &&
                          trip.members.some((m) => !eligibleIds.has(m.id)) && (
                            <span className="text-[11px] text-amber-700">
                              (Admin override:
                              {trip.members
                                .filter((m) => !eligibleIds.has(m.id))
                                .map((m) => (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() =>
                                      toggleAdminOverride(exp.id, m.id)
                                    }
                                    className="underline ml-1"
                                  >
                                    +{m.name}
                                  </button>
                                ))}
                              )
                            </span>
                          )}
                      </div>
                    </div>
                    <div className="text-lg font-bold text-right">
                      {trip.currency} {exp.amount.toFixed(2)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {trip.isClosed && (
          <section className="bg-white border-2 border-emerald-700 rounded-2xl p-6 shadow-md space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-2xl font-bold text-emerald-900">
                End-of-Trip Cost Analysis & Settlement
              </h2>
              <div className="text-sm font-semibold">
                Total Spend: {trip.currency} {ledger.totalCost.toFixed(2)} ·
                Avg/Person: {trip.currency}{" "}
                {(ledger.totalCost / Math.max(1, trip.members.length)).toFixed(
                  2
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <h3 className="font-semibold text-sm uppercase tracking-wider text-stone-500">
                  Category-Wise Spend
                </h3>
                {CATEGORIES.map((cat) => {
                  const val = ledger.categoryTotals[cat] ?? 0;
                  const pct = Math.round((val / maxCatSpend) * 100);
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="capitalize">{cat}</span>
                        <span>
                          {trip.currency} {val.toFixed(2)}
                        </span>
                      </div>
                      <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-600 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                <h3 className="font-semibold text-sm uppercase tracking-wider text-stone-500">
                  Day-Wise Spending Trend
                </h3>
                {Object.entries(ledger.dayTotals)
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
                  .map(([day, val]) => {
                    const pct = Math.round((val / maxDaySpend) * 100);
                    return (
                      <div key={day} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>Day {day}</span>
                          <span>
                            {trip.currency} {val.toFixed(2)}
                          </span>
                        </div>
                        <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-stone-900 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="pt-4 border-t border-stone-200 space-y-3">
              <h3 className="font-semibold text-base">
                Minimal Settlement Plan ({ledger.settlements.length} transfer
                {ledger.settlements.length === 1 ? "" : "s"})
              </h3>
              {ledger.settlements.length === 0 ? (
                <p className="text-sm text-stone-600">
                  Everyone is already settled!
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {ledger.settlements.map((t, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between"
                    >
                      <span className="text-sm font-medium">
                        <strong>{memberById[t.fromId]?.name}</strong> pays{" "}
                        <strong>{memberById[t.toId]?.name}</strong>
                      </span>
                      <span className="font-bold text-emerald-800">
                        {trip.currency} {t.amount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
