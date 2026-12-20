/* ---- consumption from sales (5.7.0): Simpra sales × recipes = materials used and their cost; sent to the finance program ---- */
const SALES_API='https://shopresso-backend-production.up.railway.app/api/stock-link';
async function salesApi(path,opt={}){if(!cloud)throw new Error(T3('المخزن غير متصل بالسحابة','Not connected to the cloud','Buluta bağlı değil'));
  const s=(await cloud.auth.getSession()).data.session;if(!s)throw new Error('no session');
  const r=await fetch(SALES_API+path,{...opt,headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token,...(opt.headers||{})}});
  if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
const MR_VAT=0.10; /* café sales in Simpra include 10% KDV */
function mrComputeCons(sold){
  const map=new Map();for(const r of list('mrecipes'))map.set(normName(r.name),r);
  const mats={},prods=[],unmatched=[];let est=0,rev=0,mrev=0;
  for(const p of sold.products){rev+=num(p.amount);const r=map.get(normName(p.name));
    if(!r||!(r.lines||[]).length){unmatched.push({name:p.name,qty:p.qty,amount:p.amount,extra:p.extra,hasRecipe:!!r});continue}
    mrev+=num(p.amount);let unit=0;
    for(const l of r.lines){const m=get('materials',l.mid);if(!m)continue;const u=mRU(m);const q=num(l.qty)*num(p.qty);const c=q*num(m.cost)/(u.rper||1);
      const k=m.id;mats[k]=mats[k]||{id:k,name:m.name,ru:u.ru,rper:u.rper,unit:m.unit||'',qty:0,cost:0};mats[k].qty+=q;mats[k].cost+=c;unit+=num(l.qty)*num(m.cost)/(u.rper||1)}
    est+=unit*num(p.qty);const avg=p.qty?num(p.amount)/p.qty:0;const net=avg/(1+MR_VAT);
    prods.push({name:r.name,kind:r.kind||'drink',id:r.id,sold:p.qty,amount:num(p.amount),unitCost:unit,avgPrice:avg,pct:net>0?unit/net:0})}
  const byMaterial=Object.values(mats).map(m=>({...m,stock:m.qty/(m.rper||1)})).sort((a,b)=>b.cost-a.cost);
  return{est,rev,mrev,byMaterial,prods:prods.sort((a,b)=>b.amount-a.amount),unmatched:unmatched.sort((a,b)=>num(b.amount)-num(a.amount))}}
