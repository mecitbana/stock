// Shopresso stockroom — "read-label" Edge Function
// Reads a product photo with Claude (vision) and returns JSON for the app.
// Secret needed:  ANTHROPIC_API_KEY   (optional: CLAUDE_MODEL)
// Only signed-in app devices can call it: the caller's session is checked with Supabase Auth.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const today = () => new Date().toISOString().slice(0, 10);

function invoicePrompt(items: {id:string,name:string,unit?:string,cat?:string}[], maps: unknown[], lines?: unknown[], cats: string[] = []): string {
  const match = `Inventory list (JSON, use these ids only): ${JSON.stringify(items)}
Known mappings from earlier invoices (supplier + invoice item name -> inventory id and "per"); prefer these when the names match: ${JSON.stringify(maps)}
For EACH line choose the inventory item it is (mid) or null if it is not in the list or is not a stock item (service, delivery, deposit). Then give "per" = how many inventory units are in ONE invoice unit of that line. Examples: invoice unit "Koli" of 12 x 1 L milk, inventory unit "L" -> per 12; same koli but inventory unit "pcs"/"bottle" -> per 12; invoice "KG" and inventory "g" -> per 1000; invoice "Adet" 500 g pack and inventory "kg" -> per 0.5; same unit -> per 1. Read pack sizes from the item name (e.g. "12x1L", "6'lı", "24 adet", "1000 gr"). conf = high|medium|low.
When mid is null and the line IS a stock item (food, drink, packaging, cleaning...), also give "cat" = the best category for a NEW inventory item, chosen from this list: ${JSON.stringify(cats)} (vegetables and herbs -> vegetables, fruits -> fruits, milk/cheese/yogurt/butter/cream -> dairy, meat/chicken/fish -> meat, etc.). For services, delivery or deposits give "cat": null.`;
  if (lines) return `These are the lines of a supplier invoice for a coffee shop (already parsed, JSON): ${JSON.stringify(lines)}
${match}
Reply with ONLY JSON: {"lines":[{"i":index,"mid":"id or null","per":number,"conf":"high|medium|low","cat":"category or null"}]}`;
  return `These image(s)/document are the page(s) of ONE supplier invoice (usually Turkish: e-Fatura, e-Arşiv or paper fatura) for a coffee shop.
Read the header: supplier name (Satıcı / Ünvan), supplier tax number (VKN or TCKN), invoice number (Fatura No), invoice date (DD.MM.YYYY -> YYYY-MM-DD), currency.
Read EVERY item line in order: name exactly as printed (Mal/Hizmet), product code if any, quantity (Miktar), unit as printed (Adet, Kg, Lt, Koli, Paket, Kutu...), unit price before VAT (Birim Fiyat), discount % if any (İskonto), VAT rate % (KDV), and the line amount before VAT (Mal Hizmet Tutarı). Numbers use Turkish format: 1.234,56 = 1234.56.
Read the totals: total before VAT (Mal Hizmet Toplam / KDV Matrahı), total VAT (Hesaplanan KDV), grand total (Ödenecek Tutar / Vergiler Dahil Toplam).
${match}
Reply with ONLY JSON: {"supplier":"...","taxId":"digits or null","no":"...","date":"YYYY-MM-DD or null","currency":"TRY","net":number,"vat":number,"total":number,"lines":[{"name":"...","code":"or null","qty":number,"unit":"...","price":number,"disc":number,"vatRate":number,"net":number,"mid":"id or null","per":number,"conf":"high|medium|low","cat":"category or null"}]}`;
}

function namesPrompt(items: unknown[]): string {
  return `These are stock item names of a coffee shop and central kitchen in Istanbul (JSON, with category): ${JSON.stringify(items)}
For EACH item give its name in Arabic (ar), English (en) and Turkish (tr), short and natural, as staff would say it in that language.
Keep brand names in Latin letters exactly as written (e.g. Monin, Alpro, Lotus Biscoff), keep sizes and numbers (1 L, 250 g), translate only the generic words (e.g. "Domates Salkım" -> ar "طماطم عنقودية", en "Vine tomatoes", tr "Salkım domates"; "Whole milk" -> ar "حليب كامل الدسم", tr "Tam yağlı süt").
Reply with ONLY JSON: {"names":[{"id":"...","ar":"...","en":"...","tr":"..."}]}`;
}

