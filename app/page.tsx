"use client";
import { useEffect, useState } from "react";
import { Camera, Trash2, Utensils } from "lucide-react";

type Item = { name: string; grams: number; match: string | null; calories: number; protein: number; carbs: number; fat: number };
type Entry = Item & { id: string; date: string };
type Idea = { meal: string; reason: string; calories: number };
type Data = { log: Entry[]; goal: number; points: number; streak: number; last: string; vouchers: { code: string; name: string }[] };
type Macro = "calories" | "protein" | "carbs" | "fat";

const start: Data = { log: [], goal: 2000, points: 0, streak: 0, last: "", vouchers: [] };
const shop = {
  "Food vouchers": [
    ["🥤", "Free smoothie", 300], ["☕", "Coffee voucher", 350], ["🍎", "Fruit box", 400],
    ["🥗", "Salad bowl", 500], ["🌯", "Protein wrap", 650], ["🍱", "Healthy meal", 900],
  ],
  Merch: [
    ["🏷️", "Sticker pack", 250], ["👜", "Tote bag", 800], ["🧢", "Snap Eats cap", 1100],
    ["🍶", "Water bottle", 1200], ["👕", "Snap Eats T-shirt", 1800], ["🧥", "Snap Eats hoodie", 3000],
  ],
} as const;

const day = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString("en-CA");
};
const total = (list: Entry[], k: Macro) => list.reduce((s, e) => s + e[k], 0);

const panel = "rounded-xl border border-zinc-200 p-6";
const label = "text-xs font-medium uppercase tracking-wider text-zinc-400";
const primary = "flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-3 text-sm font-medium text-white hover:bg-zinc-700";
const outline = "rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium hover:bg-zinc-50 disabled:cursor-not-allowed disabled:text-zinc-300";