function mrFlag(p){return p.pct>0.45?['r',T3('تكلفة عالية جداً — راجع الوصفة','Very high cost — check the recipe','Çok yüksek maliyet')]:p.pct>0&&p.pct<0.08?['a',T3('تكلفة منخفضة جداً — هل الوصفة ناقصة؟','Very low cost — recipe incomplete?','Çok düşük maliyet')]:null}
async function mrCons(el){
  if(!isAdmin())return V.home(el);
  const st=vstate;const now=new Date();const cur=now.toISOString().slice(0,7);const m=st.m||cur;
  const last=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).toISOString().slice(0,10);const from=m+'-01',to=m===cur?now.toISOString().slice(0,10):last;
  const months=[];for(let i=0;i<12;i++){const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-i,1));months.push(d.toISOString().slice(0,7))}
  const pill=(c,t)=>`<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;background:${c==='r'?'#fde0dc':c==='a'?'#fff1c7':'#dcf3e4'};color:${c==='r'?'#a3261a':c==='a'?'#8a5a00':'#17663a'}">${t}</span>`;
  const top=`<div class="row noprint" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">${mrTabs('cons')}</div>`+head('📊 '+T3('الاستهلاك من المبيعات','Consumption from sales','Satışlardan tüketim'),T3('مبيعات Simpra × الوصفات = المواد التي استُهلكت وتكلفتها. تُرسل التكلفة تلقائياً إلى برنامج المالية.','Simpra sales × recipes = materials used and their cost. The cost is sent to the finance program automatically.','Simpra satışları × reçeteler = kullanılan malzemeler.'))+
   `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><select id="mc_m" style="width:auto">${months.map(x=>`<option ${x===m?'selected':''}>${x}</option>`).join('')}</select><span class="sub">${from} → ${to}</span></div></div>`;
  el.innerHTML=top+`<div class="card"><p class="sub">${T3('جارٍ جلب المبيعات…','Loading sales…','Satışlar yükleniyor…')}</p></div>`;
  const bind=()=>{const s=$('#mc_m');if(s)s.onchange=e=>{vstate.m=e.target.value;render()};el.querySelectorAll('[data-mk]').forEach(b=>b.onclick=()=>{vstate={k:b.dataset.mk};render()})};bind();
  let sold;try{sold=await salesApi(`/sold?from=${from}&to=${to}`)}catch(e){el.innerHTML=top+`<div class="card"><p>⚠️ ${T3('تعذّر جلب المبيعات','Could not load sales','Satışlar alınamadı')}: ${esc(e.message)}</p></div>`;bind();return}
  if(view!=='mrecipes'||vstate.k!=='cons')return;
  const c=mrComputeCons(sold);const netRev=c.rev/(1+MR_VAT);const pct=netRev?c.est/netRev:0;const cover=c.rev?c.mrev/c.rev:0;
  const flagged=c.prods.filter(mrFlag);const ex=c.unmatched.filter(u=>u.extra),un=c.unmatched.filter(u=>!u.extra);
  const kpi=(l,v,s)=>`<div class="card" style="flex:1;min-width:160px;margin:0"><div class="sub">${l}</div><div style="font-size:22px;font-weight:700">${v}</div>${s?`<div class="sub">${s}</div>`:''}</div>`;
  el.innerHTML=top+`<div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:12px">
   ${kpi(T3('المبيعات (شامل الضريبة)','Sales (incl. VAT)','Satış (KDV dahil)'),mrMoney(Math.round(c.rev)),`${sold.daysWithSales} ${T3('يوم','days','gün')}`)}
   ${kpi(T3('تكلفة المواد التقديرية','Estimated material cost','Tahmini malzeme maliyeti'),mrMoney(Math.round(c.est)),T3(`${(pct*100).toFixed(1)}% من المبيعات بدون ضريبة`,`${(pct*100).toFixed(1)}% of sales excl. VAT`,`KDV hariç satışın %${(pct*100).toFixed(1)}`))}
   ${kpi(T3('المبيعات المغطّاة بوصفات','Sales covered by recipes','Reçeteyle kapsanan satış'),(cover*100).toFixed(0)+'%',T3(`${un.length} منتجاً بلا وصفة`,`${un.length} products without a recipe`,`${un.length} ürün reçetesiz`))}
   ${kpi(T3('تكلفة غير منطقية','Unreasonable costs','Mantıksız maliyet'),flagged.length,T3('أعلى من 45% أو أقل من 8% من السعر','above 45% or below 8% of price','fiyatın %45 üstü / %8 altı'))}</div>
   ${flagged.length?`<div class="card"><h3>⚠️ ${T3('تكلفة غير منطقية — راجع هذه الوصفات','Unreasonable cost — check these recipes','Mantıksız maliyet')}</h3><div class="scroll"><table class="stack"><thead><tr><th>${T3('المنتج','Product','Ürün')}</th><th class="n">${T3('متوسط السعر','Avg price','Ort. fiyat')}</th><th class="n">${T3('تكلفة القطعة','Cost / item','Birim maliyet')}</th><th class="n">%</th><th></th></tr></thead><tbody>${flagged.map(p=>{const f=mrFlag(p);return`<tr data-mr="${p.id}" data-kind="${p.kind}" style="cursor:pointer"><td><b>${esc(p.name)}</b></td><td class="n">${mrMoney(Math.round(p.avgPrice))}</td><td class="n">${mrMoney(Math.round(p.unitCost*100)/100)}</td><td class="n">${(p.pct*100).toFixed(0)}%</td><td>${pill(f[0],f[1])}</td></tr>`}).join('')}</tbody></table></div></div>`:''}
   ${un.length?`<div class="card"><h3>${T3('منتجات بيعت بلا وصفة','Products sold without a recipe','Reçetesiz satılan ürünler')}</h3><p class="sub">${T3('اضغط على المنتج لإنشاء وصفته. مرتبة حسب المبيعات.','Tap a product to create its recipe. Sorted by sales.','Reçete oluşturmak için dokunun.')}</p><div class="scroll"><table class="stack"><thead><tr><th>${T3('المنتج','Product','Ürün')}</th><th class="n">${T3('الكمية','Qty','Adet')}</th><th class="n">${T3('المبيعات','Sales','Satış')}</th></tr></thead><tbody>${un.map(u=>`<tr data-new="${esc(u.name)}" style="cursor:pointer"><td>${esc(u.name)}${u.hasRecipe?' <small class="sub">('+T3('وصفة فارغة','empty recipe','boş reçete')+')</small>':''}</td><td class="n">${fmt(u.qty)}</td><td class="n">${mrMoney(Math.round(u.amount))}</td></tr>`).join('')}</tbody></table></div></div>`:''}
   <div class="card"><h3>${T3('المواد المستهلكة','Materials used','Kullanılan malzemeler')}</h3><div class="scroll"><table class="stack"><thead><tr><th>${T3('المادة','Material','Malzeme')}</th><th class="n">${T3('الكمية','Quantity','Miktar')}</th><th class="n">${T3('بوحدة المخزن','In stock units','Stok birimi')}</th><th class="n">${T3('التكلفة','Cost','Maliyet')}</th></tr></thead><tbody>${c.byMaterial.map(x=>`<tr><td>${esc(x.name)}</td><td class="n">${fmt(Math.round(x.qty))} ${esc(x.ru)}</td><td class="n">${fmt(Math.round(x.stock*100)/100)} ${esc(x.unit)}</td><td class="n">${mrMoney(Math.round(x.cost))}</td></tr>`).join('')}</tbody></table></div></div>
   <div class="card"><h3>${T3('المنتجات','Products','Ürünler')}</h3><div class="scroll"><table class="stack"><thead><tr><th>${T3('المنتج','Product','Ürün')}</th><th class="n">${T3('الكمية','Qty','Adet')}</th><th class="n">${T3('متوسط السعر','Avg price','Ort. fiyat')}</th><th class="n">${T3('تكلفة القطعة','Cost / item','Birim maliyet')}</th><th class="n">%</th></tr></thead><tbody>${c.prods.map(p=>`<tr data-mr="${p.id}" data-kind="${p.kind}" style="cursor:pointer"><td>${esc(p.name)}</td><td class="n">${fmt(p.sold)}</td><td class="n">${mrMoney(Math.round(p.avgPrice))}</td><td class="n">${mrMoney(Math.round(p.unitCost*100)/100)}</td><td class="n">${(p.pct*100).toFixed(0)}%</td></tr>`).join('')}</tbody></table></div></div>
   ${ex.length?`<div class="card"><h3>${T3('الإضافات (بلا وصفة بعد)','Add-ons (no recipe yet)','Ekstralar')}</h3><p class="sub">${ex.map(u=>esc(u.name)+' '+fmt(u.qty)).join(' · ')}</p></div>`:''}
   <p class="sub" id="mc_sent"></p>`;
  bind();
  el.querySelectorAll('[data-mr]').forEach(tr=>tr.onclick=()=>tr.dataset.kind==='ready'?mrReadyForm(tr.dataset.mr):mrForm(tr.dataset.mr));
  el.querySelectorAll('[data-new]').forEach(tr=>tr.onclick=()=>{const n=tr.dataset.new;const ex=list('mrecipes').find(r=>normName(r.name)===normName(n));if(ex)return ex.kind==='ready'?mrReadyForm(ex.id):mrForm(ex.id);const id=put('mrecipes',{name:n,grp:'',sold:0,lines:[],ok:false,note:''}).id;logAudit('menu recipe added',n);mrForm(id)});
  try{await salesApi('/cogs/'+m,{method:'PUT',body:JSON.stringify({estCost:c.est,revenue:c.rev,matchedRevenue:c.mrev,from,to,
    byMaterial:c.byMaterial.map(x=>({name:x.name,qty:Math.round(x.qty*100)/100,ru:x.ru,stock:Math.round(x.stock*1000)/1000,unit:x.unit,cost:Math.round(x.cost*100)/100})),
    byProduct:c.prods.map(p=>({name:p.name,sold:p.sold,amount:p.amount,unitCost:Math.round(p.unitCost*100)/100})),unmatched:c.unmatched.slice(0,200)})});
    const s=$('#mc_sent');if(s)s.textContent='✓ '+T3('أُرسلت التكلفة إلى برنامج المالية','Cost sent to the finance program','Maliyet finans programına gönderildi')}catch(e){const s=$('#mc_sent');if(s)s.textContent='⚠️ '+T3('لم تُرسل إلى المالية','Not sent to finance','Finansa gönderilmedi')+': '+e.message}}
