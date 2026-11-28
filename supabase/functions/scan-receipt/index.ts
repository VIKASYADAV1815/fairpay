// Supabase Edge Function: receipt photo → { title, amount, currency, tip, lineItems }
// Deploy:  npx supabase functions deploy scan-receipt
// Secret:  npx supabase secrets set GEMINI_API_KEY=...
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DAILY_LIMIT = 20;
const usage = new Map<string, { day: string; n: number }>();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  // must be a signed-in Fairpay user
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: 'not signed in' }, 401);

  const day = new Date().toISOString().slice(0, 10);
  const u = usage.get(user.id);
  const n = u?.day === day ? u.n : 0;
  if (n >= DAILY_LIMIT) return json({ error: 'daily limit reached' }, 429);
  usage.set(user.id, { day, n: n + 1 });

  const { image, mime } = await req.json().catch(() => ({}));
  if (typeof image !== 'string' || image.length > 7_000_000) return json({ error: 'bad image' }, 400);

  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) return json({ error: 'not configured' }, 500);

  const prompt = `Read this receipt. Reply ONLY with JSON:
{"title": short merchant name, "amount": grand total as number, "currency": ISO 4217 code,
 "tip": tip as number or 0, "confidence": 0..1, "lineItems": [{"name": string, "amount": number}]}`;
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime || 'image/jpeg', data: image } }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
      }),
    },
  );
  if (!r.ok) return json({ error: 'scan failed' }, 502);
  const out = await r.json();
  try {
    const text = out?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    return json(JSON.parse(text.replace(/```json\n?|```/g, '')));
  } catch {
    return json({ error: 'unreadable' }, 502);
  }
});
