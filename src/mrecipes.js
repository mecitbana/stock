/* ===================== MENU RECIPES (5.6.0) =====================
   One recipe per product sold in Simpra: which stock materials, and how much, go into ONE sold item.
   Quantities are in the material's recipe unit (g / ml / pcs); "rper" says how many recipe units are in one stock unit
   (e.g. milk: stock unit pcs = 1 L carton, recipe unit ml, rper 1000). Cost per item = Σ qty × cost / rper.
   Stored in collection 'mrecipes' (separate from the old central-kitchen 'recipes'). */
const MENU_TXT=`@@MENU@@`;
/* only drinks prepared at the bar get a recipe; add-ons (EKSTRA), desserts, bottled drinks, food and retail beans are bought ready and leave stock one by one */
const MR_DRINKS=['MATCHA','SICAK KAHVELER','SOGUK KAHVELER','POUR-OVER V60','CAY VS.','BITKI CAYLAR RONNEFELDT',"SMOOTHIE'LER",'GINGER BREAD COLLECTION'];
const MENU_ALL=(()=>{let g='';const out=[];for(const ln of MENU_TXT.split('\n')){const s=ln.trim();if(!s)continue;if(s[0]==='#'){g=s.slice(1);continue}const [n,q]=s.split('^');out.push({name:n.trim(),grp:g,sold:num(q)})}return out})();
const MENU_LIST=MENU_ALL.filter(p=>MR_DRINKS.includes(p.grp));
const RUNITS=['g','ml','pcs'];
const mrMoney=x=>x?'₺'+fmt(x):'·';
/* recipe unit of a material, guessed from its stock unit and name when not set */
function ruGuess(m){const u=String(m.unit||'').toLowerCase(),n=String(m.name||'');
  if(u==='g'||u==='gr')return{ru:'g',rper:1};if(u==='ml')return{ru:'ml',rper:1};
  if(u==='kg')return{ru:'g',rper:1000};if(u==='l'||u==='lt'||u==='litre'||u==='liter')return{ru:'ml',rper:1000};
  let x;
  if(x=n.match(/(\d+(?:[.,]\d+)?)\s*(?:L|lt|litre|liter)\b/i)){const v=num(x[1].replace(',','.'));if(v>0&&v<30)return{ru:'ml',rper:Math.round(v*1000)}}
  if(x=n.match(/(\d+)\s*ml\b/i))return{ru:'ml',rper:num(x[1])};
  if(x=n.match(/(\d+)\s*(?:g|gr)\b/i))return{ru:'g',rper:num(x[1])};
  if(x=n.match(/(\d+(?:[.,]\d+)?)\s*kg\b/i))return{ru:'g',rper:Math.round(num(x[1].replace(',','.'))*1000)};
  if(x=n.match(/pack\s*(\d+)|\((\d+)\s*pcs/i))return{ru:'pcs',rper:num(x[1]||x[2])};
  if(/monin/i.test(n)&&/sauce/i.test(n))return{ru:'ml',rper:1890};
  if(/monin/i.test(n)&&/pure|purée/i.test(n))return{ru:'ml',rper:1000};
  if(/monin/i.test(n))return{ru:'ml',rper:700};
  if(/condense/i.test(n))return{ru:'g',rper:397};
  if(/monbana/i.test(n))return{ru:'g',rper:1000};
  return{ru:'pcs',rper:1}}
const mRU=m=>m&&m.ru?{ru:m.ru,rper:num(m.rper)||1}:ruGuess(m||{});
const mrLineCost=l=>{const m=get('materials',l.mid);if(!m)return 0;const r=mRU(m);return num(l.qty)*num(m.cost)/(r.rper||1)};
const mrCost=r=>(r.lines||[]).reduce((a,l)=>a+mrLineCost(l),0);
const mrNoPrice=r=>(r.lines||[]).some(l=>{const m=get('materials',l.mid);return !m||!num(m.cost)});
const mrState=r=>!(r.lines||[]).length?'empty':r.ok?'ok':'draft';
const mrShort=n=>String(n||'').replace(/\s*\(.*?\)\s*/g,' ').replace(/\b(\d+)\s*(L|ml|g|gr|kg)\b/gi,'').replace(/\s+/g,' ').trim().slice(0,26);

/* ---- proposed recipes (drafts the team reviews) ---- */
function mrPropose(name){
  const ms=list('materials');const F=re=>{const m=ms.find(x=>re.test(x.name));return m?m.id:null};
  const A={esp:F(/SPADA Motion/i),milk:F(/Mis Milk 3\.1/i)||F(/Mis Full UHT/i),oat:F(/Oatly Barista Edition 1 ?L/i),coco:F(/Alpro Barista Coconut/i),alm:F(/Alpro Barista Almond/i),lf:F(/Sütaş Lactose/i)||F(/Lactose-free/i),
    matcha:F(/Ceremonial Matcha 1000/i),turk:F(/Türk Kahvesi/i),filt:F(/Raku Nicaragua Natural/i),c8:F(/paper cup 8 oz/i),c12:F(/paper cup 12 oz/i),p14:F(/plastic cup 14 oz/i),l8:F(/lid 8 oz/i),l12:F(/lid 12 oz/i),l14:F(/lid 14 oz/i),straw:F(/Tipa/i),vfil:F(/V60 filter/i),
    van:F(/Monin vanilla/i),car:F(/Monin caramel/i),cb:F(/Creme Brulee/i),tof:F(/Toffee Nut/i),map:F(/maple spice/i),marsh:F(/toasted marshmallow/i),ban:F(/Monin banana/i),blue:F(/Monin blueberry/i),straws:F(/strawberry sauce/i),mango:F(/mango pure/i),pass:F(/passion fruit/i),pine:F(/Monin pineapple/i),tira:F(/Monin tiramisu/i),yuzu:F(/Monin yuzu/i),wch:F(/Monin white chocolate/i),dch:F(/Monin dark chocolate/i),lotus:F(/Biscoff Smooth/i),pist:F(/Pistachio sauce/i),cond:F(/Condense milk/i),hotch:F(/Monbana/i),
    haraz:F(/Yemen Haraz/i),hambela:F(/Hambela/i),hermosa:F(/Hermosa/i)};
  const L=(k,q)=>A[k]?[{mid:A[k],qty:q}]:[];
  const n=name.toUpperCase().replace(/İ/g,'I'),is8=/8\s?OZ/.test(n),iced=/ICED|ICE |COLD|SOGUK|FRAPPE|FRAPPUCINO|CHURCHILL|TONIK|MOJITO|LEMONADE|SMOOTHIE|SHAKE|BREEZE/.test(n);
  const hot8=[...L('c8',1),...L('l8',1)],hot12=[...L('c12',1),...L('l12',1)],ice=[...L('p14',1),...L('l14',1),...L('straw',1)];
  const cup=iced?ice:is8?hot8:hot12;
  const fl=()=>/BRULEE|BRÛLÉE/.test(n)?L('cb',20):/STRAWBERRY|CILEK/.test(n)?L('straws',30):/VANILLA/.test(n)?L('van',20):/MANGO/.test(n)?L('mango',30):/MARSHMALLOW/.test(n)?L('marsh',20):/BLUEBERRY/.test(n)?L('blue',20):/CARAMEL|KARAMEL|DULCE/.test(n)?L('car',20):/LOTUS|BISCOFF/.test(n)?L('lotus',20):/BANANA/.test(n)?L('ban',20):/TIRAMISU/.test(n)?L('tira',20):/TOFFE/.test(n)?L('tof',20):/MAPLE/.test(n)?L('map',20):/PASSION/.test(n)?L('pass',20):/WHITE (MOCHA|CHOC)/.test(n)?L('wch',25):/PISTACHIO|FISTIK/.test(n)?L('pist',20):[];
  /* add-ons (EKSTRA) */
  if(/^OAT MILK/.test(n))return L('oat',200);if(/^COCNUT MILK|^COCONUT MILK/.test(n))return L('coco',200);if(/^ALMOND MILK/.test(n))return L('alm',200);
  if(/^LAKTOZSUZ/.test(n))return L('lf',200);if(/^NORMAL MILK|^EKSTRA SUT/.test(n))return L('milk',200);
  if(/EXTRA ESPRESSO SHOT/.test(n))return L('esp',9);if(/EXTRA MATCHA SHOT|^MATCHA SHOT/.test(n))return L('matcha',2);
  if(/SPANISH SURUBU/.test(n))return L('cond',20);if(/^COLD FOAM/.test(n))return[...L('milk',50),...L('van',10)];
  if(/SYRUP|SURUBU/.test(n)){const f=fl();return f.length?[{...f[0],qty:15}]:L('van',15)}
  if(/^EKSTRA CIKOLATA/.test(n))return L('dch',15);
  /* coffee */
  if(/MATCHA|CLOUD/.test(n)&&!/COFFE/.test(n))return[...L('matcha',4),...L(/COCNUT|COCONUT|COLLADA/.test(n)?'coco':'milk',200),...fl(),...ice];
  if(/TURK KAHVESI/.test(n))return L('turk',7);
  if(/HARAZ/.test(n))return[...L('haraz',18),...L('vfil',1)];if(/HAMBELA/.test(n))return[...L('hambela',18),...L('vfil',1)];
  if(/V ?60/.test(n))return[...L('filt',18),...L('vfil',1),...(iced?ice:[])];
  if(/FILTER COFFEE/.test(n))return[...L('filt',is8?13:18),...cup];
  if(/HOT CHOCOLATE/.test(n))return[...L('hotch',30),...L('milk',220),...hot12];
  if(/^ESPRESSO|SALVADOR ESPRESSO/.test(n))return L('esp',18);
  if(/ICED ESPRESSO|TONIK ESPRESSO/.test(n))return[...L('esp',18),...ice];
  if(/AMERICANO/.test(n))return[...L('esp',18),...cup];
  if(/CORTADO/.test(n))return[...L('esp',18),...L('milk',60)];
  if(/FLAT WHITE/.test(n))return[...L('esp',18),...L('milk',130),...hot8];
  if(/CAPPUCCINO/.test(n))return[...L('esp',18),...L('milk',is8?150:220),...cup];
  if(/MOCHA/.test(n)&&!/WHITE/.test(n))return[...L('esp',18),...L('milk',iced?180:is8?170:240),...L('dch',25),...cup];
  if(/SPANISH LATTE|SPANSH LATTE/.test(n))return[...L('esp',18),...L('milk',iced?180:is8?170:240),...L('cond',30),...cup];
  if(/LATTE|^RAF|CHURCHILL|SIGNATURE/.test(n))return[...L('esp',18),...L('milk',iced?180:is8?170:240),...fl(),...cup];
  if(/AFFOGATO/.test(n))return L('esp',18);
  if(/COLD BREW/.test(n))return[...L('filt',25),...ice];
  /* drinks bought ready / desserts / food: one stock item per sale, matched by name */
  const D=[[/ULUDAGI SU$/,/Uludağ Premium 400/],[/MINIRALLI SU/,/Uludag miniral/],[/SPRITE/,/Sprite/],[/FOCO/,/Foco/],
    [/^HONEY CAKE$/,/^Honey Cake/],[/CHOCOLATE BLUEBERRY HONEY/,/Chocolate Blueberry Honey/],[/NAPOLYON PASTASI/,/Napoleon Cake/],[/LOTUS CHEESECAKE/,/Lotus Cheesecake/],[/HAVUCLU PASTA/,/Carrot Cake/],
    [/CARAMELLI BALLI/,/Karamelli Balli/],[/PROFITEROL/,/Profiteroles/],[/FERRERO/,/Ferrero/],[/LIME CAKE/,/Lime cake/],[/FRAMBUAZLI/,/Raspberry Chocolate/],[/BISCOFF ROLL/,/Biscoff Roll/],
    [/OREO/,/Oreo/],[/FRAMBINI/,/Frambini/],[/KINDER/,/Kinder/],[/COCO BOUNTY/,/Coco bounty/],[/PUMPKIN PLEASE/,/Pumpkin Please/],[/^CINNAMON ROLL/,/^Cinnamon Roll/],[/SANTA/,/Santa/],
    [/^SPOONFUL/,/Spoonful/],[/GRANOLA BOWL/,/Granola Bowl/],[/LOTUS EKLER/,/Lotus ekler/],[/^EKLER/,/Éclair|Eclair/],[/SAN SEBESTIAN/,/San Sebastian/],[/^TIRAMISU$/,/^Tiramisu/],[/SNICKERS CAKE/,/Snickers Pasta/],
    [/MANGO GARNOLA/,/Mango Granola/],[/KARAMELLI TARÇINLI|KARAMELLI TARCINLI/,/Caramel Cinnamon Roll/],[/FISTIK HINDI/,/Fıstıklı Hindi/],[/GOLDEN GARDEN/,/جولدين جاردن/]];
  for(const [a,b] of D)if(a.test(n))return L2(F(b));
  return[];
  function L2(id){return id?[{mid:id,qty:1}]:[]}}

/* one-time setup: a recipe for every menu product, recipe units on materials, old kitchen recipes removed (kept in history) */
function mrSeed(){
  if(!isAdmin())return;
  if(!confirm(T3('سأنشئ وصفة لكل منتج من منتجات المنيو (كمسودة للمراجعة)، وأحذف وصفات المطبخ المركزي القديمة. متابعة؟','Create a draft recipe for every menu product and remove the old central-kitchen recipes?','Her menü ürünü için taslak reçete oluşturulsun ve eski merkez mutfak reçeteleri kaldırılsın mı?')))return;
  let units=0;for(const m of list('materials'))if(!m.ru){const g=ruGuess(m);put('materials',{...m,ru:g.ru,rper:g.rper,ruAuto:1});units++}
  const have=new Set(list('mrecipes').map(r=>normName(r.name)));let made=0,filled=0;
  for(const p of MENU_LIST){if(have.has(normName(p.name)))continue;const lines=mrPropose(p.name);put('mrecipes',{name:p.name,grp:p.grp,sold:p.sold,lines,ok:false,note:''});have.add(normName(p.name));made++;if(lines.length)filled++}
  let gone=0;for(const r of list('recipes')){del('recipes',r.id);gone++}
  logAudit('menu recipes created',`${made} recipes (${filled} with a proposal), ${units} material units, ${gone} kitchen recipes removed`);
  toast(T3(`أُنشئت ${made} وصفة — ${filled} منها بمقترح جاهز`,`${made} recipes created — ${filled} with a proposal`,`${made} reçete oluşturuldu — ${filled} öneriyle`));render()}


/* ---- ready products (desserts, bottled drinks, food): no recipe — one sold item = one piece of a stock item.
   A cake bought whole: stock unit = the cake, "pieces per unit" = slices, so cost per slice = cake cost / slices. ---- */
const MR_READY=['SWEETS','Beverages','SALATA,SANDVIC VS.'];
const READY_CATS=['Desserts & cakes','Bakery & desserts','Fresh food','Beverages','Frozen food','Bread'];
const mrTok=s=>normName(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').split(/[^a-z0-9\u0600-\u06ff]+/).filter(w=>w.length>=4&&!['pasta','pastasi','cake','keki','cookie','with','sandvic','sandviç'].includes(w));
function mrReadyMid(name){const p=mrPropose(name);if(p.length===1&&num(p[0].qty)===1){const m=get('materials',p[0].mid);if(m&&READY_CATS.includes(m.cat))return m.id}
  const tk=mrTok(name);if(!tk.length)return '';let best='',sc=0;
  for(const m of list('materials')){if(!READY_CATS.includes(m.cat))continue;const mt=mrTok(m.name);if(!mt.length)continue;const eq=(a,b)=>a===b||(a.length>=5&&b.length>=5&&(a.startsWith(b)||b.startsWith(a)));const n=tk.filter(w=>mt.some(x=>eq(x,w))).length;const cov=Math.min(n/tk.length,n/mt.length);if(cov>=0.6&&cov>sc){sc=cov;best=m.id}}
  return sc?best:''}
const mrReadyCost=r=>{const m=r.lines&&r.lines[0]&&get('materials',r.lines[0].mid);return m?num(m.cost)/(m.ru==='pcs'?num(m.rper)||1:1):0};
function mrSeedReady(){if(!isAdmin())return;
  const have=new Set(list('mrecipes').map(r=>normName(r.name)));let made=0,linked=0;
  for(const p of MENU_ALL.filter(x=>MR_READY.includes(x.grp))){if(have.has(normName(p.name)))continue;const mid=mrReadyMid(p.name);
    put('mrecipes',{kind:'ready',name:p.name,grp:p.grp,sold:p.sold,lines:mid?[{mid,qty:1}]:[],ok:false,note:''});have.add(normName(p.name));made++;if(mid)linked++}
  logAudit('ready products listed',`${made} products, ${linked} linked to stock items`);
  toast(T3(`أُضيف ${made} منتجاً — ${linked} منها مربوط بمادة في المخزن`,`${made} products added — ${linked} linked to a stock item`,`${made} ürün eklendi — ${linked} stok kalemine bağlı`));render()}
function mrReadyForm(id){const src=id?get('mrecipes',id):null;const r=src?{...src}:{kind:'ready',name:'',grp:'SWEETS',sold:0,lines:[],ok:false,note:''};
  let mid=(r.lines&&r.lines[0]&&r.lines[0].mid)||'';const ms=list('materials').filter(m=>READY_CATS.includes(m.cat)).sort(byCat);const others=list('materials').filter(m=>!READY_CATS.includes(m.cat)&&m.cat!==PCAT).sort(byCat);const pr=canPrice();
  const draw=()=>{const m=mid?get('materials',mid):null;const per=m?(m.ru==='pcs'?num(m.rper)||1:1):1;
   modal(`<h2>🍰 ${id?esc(r.name):T3('منتج جاهز جديد','New ready product','Yeni hazır ürün')}</h2>
   <div class="f2"><label>${T3('اسم المنتج كما في Simpra','Product name as in Simpra','Simpra\'daki ürün adı')} *<input id="rd_n" value="${esc(r.name)}"></label><label>${T3('المجموعة','Group','Grup')}<input id="rd_g" value="${esc(r.grp||'')}"></label></div>
   <label>${T3('المادة في المخزن','Stock item','Stok kalemi')}<select id="rd_m"><option value="">— ${T3('اختر','Choose','Seç')} —</option>${ms.map(x=>`<option value="${x.id}" ${x.id===mid?'selected':''}>${esc(x.name)}</option>`).join('')}${others.length?`<optgroup label="${T3('مواد أخرى','Other items','Diğer')}">${others.map(x=>`<option value="${x.id}" ${x.id===mid?'selected':''}>${esc(x.name)}</option>`).join('')}</optgroup>`:''}</select></label>
   ${m?`<label>${T3(`كم قطعة تُباع من ${'1 '+(m.unit||'')} (مثلاً قالب الكيك = 12 قطعة؛ القطعة الجاهزة = 1)`,`How many sold pieces in 1 ${m.unit||''} (a whole cake = e.g. 12 slices; a single piece = 1)`,`1 ${m.unit||''} kaç satış parçası`)}<input id="rd_per" type="number" step="any" inputmode="decimal" value="${per}"></label>
    ${pr?`<p><b>${T3('تكلفة القطعة','Cost per piece','Parça maliyeti')}: ${num(m.cost)?mrMoney(Math.round(num(m.cost)/per*100)/100):'⚠️ '+T3('لا سعر للمادة بعد','no price yet','fiyat yok')}</b> <small class="sub">(${mrMoney(num(m.cost))} ÷ ${fmt(per)})</small></p>`:''}`:''}
   <label>${T3('ملاحظة','Note','Not')}<input id="rd_note" value="${esc(r.note||'')}"></label>
   <label class="chk"><input type="checkbox" id="rd_ok" ${r.ok?'checked':''}> ${T3('الربط صحيح (مُراجع)','The link is correct (reviewed)','Bağlantı doğru')}</label>
   <div class="row" style="margin-top:12px;gap:8px">${id&&isAdmin()?`<button type="button" class="btn d" id="rd_del">${T3('حذف','Delete','Sil')}</button>`:''}<span class="sp"></span><button type="button" class="btn" id="rd_cx">${T3('إلغاء','Cancel','İptal')}</button><button type="button" class="btn p" id="rd_sv">${T3('حفظ','Save','Kaydet')}</button></div>`,()=>{
    const pull=()=>{r.name=$('#rd_n').value.trim();r.grp=$('#rd_g').value.trim();r.note=$('#rd_note').value.trim();r.ok=$('#rd_ok').checked};
    $('#rd_m').onchange=e=>{pull();mid=e.target.value;draw()};$('#rd_cx').onclick=closeModal;
    const dl=$('#rd_del');if(dl)dl.onclick=()=>{if(!confirm(T3('حذف هذا المنتج من القائمة؟','Remove this product from the list?','Listeden kaldırılsın mı?')))return;del('mrecipes',id);logAudit('ready product removed',r.name);closeModal();render()};
    $('#rd_sv').onclick=()=>{pull();if(!r.name)return toast(T3('اكتب اسم المنتج','Enter the product name','Ürün adını yazın'));
      if(r.ok&&!mid)return toast(T3('اختر المادة قبل الاعتماد','Choose the stock item first','Önce stok kalemini seçin'));
      if(mid){const m=get('materials',mid);const pe=num(($('#rd_per')||{}).value)||1;if(m&&!(m.ru==='pcs'&&num(m.rper)===pe))put('materials',{...m,ru:'pcs',rper:pe,ruAuto:0})}
      const o=src?{...src}:{sold:0,kind:'ready'};Object.assign(o,{name:r.name,grp:r.grp,lines:mid?[{mid,qty:1}]:[],ok:r.ok,note:r.note,by:user?.name});put('mrecipes',o);logAudit(id?'ready product edited':'ready product added',r.name);closeModal();toast(t('saved'));render()}})};
  draw()}

V.mrecipes=el=>{if(!(can('prod')||isAdmin()))return V.home(el);
  const st=vstate,q=normName(st.q||''),f=st.f||'',g=st.g||'';const pr=canPrice();
  const K=st.k||'drink',RD=K==='ready';
  const all=list('mrecipes').filter(r=>RD?r.kind==='ready':r.kind!=='ready').sort((a,b)=>num(b.sold)-num(a.sold)||a.name.localeCompare(b.name));
  const grps=[...new Set(all.map(r=>r.grp||'—'))];
  const rs=all.filter(r=>(!q||normName(r.name).includes(q))&&(!f||mrState(r)===f)&&(!g||(r.grp||'—')===g));
  const cnt=k=>all.filter(r=>mrState(r)===k).length;
  const chip=r=>{const s=mrState(r);return s==='ok'?`<span class="tag g">✓ ${T3('مُراجعة','Reviewed','Kontrol edildi')}</span>`:s==='draft'&&RD?`<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;background:#fff1c7;color:#8a5a00">${T3('مربوط — راجعه','Linked — check','Bağlı — kontrol')}</span>`:s==='empty'&&RD?`<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;background:#fde0dc;color:#a3261a">${T3('غير مربوط','Not linked','Bağlı değil')}</span>`:s==='draft'?`<span class="tag a">${T3('مقترحة — راجعها','Proposed — check','Öneri — kontrol et')}</span>`:`<span class="tag r">${T3('فارغة','Empty','Boş')}</span>`};
  const sum=r=>(r.lines||[]).map(l=>{const m=get('materials',l.mid);return m?`${esc(mrShort(m.name))} ${fmt(l.qty)}${mRU(m).ru==='pcs'?'':mRU(m).ru}`:''}).filter(Boolean).join(' · ');
  el.innerHTML=`<div class="row noprint" style="gap:8px;margin-bottom:10px"><button class="btn ${!RD?'p':''}" data-mk="drink">☕ ${T3('المشروبات (وصفات)','Drinks (recipes)','İçecekler (reçeteler)')}</button><button class="btn ${RD?'p':''}" data-mk="ready">🍰 ${T3('الحلويات والمنتجات الجاهزة','Desserts & ready products','Tatlılar ve hazır ürünler')}</button></div>`+(RD?head('🍰 '+T3('الحلويات والمنتجات الجاهزة','Desserts & ready products','Tatlılar ve hazır ürünler'),T3('بلا وصفة: كل قطعة مباعة = قطعة من مادة في المخزن. الكيك الكامل: تكلفة القالب ÷ عدد القطع = تكلفة القطعة.','No recipe: each sold piece = one piece of a stock item. Whole cake: cake cost ÷ slices = cost per slice.','Reçetesiz: her satış = stok kaleminden bir parça.')):head('🍽️ '+t('mrecipes'),T3('لكل منتج يُباع في Simpra وصفة: المواد وكميتها لقطعة واحدة مباعة. منها نحسب تكلفة كل منتج واستهلاك المواد من المبيعات.','Every product sold in Simpra has a recipe: the materials and amounts for ONE sold item. It gives each product\'s cost and the materials used by sales.','Simpra\'da satılan her ürünün reçetesi: BİR satış için malzemeler ve miktarlar.')))+
  `<div class="card"><div class="row" style="flex-wrap:wrap;gap:8px">${isAdmin()&&!RD&&!all.length?`<button class="btn p" id="mr_seed">✨ ${T3('أنشئ وصفة لكل منتجات المنيو','Create a recipe for every menu product','Tüm menü ürünleri için reçete oluştur')}</button>`:''}${isAdmin()&&RD&&!all.length?`<button class="btn p" id="mr_seedr">✨ ${T3('أنشئ قائمة الحلويات والمنتجات الجاهزة','Create the list of desserts & ready products','Tatlı ve hazır ürün listesini oluştur')}</button>`:''}${isAdmin()?`<button class="btn" id="mr_new">+ ${T3('منتج جديد','New product','Yeni ürün')}</button>`:''}<span class="sp"></span><input id="mr_q" placeholder="${T3('بحث…','Search…','Ara…')}" value="${esc(st.q||'')}" style="width:auto;min-width:150px"></div>
   ${all.length?`<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">${[['',T3('الكل','All','Tümü'),all.length],['draft',T3('تحتاج مراجعة','To check','Kontrol'),cnt('draft')],['empty',T3('فارغة','Empty','Boş'),cnt('empty')],['ok',T3('مُراجعة','Reviewed','Kontrol edildi'),cnt('ok')]].map(([k,lb,n])=>`<button class="btn sm ${f===k?'p':''}" data-mrf="${k}">${lb} (${n})</button>`).join('')}
    <select id="mr_g" style="width:auto"><option value="">${T3('كل المجموعات','All groups','Tüm gruplar')}</option>${grps.map(x=>`<option ${g===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div>
    <p class="sub" style="margin-top:8px">${T3(`مُراجعة ${cnt('ok')} من ${all.length} — ابدأ بالأكثر مبيعاً (أعلى القائمة).`,`${cnt('ok')} of ${all.length} reviewed — start with the best sellers (top of the list).`,`${all.length} reçeteden ${cnt('ok')} kontrol edildi.`)}</p>`:''}</div>
  ${all.length?`<div class="card"><div class="scroll"><table class="stack"><thead><tr><th>${T3('المنتج','Product','Ürün')}</th><th>${RD?T3('المادة في المخزن','Stock item','Stok kalemi'):T3('المواد لكل قطعة','Materials per item','Ürün başına malzeme')}</th><th class="n">${T3('مبيع 2026','Sold 2026','2026 satış')}</th>${pr?`<th class="n">${RD?T3('تكلفة القطعة','Cost per piece','Parça maliyeti'):T3('تكلفة المواد','Material cost','Malzeme maliyeti')}</th>`:''}<th></th></tr></thead><tbody>
   ${rs.map(r=>`<tr data-mr="${r.id}" style="cursor:pointer"><td><b>${esc(r.name)}</b><br><small class="sub">${esc(r.grp||'')}</small></td><td><small>${RD?(()=>{const m=r.lines&&r.lines[0]&&get('materials',r.lines[0].mid);return m?esc(m.name)+(m.ru==='pcs'&&num(m.rper)>1?` · 1 ${esc(m.unit||'')} = ${fmt(m.rper)} ${T3('قطعة','pcs','adet')}`:''):'—'})():(sum(r)||'—')}</small></td><td class="n">${fmt(num(r.sold))}</td>${pr?`<td class="n">${(r.lines||[]).length?mrMoney(Math.round((RD?mrReadyCost(r):mrCost(r))*100)/100)+(mrNoPrice(r)?' <small title="price missing">⚠️</small>':''):'·'}</td>`:''}<td>${chip(r)}</td></tr>`).join('')||`<tr><td>${t('empty')}</td></tr>`}</tbody></table></div></div>`:''}`;
  const sb=$('#mr_seed');if(sb)sb.onclick=mrSeed;const sr=$('#mr_seedr');if(sr)sr.onclick=mrSeedReady;const nb=$('#mr_new');if(nb)nb.onclick=()=>RD?mrReadyForm(null):mrForm(null);
  el.querySelectorAll('[data-mk]').forEach(b=>b.onclick=()=>{vstate={k:b.dataset.mk};render()});
  $('#mr_q').oninput=e=>{vstate.q=e.target.value;clearTimeout(V.mrecipes.t);V.mrecipes.t=setTimeout(()=>{render();const i=$('#mr_q');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)};
  el.querySelectorAll('[data-mrf]').forEach(b=>b.onclick=()=>{vstate.f=b.dataset.mrf;render()});const gs=$('#mr_g');if(gs)gs.onchange=e=>{vstate.g=e.target.value;render()};
  el.querySelectorAll('[data-mr]').forEach(tr=>tr.onclick=()=>RD?mrReadyForm(tr.dataset.mr):mrForm(tr.dataset.mr))};

function mrForm(id){
  const src=id?get('mrecipes',id):null;const r=src?{...src,lines:(src.lines||[]).map(l=>({...l}))}:{name:'',grp:'',sold:0,lines:[],ok:false,note:''};
  if(!r.lines.length)r.lines.push({mid:'',qty:0});
  const ms=list('materials').filter(m=>m.cat!==PCAT).sort(byCat);const pr=canPrice();
  const draw=()=>{const tot=mrCost(r);
   modal(`<h2>🍽️ ${id?esc(r.name):T3('منتج جديد','New product','Yeni ürün')}</h2>
   <div class="f2"><label>${T3('اسم المنتج كما في Simpra','Product name as in Simpra','Simpra\'daki ürün adı')} *<input id="mr_n" value="${esc(r.name)}"></label><label>${T3('المجموعة','Group','Grup')}<input id="mr_gr" value="${esc(r.grp||'')}"></label></div>
   <p class="sub">${T3('المواد والكمية لقطعة واحدة مباعة. الكمية بوحدة الوصفة (غرام / مل / قطعة).','Materials and amount for ONE sold item, in the recipe unit (g / ml / pcs).','BİR satış için malzeme ve miktar (g / ml / adet).')}</p>
   <div id="mr_ls">${r.lines.map((l,i)=>{const m=get('materials',l.mid);const u=m?mRU(m):null;return `<div class="row" style="gap:6px;margin-bottom:6px;align-items:center">
     <select data-i="${i}" data-k="mid" style="flex:2;min-width:0"><option value="">— ${T3('اختر مادة','Choose a material','Malzeme seç')} —</option>${ms.map(x=>`<option value="${x.id}" ${x.id===l.mid?'selected':''}>${esc(x.name)}</option>`).join('')}</select>
     <input data-i="${i}" data-k="qty" type="number" step="any" inputmode="decimal" value="${num(l.qty)||''}" style="width:6em">
     <span style="min-width:2.6em">${u?esc(u.ru):''}</span>${pr?`<small class="sub" style="min-width:4.5em">${m&&num(m.cost)?mrMoney(Math.round(mrLineCost(l)*100)/100):m?'⚠️':''}</small>`:''}
     <button type="button" class="btn sm d" data-x="${i}">✕</button></div>${m&&u?`<div class="sub" style="margin:-4px 0 8px;font-size:12px">1 ${esc(m.unit||'')} = ${fmt(u.rper)} ${esc(u.ru)}${m.ruAuto?' · '+T3('تقدير تلقائي — صحّحه من بطاقة المادة إن لزم','auto estimate — fix it on the material card if needed','otomatik tahmin'):''}</div>`:''}`}).join('')}</div>
   <button type="button" class="btn sm" id="mr_add">+ ${T3('إضافة مادة','Add material','Malzeme ekle')}</button>
   ${pr?`<p style="margin-top:12px"><b>${T3('تكلفة المواد للقطعة','Material cost per item','Ürün başına malzeme maliyeti')}: ${mrMoney(Math.round(tot*100)/100)}</b>${mrNoPrice(r)?` <small class="sub">⚠️ ${T3('بعض المواد بلا سعر بعد','some materials have no price yet','bazı malzemelerin fiyatı yok')}</small>`:''}</p>`:''}
   <label>${T3('ملاحظة','Note','Not')}<input id="mr_note" value="${esc(r.note||'')}"></label>
   <label class="chk"><input type="checkbox" id="mr_ok" ${r.ok?'checked':''}> ${T3('الوصفة صحيحة (مُراجعة)','The recipe is correct (reviewed)','Reçete doğru (kontrol edildi)')}</label>
   <div class="row" style="margin-top:12px;gap:8px">${id&&isAdmin()?`<button type="button" class="btn d" id="mr_del">${T3('حذف','Delete','Sil')}</button>`:''}<span class="sp"></span><button type="button" class="btn" id="mr_cx">${T3('إلغاء','Cancel','İptal')}</button><button type="button" class="btn p" id="mr_sv">${T3('حفظ','Save','Kaydet')}</button></div>`,()=>{
    const pull=()=>{r.name=$('#mr_n').value.trim();r.grp=$('#mr_gr').value.trim();r.note=$('#mr_note').value.trim();r.ok=$('#mr_ok').checked;
      document.querySelectorAll('#mr_ls [data-i]').forEach(x=>{const l=r.lines[+x.dataset.i];if(!l)return;if(x.dataset.k==='mid')l.mid=x.value;else l.qty=num(x.value)})};
    document.querySelectorAll('#mr_ls select[data-i]').forEach(s=>s.onchange=()=>{pull();draw()});
    document.querySelectorAll('#mr_ls input[data-i]').forEach(s=>s.onchange=()=>{pull();draw()});
    document.querySelectorAll('#mr_ls [data-x]').forEach(b=>b.onclick=()=>{pull();r.lines.splice(+b.dataset.x,1);if(!r.lines.length)r.lines.push({mid:'',qty:0});draw()});
    $('#mr_add').onclick=()=>{pull();r.lines.push({mid:'',qty:0});draw()};
    $('#mr_cx').onclick=closeModal;
    const dl=$('#mr_del');if(dl)dl.onclick=()=>{if(!confirm(T3('حذف هذه الوصفة؟','Delete this recipe?','Bu reçete silinsin mi?')))return;del('mrecipes',id);logAudit('menu recipe deleted',r.name);closeModal();render()};
    $('#mr_sv').onclick=()=>{pull();if(!r.name)return toast(T3('اكتب اسم المنتج','Enter the product name','Ürün adını yazın'));
      const lines=r.lines.filter(l=>l.mid&&num(l.qty)>0).map(l=>({mid:l.mid,qty:num(l.qty)}));
      if(r.ok&&!lines.length)return toast(T3('أضف مادة واحدة على الأقل قبل اعتماد الوصفة','Add at least one material before marking it reviewed','En az bir malzeme ekleyin'));
      const o=src?{...src}:{sold:0};Object.assign(o,{name:r.name,grp:r.grp,lines,ok:r.ok,note:r.note,by:user?.name});put('mrecipes',o);logAudit(id?'menu recipe edited':'menu recipe added',r.name);closeModal();toast(t('saved'));render()}})};
  draw()}
