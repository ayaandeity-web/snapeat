import { GoogleGenAI, Type } from "@google/genai";

export const maxDuration = 60;

const str = { type: Type.STRING };
const num = { type: Type.NUMBER };
const list = (properties: Record<string, any>) => ({
  type: Type.ARRAY,
  items: { type: Type.OBJECT, properties, required: Object.keys(properties) },
});

async function ask(parts: any[], schema: any) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const run = async (model: string) => {
    const res = await ai.models.generateContent({
      model,
      contents: parts,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        abortSignal: AbortSignal.timeout(20000),
      },
    });
    return JSON.parse(res.text ?? "[]");
  };
  try {
    return await run("gemini-3.5-flash-lite");
  } catch (e) {
    console.error("First model failed:", e);
    return await run("gemini-3.8-flash");
  }
}

async function searchUsda(name: string) {
  try {
    const res = await fetch(
      `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${process.env.USDA_API_KEY}`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: name, pageSize: 1, dataType: ["Survey (FNDDS)", "SR Legacy"] }),
      }
    );
    if (!res.ok) throw new Error(`USDA error ${res.status}`);
    return (await res.json()).foods?.[0];
  } catch (e) {
    console.error(e);
    return undefined;
  }
}

type Found = { name: string; grams: number; calories: number; protein: number; carbs: number; fat: number };

async function combine(ai: Found) {
  const food = await searchUsda(ai.name);
  const get = (id: string, fallback: number) => {
    const n = food?.foodNutrients?.find((x: any) => x.nutrientNumber === id);
    return Math.round(n ? (n.value * ai.grams) / 100 : fallback);
  };
  return {
    name: ai.name,
    grams: Math.round(ai.grams),
    match: food
      ? `USDA ${get("208", ai.calories)} kcal, Gemini ${Math.round(ai.calories)} kcal`
      : "Gemini estimate only",
    calories: get("208", ai.calories),
    protein: get("203", ai.protein),
    carbs: get("205", ai.carbs),
    fat: get("204", ai.fat),
  };
}

export async function POST(req: Request) {
  try {
    const { image, text, day } = await req.json();

    if (day) {
      const ideas = await ask(
        [{ text: `Daily calorie goal: ${day.goal}. Eaten today: ${JSON.stringify(day.eaten)}. Suggest 3 balanced options to eat next, with a short reason and approximate calories. Never advise skipping meals.` }],
        list({ meal: str, reason: str, calories: num })
      );
      return Response.json({ ideas });
    }

    const rule = "Return each food with a simple English name for a USDA search (include raw or cooked), its total weight in grams, and your estimate of calories, protein, carbs and fat for that weight. Return an empty list if there is no food.";
    const parts = image
      ? [{ inlineData: { mimeType: "image/jpeg", data: image } }, { text: rule }]
      : [{ text: `${rule}\nIngredients: ${String(text).slice(0, 500)}` }];

    const found: Found[] = await ask(parts, list({ name: str, grams: num, calories: num, protein: num, carbs: num, fat: num }));
    return Response.json({ items: await Promise.all(found.map(combine)) });
  } catch (e) {
    console.error(e);
    const message = e instanceof Error ? e.message.slice(0, 300) : "Unknown error";
    return Response.json({ error: message }, { status: 500 });
  }
}
