import { GoogleGenAI, Type } from "@google/genai";

const str = { type: Type.STRING };
const num = { type: Type.NUMBER };
const list = (properties: Record<string, any>) => ({
  type: Type.ARRAY,
  items: { type: Type.OBJECT, properties, required: Object.keys(properties) },
});

async function ask(parts: any[], schema: any) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const res = await ai.models.generateContent({
    model: "gemini-3.8-flash",
    contents: parts,
    config: { responseMimeType: "application/json", responseSchema: schema },
  });
  return JSON.parse(res.text ?? "[]");
}

async function lookup({ name, grams }: { name: string; grams: number }) {
  const res = await fetch(
    `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${process.env.USDA_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: name, pageSize: 1, dataType: ["Survey (FNDDS)", "SR Legacy"] }),
    }
  );
  if (!res.ok) throw new Error(`USDA error ${res.status}`);
  const food = (await res.json()).foods?.[0];
  const get = (id: string) => {
    const n = food?.foodNutrients?.find((x: any) => x.nutrientNumber === id);
    return Math.round(((n?.value ?? 0) * grams) / 100);
  };
  return {
    name,
    grams: Math.round(grams),
    match: food?.description ?? null,
    calories: get("208"),
    protein: get("203"),
    carbs: get("205"),
    fat: get("204"),
  };
}

export async function POST(req: Request) {
  try {
    const { image, text, day } = await req.json();

    if (day) {
      const ideas = await ask(
        [{ text: `Daily calorie goal: ${day.goal}. Eaten today: ${JSON.stringify(day.eaten)}. Suggest 3 balanced options for what to eat next, with a short reason and approximate calories. If the goal is reached, suggest light, nourishing options and never advise skipping meals.` }],
        list({ meal: str, reason: str, calories: num })
      );
      return Response.json({ ideas });
    }

    const rule = "Return each food with a simple English name for a USDA search (include raw or cooked) and its total weight in grams. Return an empty list if there is no food.";
    const parts = image
      ? [{ inlineData: { mimeType: "image/jpeg", data: image } }, { text: rule }]
      : [{ text: `${rule}\nIngredients typed by the user: ${String(text).slice(0, 500)}` }];

    const found = await ask(parts, list({ name: str, grams: num }));
    return Response.json({ items: await Promise.all(found.map(lookup)) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
