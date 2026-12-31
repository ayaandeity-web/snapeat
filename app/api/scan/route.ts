import { GoogleGenAI, Type } from "@google/genai";

async function lookup(name: string) {
  const res = await fetch(
    `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${process.env.USDA_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: name,
        pageSize: 1,
        dataType: ["Survey (FNDDS)", "SR Legacy"],
      }),
    }
  );
  if (!res.ok) throw new Error(`USDA error ${res.status}`);
  return (await res.json()).foods?.[0];
}

export async function POST(req: Request) {
  try {
    const { image } = await req.json();
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const result = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: [
        { inlineData: { mimeType: "image/jpeg", data: image } },
        { text: "List each food in this photo with a simple English name suitable for a USDA search, and estimate its weight in grams. Return an empty list if there is no food." },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              grams: { type: Type.NUMBER },
            },
            required: ["name", "grams"],
          },
        },
      },
    });

    const detected: { name: string; grams: number }[] = JSON.parse(result.text ?? "[]");

    const items = await Promise.all(
      detected.map(async ({ name, grams }) => {
        const food = await lookup(name);
        const get = (num: string) => {
          const n = food?.foodNutrients?.find((x: any) => x.nutrientNumber === num);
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
      })
    );

    return Response.json({ items });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Scan failed. Please try again." }, { status: 500 });
  }
}
