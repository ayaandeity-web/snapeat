"use client";
import { useEffect, useState } from "react";
import { Camera, Flame, Gift, Send, Sparkles, Star, Trash2, Utensils } from "lucide-react";

type Item = { name: string; grams: number; match: string | null; calories: number; protein: number; carbs: number; fat: number };
type Entry = Item & { id: string; date: string };
type Idea = { meal: string; reason: string; calories: number };
type Data = { log: Entry[]; goal: number; points: number; streak: number; last: string; vouchers: { code: string; name: string }[] };

const start: Data = { log: [], goal: 2000, points: 0, streak: 0, last: "", vouchers: [] };
const shop = [
  { name: "Free smoothie", cost: 300, icon: "🥤" },
  { name: "Salad bowl voucher", cost: 500, icon: "🥗" },
  { name: "Healthy meal voucher", cost: 900, icon: "🍱" },
];
const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toLocaleDateString("en-CA");
const card = "rounded-3xl border border-orange-100 bg-white p-5 shadow-sm";
const button = "flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-semibold text-white hover:bg-orange-700 disabled:opacity-40";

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
  const [tab, setTab] = useState<"track" | "shop">("track");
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
  const sum = (k: "calories" | "protein" | "carbs" | "fat") => eaten.reduce((s, e) => s + e[k], 0);
  const total = sum("calories");
  const goal = Math.max(1500, data.goal);
  const claimed = data.last === day();
  const onTarget = total >= goal * 0.8 && total <= goal;
  const streak = claimed || data.last === day(-1) ? data.streak : 0;
  const reward = 100 + Math.min(100, streak * 20);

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
    <main className="min-h-screen pb-10">
      <header className="bg-gradient-to-r from-orange-600 to-amber-500 p-6 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="rounded-2xl bg-white p-3 text-orange-600"><Utensils /></span>
            <h1 className="text-3xl font-black">Snap Eats</h1>
          </div>
          <div className="flex gap-4 font-semibold">
            <span className="flex items-center gap-1"><Star size={18} /> {data.points} pts</span>
            <span className="flex items-center gap-1"><Flame size={18} /> {streak} day streak</span>
          </div>
        </div>
      </header>

      <nav className="mx-auto flex max-w-5xl gap-2 p-4">
        {(["track", "shop"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-5 py-2 font-semibold capitalize ${tab === t ? "bg-slate-900 text-white" : "bg-white"}`}>{t}</button>
        ))}
      </nav>

      {tab === "track" ? (
        <div className="mx-auto grid max-w-5xl gap-5 px-4 md:grid-cols-2">
          <section className={`${card} space-y-3`}>
            <h2 className="text-lg font-bold">Today</h2>
            <p className="text-4xl font-black">{total} <span className="text-base font-normal text-slate-500">/ {goal} kcal</span></p>
            <progress value={total} max={goal} className="h-3 w-full accent-orange-600" />
            <p className="text-sm">Protein {sum("protein")} g · Carbs {sum("carbs")} g · Fat {sum("fat")} g</p>
            <label className="block text-sm text-slate-500">Daily goal (minimum 1500){" "}
              <input type="number" value={data.goal || ""} onChange={(e) => setData({ ...data, goal: Number(e.target.value) })} className="w-24 rounded-lg border px-2 py-1" />
            </label>
            {eaten.map((e) => (
              <div key={e.id} className="flex justify-between border-t pt-2 text-sm">
                <span className="capitalize">{e.name} · {e.calories} kcal</span>
                <button aria-label="Remove" onClick={() => setData((d) => ({ ...d, log: d.log.filter((x) => x.id !== e.id) }))}><Trash2 size={16} /></button>
              </div>
            ))}
            <button className={`${button} w-full`} disabled={claimed || !onTarget} onClick={claim}>
              {claimed ? "Points claimed today" : `Finish day (+${reward} pts)`}
            </button>
            <p className="text-xs text-slate-500">Unlocks between {Math.round(goal * 0.8)} and {goal} kcal. Press it after your last meal.</p>
          </section>

          <section className={`${card} space-y-3`}>
            <h2 className="text-lg font-bold">Food assistant</h2>
            <label className={`${button} cursor-pointer`}>
              <Camera size={18} /> Scan a photo
              <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { scan(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <div className="flex gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !busy && send()} placeholder="2 eggs, 1 slice bread" className="min-w-0 flex-1 rounded-xl border px-4" />
              <button aria-label="Send" className={button} disabled={busy} onClick={send}><Send size={18} /></button>
            </div>
            {busy && <p className="animate-pulse text-sm">Working…</p>}
            {error && <p className="break-words text-sm text-red-600">{error}</p>}
            {result && (
              <div className="rounded-2xl bg-orange-50 p-3 text-sm">
                {result.length === 0 && <p>No food found.</p>}
                {result.map((i, n) => (
                  <p key={n} className="mb-1 capitalize">{i.name} (~{i.grams} g): {i.match ? `${i.calories} kcal` : "no match, not counted"}</p>
                ))}
                {result.some((i) => i.match) && <button onClick={add} className="mt-2 font-bold text-orange-700">+ Add to today</button>}
              </div>
            )}
            <button className={`${button} w-full`} disabled={busy} onClick={recommend}><Sparkles size={18} /> What should I eat next?</button>
            {ideas.map((i) => (
              <div key={i.meal} className="rounded-2xl bg-green-50 p-3">
                <p className="font-semibold">{i.meal} · ~{i.calories} kcal</p>
                <p className="text-sm text-slate-600">{i.reason}</p>
              </div>
            ))}
          </section>
        </div>
      ) : (
        <div className="mx-auto grid max-w-5xl gap-5 px-4 md:grid-cols-3">
          {shop.map((s) => (
            <div key={s.name} className={`${card} space-y-2 text-center`}>
              <p className="text-5xl">{s.icon}</p>
              <p className="font-bold">{s.name}</p>
              <p className="text-sm text-slate-500">{s.cost} points</p>
              <button className={`${button} w-full`} disabled={data.points < s.cost} onClick={() => redeem(s.name, s.cost)}><Gift size={18} /> Redeem</button>
            </div>
          ))}
          <div className={`${card} md:col-span-3`}>
            <h2 className="font-bold">My vouchers</h2>
            {data.vouchers.length === 0 && <p className="text-sm text-slate-500">None yet.</p>}
            {data.vouchers.map((v) => <p key={v.code} className="mt-2">{v.name}: <b>{v.code}</b></p>)}
          </div>
        </div>
      )}
    </main>
  );
}