async function shrink(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * scale;
  c.height = img.height * scale;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

async function api(body: object) {
  const res = await fetch("/api/scan", { method: "POST", body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

export default function Home() {
  const [data, setData] = useState<Data>(start);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"track" | "stats" | "shop">("track");
  const [text, setText] = useState("");
  const [result, setResult] = useState<Item[] | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("snap-eats") ?? localStorage.getItem("food-log");
      if (saved) setData({ ...start, ...JSON.parse(saved) });
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) localStorage.setItem("snap-eats", JSON.stringify(data));
  }, [data, ready]);

  const eaten = data.log.filter((e) => e.date === day());
  const now = total(eaten, "calories");
  const goal = Math.max(1500, data.goal);
  const onTarget = (kcal: number) => kcal >= goal * 0.8 && kcal <= goal;
  const claimed = data.last === day();
  const streak = claimed || data.last === day(-1) ? data.streak : 0;
  const reward = 100 + Math.min(100, streak * 20);

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = day(i - 6);
    const list = data.log.filter((e) => e.date === date);
    return { date, list, kcal: total(list, "calories") };
  });
  const logged = week.filter((d) => d.list.length);
  const weekLog = week.flatMap((d) => d.list);
  const average = (k: Macro) => Math.round(total(weekLog, k) / (logged.length || 1));
  const peak = Math.max(goal, ...week.map((d) => d.kcal));

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy(false);
  }
  const scan = (file?: File) => file && run(async () => {
    const url = await shrink(file);
    setResult((await api({ image: url.split(",")[1] })).items);
  });
  const send = () => text.trim() && run(async () => {
    setResult((await api({ text })).items);
    setText("");
  });
  const recommend = () => run(async () => {
    const summary = eaten.map(({ name, calories }) => ({ name, calories }));
    setIdeas((await api({ day: { goal, eaten: summary } })).ideas);
  });
  const add = () => {
    const entries = (result ?? []).filter((i) => i.match).map((i) => ({ ...i, id: crypto.randomUUID(), date: day() }));
    setData((d) => ({ ...d, log: [...d.log, ...entries] }));
    setResult(null);
  };
  const claim = () => setData((d) => ({ ...d, points: d.points + reward, streak: streak + 1, last: day() }));
  const redeem = (name: string, cost: number) => setData((d) => ({
    ...d,
    points: d.points - cost,
    vouchers: [...d.vouchers, { name, code: "SNAP-" + crypto.randomUUID().slice(0, 6).toUpperCase() }],
  }));

  return (
    <main className="min-h-screen bg-white text-zinc-900 antialiased">
      <header className="border-b border-zinc-200">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-2 font-semibold">
            <span className="rounded-md bg-orange-600 p-1.5 text-white"><Utensils size={16} /></span>
            Snap Eats
          </div>
          <nav className="flex gap-1">
            {(["track", "stats", "shop"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 text-sm capitalize ${tab === t ? "bg-zinc-100 font-medium" : "text-zinc-500"}`}>{t}</button>
            ))}
          </nav>
          <p className="text-sm text-zinc-500">{data.points} pts · {streak} day streak</p>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-8 px-6 py-8">
        {tab === "track" && (
          <>
            <section>
              <p className={label}>Calories today</p>
              <p className="mt-2 text-7xl font-semibold tracking-tight">{now}<span className="ml-2 text-lg font-normal text-zinc-400">/ {goal}</span></p>
              <div className="mt-4 h-1.5 rounded-full bg-zinc-100">
                <div className="h-1.5 rounded-full bg-orange-600" style={{ width: `${Math.min(100, (now / goal) * 100)}%` }} />
              </div>
              <p className="mt-3 text-sm text-zinc-400">Protein {total(eaten, "protein")} g · Carbs {total(eaten, "carbs")} g · Fat {total(eaten, "fat")} g</p>
            </section>

            <div className="grid gap-8 md:grid-cols-2">
              <section className="space-y-4">
                <label className={primary}>
                  <Camera size={16} /> {busy ? "Working…" : "Scan a photo"}
                  <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { scan(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                <div className="flex gap-2">
                  <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !busy && send()} placeholder="Or type: 2 eggs, 1 slice bread" className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-3 text-sm" />
                  <button className={outline} disabled={busy} onClick={send}>Send</button>
                </div>
                {error && <p className="break-words text-sm text-red-600">{error}</p>}
                {result && (
                  <div className={panel}>
                    {result.length === 0 && <p className="text-sm">No food found.</p>}
                    {result.map((i, n) => (
                      <div key={n} className="mb-3">
                        <p className="text-sm font-medium capitalize">{i.name} · {i.match ? `${i.calories} kcal` : "not counted"}</p>
                        <p className="text-xs text-zinc-400">~{i.grams} g{i.match && ` · ${i.match}`}</p>
                      </div>
                    ))}
                    {result.some((i) => i.match) && <button className={outline} onClick={add}>Add to today</button>}
                  </div>
                )}
                <button className={`${outline} w-full`} disabled={busy} onClick={recommend}>What should I eat next?</button>
                {ideas.map((i) => (
                  <div key={i.meal} className="border-b border-zinc-200 pb-3">
                    <p className="text-sm font-medium">{i.meal} · ~{i.calories} kcal</p>
                    <p className="text-sm text-zinc-400">{i.reason}</p>
                  </div>
                ))}
              </section>

              <section className="space-y-4">
                <p className={label}>Food log</p>
                {eaten.length === 0 && <p className="text-sm text-zinc-400">Nothing logged yet.</p>}
                {eaten.map((e) => (
                  <div key={e.id} className="flex justify-between border-b border-zinc-200 pb-3 text-sm">
                    <span className="capitalize">{e.name}</span>
                    <span className="flex gap-3 text-zinc-400">{e.calories} kcal
                      <button aria-label="Remove" onClick={() => setData((d) => ({ ...d, log: d.log.filter((x) => x.id !== e.id) }))}><Trash2 size={14} /></button>
                    </span>
                  </div>
                ))}
                <label className="block text-sm text-zinc-500">Daily goal (min 1500){" "}
                  <input type="number" value={data.goal || ""} onChange={(e) => setData({ ...data, goal: Number(e.target.value) })} className="ml-2 w-24 rounded-md border border-zinc-200 px-2 py-1" />
                </label>
                <button className={`${outline} w-full`} disabled={claimed || !onTarget(now)} onClick={claim}>
                  {claimed ? "Points claimed today" : `Finish day (+${reward} pts)`}
                </button>
                <p className="text-xs text-zinc-400">Unlocks between {Math.round(goal * 0.8)} and {goal} kcal.</p>
              </section>
            </div>
          </>
        )}

        {tab === "stats" && (
          <>
            <section>
              <p className={label}>Daily average, last 7 days</p>
              <p className="mt-2 text-7xl font-semibold tracking-tight">{average("calories")}<span className="ml-2 text-lg font-normal text-zinc-400">kcal</span></p>
              <p className="mt-3 text-sm text-zinc-400">
                {logged.length} of 7 days logged · {week.filter((d) => onTarget(d.kcal)).length} on target
              </p>
            </section>
            <section className={panel}>
              <div className="flex h-48 items-end gap-3">
                {week.map((d) => (
                  <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-xs text-zinc-400">{d.kcal || ""}</span>
                    <div className={`w-full rounded-t ${onTarget(d.kcal) ? "bg-orange-600" : "bg-zinc-200"}`} style={{ height: `${(d.kcal / peak) * 70}%` }} />
                    <span className="text-xs text-zinc-500">{new Date(d.date + "T00:00").toLocaleDateString("en", { weekday: "short" })}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-zinc-400">Orange bars are days on target.</p>
            </section>
            <section className="grid grid-cols-3 gap-8">
              {(["protein", "carbs", "fat"] as const).map((k) => (
                <div key={k} className="border-t border-zinc-200 pt-4">
                  <p className={label}>Avg {k}</p>
                  <p className="mt-1 text-2xl font-semibold">{average(k)} g</p>
                </div>
              ))}
            </section>
          </>
        )}

        {tab === "shop" && (
          <>
            <section>
              <p className={label}>Your balance</p>
              <p className="mt-2 text-7xl font-semibold tracking-tight">{data.points}<span className="ml-2 text-lg font-normal text-zinc-400">pts</span></p>
            </section>
            {Object.entries(shop).map(([title, items]) => (
              <section key={title}>
                <p className={label}>{title}</p>
                <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3">
                  {items.map(([icon, name, cost]) => (
                    <div key={name} className={panel}>
                      <p className="text-3xl">{icon}</p>
                      <p className="mt-4 text-sm font-medium">{name}</p>
                      <p className="mb-4 text-sm text-zinc-400">{cost} pts</p>
                      <button className={`${outline} w-full`} disabled={data.points < cost} onClick={() => redeem(name, cost)}>Redeem</button>
                    </div>
                  ))}
                </div>
              </section>
            ))}
            <section>
              <p className={label}>My rewards</p>
              {data.vouchers.length === 0 && <p className="mt-3 text-sm text-zinc-400">None yet.</p>}
              {data.vouchers.map((v) => (
                <p key={v.code} className="flex justify-between border-b border-zinc-200 py-3 text-sm">
                  {v.name}<code className="text-zinc-500">{v.code}</code>
                </p>
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
