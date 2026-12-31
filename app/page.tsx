"use client";
import { useState } from "react";
import { Camera } from "lucide-react";

type Item = {
  name: string; grams: number; match: string | null;
  calories: number; protein: number; carbs: number; fat: number;
};

async function shrink(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * scale;
  c.height = img.height * scale;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

export default function Home() {
  const [preview, setPreview] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState("");

  async function scan(file?: File) {
    if (!file) return;
    setItems([]);
    setStatus("Scanning...");
    try {
      const url = await shrink(file);
      setPreview(url);
      const res = await fetch("/api/scan", {
        method: "POST",
        body: JSON.stringify({ image: url.split(",")[1] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems(data.items);
      setStatus(data.items.length ? "" : "No food found.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-3xl font-bold text-emerald-700">Food Scanner</h1>
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 p-4 font-semibold text-white">
        <Camera /> Take or upload a photo
        <input type="file" accept="image/*" hidden onChange={(e) => scan(e.target.files?.[0])} />
      </label>
      {preview && <img src={preview} alt="Your food" className="rounded-xl" />}
      <p>{status}</p>
      {items.map((i, n) => (
        <div key={n} className="rounded-xl bg-white p-4 shadow">
          <h2 className="font-semibold capitalize">{i.name} (~{i.grams} g)</h2>
          {i.match ? (
            <>
              <p>{i.calories} kcal · Protein {i.protein} g · Carbs {i.carbs} g · Fat {i.fat} g</p>
              <p className="text-xs text-gray-500">USDA match: {i.match}</p>
            </>
          ) : (
            <p>No USDA match found.</p>
          )}
        </div>
      ))}
      {items.length > 0 && (
        <p className="font-bold">
          Total: {items.reduce((s, i) => s + i.calories, 0)} kcal (estimate)
        </p>
      )}
    </main>
  );
}
