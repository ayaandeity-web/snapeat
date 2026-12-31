"use client";
import { useEffect, useState } from "react";
import { Camera, Plus, Send, Sparkles, Trash2 } from "lucide-react";

type Item = {
  name: string; grams: number; match: string | null;
  calories: number; protein: number; carbs: number; fat: number;
};
type Entry = Item & { id: string; date: string };
type Msg = { you: string; items?: Item[]; note?: string };
type Idea = { meal: string; reason: string; calories: number };

const today = () => new Date().toLocaleDateString("en-CA");
const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const button = "flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50";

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
  const [log, setLog] = useState<Entry[]>([]);
  const [goal, setGoal] = useState(2000);
  const [ready, setReady] = useState(false);
  const [chat, setChat] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("food-log") ?? "{}");
      if (saved.log) setLog(saved.log);
      if (saved.goal) setGoal(saved.goal);
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem("food-log", JSON.stringify({ log, goal }));
  }, [log, goal, ready]);

  const eaten = log.filter((e) => e.date === today());
  const sum = (k: "calories" | "protein" | "carbs" | "fat") => eaten.reduce((s, e) => s + e[k], 0);
  const percent = Math.min(100, (sum("calories") / (goal || 1)) * 100);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy(false);
  }

  const scan = (file?: File) => file && run(async () => {
    const url = await shrink(file);
    const { items } = await api({ image: url.split(",")[1] });
    setChat((c) => [...c, { you: "📷 Photo scan", items }]);
  });

  const send = () => text.trim() && run(async () => {
    const { items } = await api({ text });
    setChat((c) => [...c, { you: text, items }]);
    setText("");
  });

  const recommend = () => run(async () => {
    const summary = eaten.map(({ name, calories, protein }) => ({ name, calories, protein }));
    const { ideas } = await api({ day: { goal, eaten: summary } });
    setIdeas(ideas);
  });

  const add = (items: Item[], index: number) => {
    const entries = items.filter((i) => i.match).map((i) => ({ ...i, id: crypto.randomUUID(), date: today() }));
    setLog((l) => [...l, ...entries]);
    setChat((c) => c.map((m, n) => (n === index ? { ...m, note: "Added to today" } : m)));
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-emerald-700 px-6 py-8 text-white">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-3xl font-bold">NutriScan</h1>
          <p className="text-emerald-100">Scan, track and plan your meals.</p>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-5 p-4 md:grid-cols-2">
        <div className="space-y-5">
          <section className={card}>
            <h2 className="text-lg font-semibold">Today’s calories</h2>
            <p className="mt-2 text-4xl font-bold">{sum("calories")} <span className="text-base font-normal text-slate-500">/ {goal} kcal</span></p>
            <div className="mt-3 h-3 rounded-full bg-slate-100">
              <div className="h-3 rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {(["protein", "carbs", "fat"] as const).map((k) => (
                <div key={k} className="rounded-xl bg-slate-50 p-2">
                  <p className="font-bold">{sum(k)} g</p>
                  <p className="text-xs capitalize text-slate-500">{k}</p>
                </div>
              ))}
            </div>
            <label className="mt-4 block text-sm text-slate-500">
              Daily goal{" "}
              <input type="number" value={goal || ""} onChange={(e) => setGoal(Number(e.target.value))} className="w-24 rounded-lg border px-2 py-1" />
            </label>
            {eaten.map((e) => (
              <div key={e.id} className="mt-2 flex justify-between border-t pt-2 text-sm">
                <span className="capitalize">{e.name} · {e.calories} kcal</span>
                <button aria-label="Remove" onClick={() => setLog((l) => l.filter((x) => x.id !== e.id))}><Trash2 size={16} /></button>
              </div>
            ))}
          </section>

          <section className={card}>
            <button className={`${button} w-full`} onClick={recommend} disabled={busy}><Sparkles size={18} /> What should I eat next?</button>
            {ideas.map((i) => (
              <div key={i.meal} className="mt-3 rounded-xl bg-emerald-50 p-3">
                <p className="font-semibold">{i.meal} · ~{i.calories} kcal</p>
                <p className="text-sm text-slate-600">{i.reason}</p>
              </div>
            ))}
          </section>
        </div>

        <section className={`${card} flex flex-col gap-3`}>
          <h2 className="text-lg font-semibold">Food assistant</h2>
          <label className={`${button} cursor-pointer`}>
            <Camera size={18} /> Scan a photo
            <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { scan(e.target.files?.[0]); e.target.value = ""; }} />
          </label>

          <div className="max-h-96 flex-1 space-y-3 overflow-y-auto">
            {chat.length === 0 && <p className="text-sm text-slate-500">Try: 2 boiled eggs, 1 cup cooked rice, 100 g chicken breast</p>}
            {chat.map((m, n) => (
              <div key={n} className="space-y-2">
                <p className="ml-auto w-fit rounded-2xl bg-emerald-600 px-4 py-2 text-white">{m.you}</p>
                <div className="rounded-2xl bg-slate-100 p-3 text-sm">
                  {m.items?.length === 0 && <p>I couldn’t find any food in that.</p>}
                  {m.items?.map((i, k) => (
                    <div key={k} className="mb-2">
                      <p className="font-semibold capitalize">{i.name} (~{i.grams} g)</p>
                      {i.match
                        ? <p>{i.calories} kcal · P {i.protein} g · C {i.carbs} g · F {i.fat} g<br /><span className="text-xs text-slate-500">USDA: {i.match}</span></p>
                        : <p>No USDA match, not counted.</p>}
                    </div>
                  ))}
                  {!!m.items?.length && (
                    <>
                      <p className="font-bold">Total: {m.items.reduce((s, i) => s + i.calories, 0)} kcal</p>
                      {m.note
                        ? <p className="text-emerald-700">{m.note}</p>
                        : <button onClick={() => add(m.items!, n)} className="mt-1 flex items-center gap-1 font-semibold text-emerald-700"><Plus size={16} /> Add to today</button>}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {busy && <p className="animate-pulse text-sm text-slate-500">Working…</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !busy && send()} placeholder="Type ingredients…" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4" />
            <button aria-label="Send" className={button} onClick={send} disabled={busy}><Send size={18} /></button>
          </div>
        </section>
      </div>
    </main>
  );
}