function prompt(mode: string, cats: string[], items: {id:string,name:string,cat?:string}[] = []): string {
  const dateRules = `Expiry date rules: look for labels like SKT, TETT, STT, "Son tüketim tarihi", EXP, BBD, "Best before", "À consommer", "Da consumarsi", "Ten minste houdbaar tot", or an unlabelled dot-matrix/inkjet date printed on the pack. Dates are DAY first (DD.MM.YY, DD/MM/YYYY, DD MM YY). A 2-digit year means 20YY. If only month and year are shown, use the last day of that month. Ignore production dates (ÜT, PROD, MFG, L. date = lot). Today is ${today()}. Output as YYYY-MM-DD.`;
  if (mode === "expiry")
    return `This photo shows the expiry date area of a food/drink package.\n${dateRules}\nAlso read the lot/batch number if visible (L, LOT, Parti, PNO).\nReply with ONLY JSON: {"exp":"YYYY-MM-DD or null","lot":"string or null","raw":"the exact text you read"}`;
  if (mode === "match")
    return `A staff member photographed a product in a coffee shop stockroom to find it in the inventory list below. Identify which list item(s) the photo shows, using brand, product type, flavour, size and packaging. Return up to 3 ids, best first; return an empty list if nothing fits.\nInventory list (JSON): ${JSON.stringify(items)}\nIf a barcode number is readable, return it too.\nReply with ONLY JSON: {"matches":["id", ...],"confidence":"high|medium|low","read_name":"short name of what you see","barcode":"digits or null"}`;
  if (mode === "count")
    return `Count how many separate units (bottles, cartons, packs, bags, cans, boxes) of the MAIN product are visible in this stockroom photo. Count each physical unit once; include units partly hidden behind others when you can see part of them (cap, corner, edge). Do not count other different products.\nReply with ONLY JSON: {"count":number,"product":"what you counted","confidence":"high|medium|low","note":"short note, e.g. some units may be hidden"}`;
  // product
  return `This photo shows a food/drink/supply product for a coffee shop stockroom.\nReturn a short product name in this style: Brand + product + size, in Latin letters as printed (e.g. "Lotus Biscoff 250 g", "Alpro Barista Almond 1 L", "Monin Vanilla Syrup 700 ml"). Translate Turkish descriptive words to English when obvious (e.g. "Laktozsuz Süt" -> "Lactose-free Milk"), keep brand names unchanged.\nPick the best category from this list exactly: ${JSON.stringify(cats)}.\nPick the unit from: kg, g, L, mL, pcs, pack, box, bottle — for a single packaged item use "pcs".\nIf a barcode number (EAN/UPC digits) is readable, return it. If an expiry date is visible, return it.\n${dateRules}\nReply with ONLY JSON: {"name":"...","category":"...","unit":"pcs","barcode":"digits or null","exp":"YYYY-MM-DD or null","lot":"string or null"}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // allow only signed-in users of this project (not the public anon key)
    const auth = req.headers.get("Authorization") || "";
    const sbUrl = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const who = await fetch(`${sbUrl}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon } });
    if (!who.ok) return json({ error: "not signed in" }, 401);
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "ANTHROPIC_API_KEY secret is not set" }, 500);
    const { mode = "product", image, images = [], pdf, cats = [], items = [], maps = [], lines } = await req.json();
    const isInv = mode === "invoice" || mode === "lines";
    const imgs: string[] = (Array.isArray(images) && images.length ? images : image ? [image] : []).filter((x: unknown) => typeof x === "string").slice(0, 8);
    if (mode !== "lines" && mode !== "names" && !imgs.length && !pdf) return json({ error: "no image" }, 400);
    if (imgs.reduce((a, x) => a + x.length, 0) + (pdf ? String(pdf).length : 0) > 24_000_000) return json({ error: "image too large" }, 413);
    const itemList = Array.isArray(items) ? items.slice(0, 800) : [];
    const content: unknown[] = [];
    if (pdf) content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } });
    for (const im of imgs) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: im } });
    content.push({ type: "text", text: mode === "names" ? namesPrompt(itemList.map((x: {id:string,name:string,cat?:string}) => ({ id: x.id, name: x.name, cat: x.cat }))) : isInv ? invoicePrompt(itemList, Array.isArray(maps) ? maps.slice(0, 400) : [], mode === "lines" ? lines : undefined, Array.isArray(cats) ? cats.map(String).slice(0, 60) : []) : prompt(mode, cats, itemList) });

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-5-5",
        max_tokens: isInv || mode === "names" ? 8000 : 500,
        messages: [{ role: "user", content }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return json({ error: j?.error?.message || "AI request failed" }, 502);
    const text = (j.content || []).map((c: { text?: string }) => c.text || "").join("");
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return json({ error: "no JSON in reply", raw: text }, 502);
    const out = JSON.parse(m[0]);
    for (const k of Object.keys(out)) if (out[k] === "null") out[k] = null;
    if (mode === "names") { out.names = Array.isArray(out.names) ? out.names : []; return json(out); }
    if (isInv) {
      if (out.date && !/^\d{4}-\d{2}-\d{2}$/.test(out.date)) out.date = null;
      out.lines = Array.isArray(out.lines) ? out.lines : [];
      const ids = new Set(itemList.map((x: { id: string }) => String(x.id)));
      for (const l of out.lines) { if (l.mid && !ids.has(String(l.mid))) l.mid = null; l.per = Number(l.per) > 0 ? Number(l.per) : 1; if (l.mid || typeof l.cat !== "string") l.cat = null; }
      return json(out);
    }
    if (out.exp && !/^\d{4}-\d{2}-\d{2}$/.test(out.exp)) out.exp = null;
    if (mode === "count") out.count = Math.max(0, Math.round(Number(out.count) || 0));
    if (mode === "match") out.matches = Array.isArray(out.matches) ? out.matches.map(String).slice(0, 3) : [];
    if (out.barcode) out.barcode = String(out.barcode).replace(/\D/g, "") || null;
    return json(out);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
