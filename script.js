(function(){
"use strict";

/* ============================================================
   STATE
   ============================================================ */
const state = {
  ingredients: [],
  family: { size:4, budget:20, diet:'Normal', time:30 },
  apiKey: localStorage.getItem('frai_key') || '',
  result: null,
  weekly: JSON.parse(localStorage.getItem('frai_weekly') || '[]'),
  rescueTotals: JSON.parse(localStorage.getItem('frai_totals') || '{"money":0,"waste":0,"nutrition":0}')
};
let nutritionChart=null, weeklyChart=null;

/* ============================================================
   TOAST
   ============================================================ */
function toast(msg, icon){
  const stack = document.getElementById('toastStack');
  const el = document.createElement('div');
  el.className='toast';
  el.innerHTML = `<span>${icon||'✅'}</span><span>${msg}</span>`;
  stack.appendChild(el);
  setTimeout(()=>{ el.style.transition='opacity .3s'; el.style.opacity='0'; setTimeout(()=>el.remove(),300); }, 3200);
}

/* ============================================================
   NAV — smooth scroll active state
   ============================================================ */
const navLinks = document.querySelectorAll('.nav-links a');
const sections = document.querySelectorAll('section[id]');
const io = new IntersectionObserver((entries)=>{
  entries.forEach(e=>{
    if(e.isIntersecting){
      navLinks.forEach(a=>a.classList.toggle('active', a.getAttribute('href')==='#'+e.target.id));
    }
  });
},{ rootMargin:'-45% 0px -50% 0px' });
sections.forEach(s=>io.observe(s));

document.getElementById('startNowBtn').addEventListener('click', ()=>{
  document.getElementById('add').scrollIntoView({behavior:'smooth'});
});

/* ============================================================
   SETTINGS MODAL
   ============================================================ */
const settingsModal = document.getElementById('settingsModal');
document.getElementById('settingsBtn').addEventListener('click', ()=>{
  document.getElementById('apiKeyInput').value = state.apiKey;
  settingsModal.classList.add('show');
});
document.getElementById('closeModalBtn').addEventListener('click', ()=> settingsModal.classList.remove('show'));
settingsModal.addEventListener('click', (e)=>{ if(e.target===settingsModal) settingsModal.classList.remove('show'); });
document.getElementById('saveKeyBtn').addEventListener('click', ()=>{
  const key = document.getElementById('apiKeyInput').value.trim();
  state.apiKey = key;
  if(document.getElementById('rememberKey').checked && key){
    localStorage.setItem('frai_key', key);
  } else {
    localStorage.removeItem('frai_key');
  }
  updateModeLabel();
  settingsModal.classList.remove('show');
  toast(key ? 'Live AI mode enabled.' : 'Key cleared — back to Demo Mode.', key?'🔑':'🧪');
});
function updateModeLabel(){
  const el = document.getElementById('modeLabel');
  el.textContent = state.apiKey
    ? '🔑 Live AI Mode — using your OpenAI API key.'
    : '🧪 Demo Mode — using sample AI output. Add your OpenAI key in ⚙️ Settings for live results.';
}
updateModeLabel();

/* ============================================================
   TABS — Smart Scan / Manual Input
   ============================================================ */
document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p=>p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-'+btn.dataset.tab).classList.add('active');
  });
});

/* ============================================================
   INGREDIENTS — chips
   ============================================================ */
function renderChips(){
  const list = document.getElementById('chipList');
  const mirror = document.getElementById('chipListMirror');
  [list, mirror].forEach(container=>{
    container.innerHTML='';
    if(state.ingredients.length===0){
      const span=document.createElement('span');
      span.className='chip-empty';
      span.textContent = container===list ? 'No ingredients yet — scan a photo or type one above.' : 'Nothing added yet.';
      container.appendChild(span);
      return;
    }
    state.ingredients.forEach((ing,i)=>{
      const chip=document.createElement('span');
      chip.className='chip';
      chip.innerHTML = `${escapeHtml(ing)}`;
      if(container===list){
        const rm=document.createElement('button');
        rm.innerHTML='✕';
        rm.setAttribute('aria-label','Remove '+ing);
        rm.addEventListener('click', ()=>{ state.ingredients.splice(i,1); renderChips(); });
        chip.appendChild(rm);
      }
      container.appendChild(chip);
    });
  });
}
function escapeHtml(s){ const d=document.createElement('div'); d.textContent=s; return d.innerHTML; }

function addIngredients(raw){
  raw.split(',').map(s=>s.trim()).filter(Boolean).forEach(name=>{
    const clean = name.replace(/\b\w/g, c=>c.toUpperCase());
    if(!state.ingredients.some(i=>i.toLowerCase()===clean.toLowerCase())){
      state.ingredients.push(clean);
    }
  });
  renderChips();
}

document.getElementById('manualAddBtn').addEventListener('click', ()=>{
  const input = document.getElementById('manualInput');
  if(input.value.trim()){ addIngredients(input.value); input.value=''; }
});
document.getElementById('manualInput').addEventListener('keydown', (e)=>{
  if(e.key==='Enter'){ e.preventDefault(); document.getElementById('manualAddBtn').click(); }
});

/* ============================================================
   SMART SCAN — image upload + AI vision (or mock)
   ============================================================ */
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const openCameraBtn = document.getElementById('openCameraBtn');
const capturePhotoBtn = document.getElementById('capturePhotoBtn');
const closeCameraBtn = document.getElementById('closeCameraBtn');
const cameraFrame = document.getElementById('cameraFrame');
const cameraPreview = document.getElementById('cameraPreview');
let cameraStream = null;

dropzone.addEventListener('click', ()=> fileInput.click());
dropzone.addEventListener('dragover', (e)=>{ e.preventDefault(); dropzone.classList.add('drag'); });
dropzone.addEventListener('dragleave', ()=> dropzone.classList.remove('drag'));
dropzone.addEventListener('drop', (e)=>{
  e.preventDefault(); dropzone.classList.remove('drag');
  if(e.dataTransfer.files[0]) handleImage(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', (e)=>{
  if(e.target.files[0]) handleImage(e.target.files[0]);
});
openCameraBtn.addEventListener('click', openCamera);
capturePhotoBtn.addEventListener('click', captureCameraPhoto);
closeCameraBtn.addEventListener('click', closeCamera);

async function openCamera(){
  try{
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    cameraPreview.srcObject = cameraStream;
    cameraFrame.style.display = 'flex';
    capturePhotoBtn.style.display = 'inline-flex';
    closeCameraBtn.style.display = 'inline-flex';
    openCameraBtn.style.display = 'none';
  }catch(err){
    console.error('Camera error:', err);
    toast('Unable to access camera. Please allow camera permission or use upload instead.', '⚠️');
  }
}

function closeCamera(){
  if(cameraStream){
    cameraStream.getTracks().forEach(track=>track.stop());
    cameraStream = null;
  }
  cameraPreview.srcObject = null;
  cameraFrame.style.display = 'none';
  capturePhotoBtn.style.display = 'none';
  closeCameraBtn.style.display = 'none';
  openCameraBtn.style.display = 'inline-flex';
}

function captureCameraPhoto(){
  if(!cameraPreview.srcObject) return;
  const canvas = document.createElement('canvas');
  canvas.width = cameraPreview.videoWidth;
  canvas.height = cameraPreview.videoHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(cameraPreview, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg');
  closeCamera();
  handleImage(dataUrl);
}

function handleImage(fileOrDataUrl){
  if(typeof fileOrDataUrl === 'string'){
    processImageDataUrl(fileOrDataUrl);
    return;
  }

  const reader = new FileReader();
  reader.onload = (e)=> processImageDataUrl(e.target.result);
  reader.readAsDataURL(fileOrDataUrl);
}

function processImageDataUrl(dataUrl){
  document.getElementById('dzContent').innerHTML = `<img class="preview-thumb" src="${dataUrl}" alt="Uploaded kitchen photo">`;
  const statusBox = document.getElementById('scanStatus');
  const statusText = document.getElementById('scanStatusText');
  statusBox.style.display='flex';
  statusText.textContent = 'Scanning image for ingredients…';

  (async ()=>{
    let found;
    try{
      if(state.apiKey){
        found = await scanImageWithAI(dataUrl);
      } else {
        await sleep(1100);
        found = ['Egg','Tomato','Milk','Cheese','Chicken','Onion'];
      }
    }catch(err){
      console.error('AI scan error:', err);
      toast(`AI scan failed: ${err.message}`, '⚠️');
      found = ['Egg','Tomato','Milk','Cheese','Chicken','Onion'];
    }
    statusText.textContent = `Found ${found.length} ingredients — review and edit below.`;
    addIngredients(found.join(','));
    setTimeout(()=>{ statusBox.style.display='none'; }, 2500);
  })();
}
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

async function scanImageWithAI(dataUrl){
  const res = await fetch('https://api.openai.com/v1/responses', {
    method:'POST',
    headers:{ 'Content-Type':'application/json', 'Authorization':`Bearer ${state.apiKey}` },
    body: JSON.stringify({
      model:'gpt-4.1',
      input:[{
        role:'user',
        content:[
          { type:'input_text', text:'List only the visible edible food ingredients in this photo. Respond with ONLY a JSON array of short ingredient names, e.g. ["Egg","Tomato","Milk"]. No other text.' },
          { type:'input_image', image_url:dataUrl }
        ]
      }],
      temperature:0.2,
      max_output_tokens:300
    })
  });

  const data = await res.json();
  if(!res.ok){
    throw new Error('OpenAI request failed: '+(data.error?.message || JSON.stringify(data)));
  }

  const outputParts = [];
  if(Array.isArray(data.output)){
    data.output.forEach(item => {
      if(item?.type === 'output_text' && item.text) outputParts.push(item.text);
      else if(item?.type === 'message' && typeof item.text === 'string') outputParts.push(item.text);
      else if(item?.content && Array.isArray(item.content)){
        item.content.forEach(part => {
          if(part?.type === 'output_text' && part.text) outputParts.push(part.text);
          else if(typeof part?.text === 'string') outputParts.push(part.text);
        });
      }
    });
  }
  if(typeof data.output_text === 'string' && data.output_text.trim()) outputParts.push(data.output_text.trim());
  if(typeof data.response?.output_text === 'string' && data.response.output_text.trim()) outputParts.push(data.response.output_text.trim());
  if(Array.isArray(data.choices) && data.choices[0]?.message?.content){
    const content = data.choices[0].message.content;
    if(typeof content === 'string') outputParts.push(content);
    else if(Array.isArray(content)){
      content.forEach(part => { if(typeof part?.text === 'string') outputParts.push(part.text); });
    }
  }

  const outputText = outputParts.join('\n').trim();
  if(!outputText){
    throw new Error('No text output from AI scan: '+JSON.stringify(data.output || data));
  }

  const parsed = parseIngredientList(outputText);
  if(!Array.isArray(parsed) || parsed.length === 0) throw new Error('No ingredients parsed from AI output');
  return parsed;
}

function parseIngredientList(text){
  const cleaned = text.replace(/```json|```/g,'').trim();
  try{
    const parsed = JSON.parse(cleaned);
    if(Array.isArray(parsed)) return parsed.map(item => String(item).trim()).filter(Boolean);
  }catch(e){ }

  const noBrackets = cleaned.replace(/^\s*\[|\]\s*$/g,'').trim();
  const parts = noBrackets.split(/\s*,\s*/).map(part => part.replace(/^['\"]?|['\"]?$/g,'').trim()).filter(Boolean);
  if(parts.length) return parts;

  return [cleaned];
}

/* ============================================================
   FAMILY PROFILE — form binding
   ============================================================ */
const familySize = document.getElementById('familySize');
familySize.addEventListener('input', ()=>{
  state.family.size = +familySize.value;
  document.getElementById('familySizeVal').textContent = familySize.value;
  document.getElementById('familySizeDisplay').textContent = familySize.value + ' 👪';
});
document.getElementById('familyBudget').addEventListener('input', (e)=>{
  state.family.budget = Math.max(1, +e.target.value || 1);
});
document.getElementById('cookTimeGroup').addEventListener('click', (e)=>{
  const btn = e.target.closest('.pill-opt'); if(!btn) return;
  document.querySelectorAll('#cookTimeGroup .pill-opt').forEach(b=>b.classList.remove('sel'));
  btn.classList.add('sel');
  state.family.time = +btn.dataset.val;
});
document.getElementById('dietGroup').addEventListener('click', (e)=>{
  const btn = e.target.closest('.pill-opt'); if(!btn) return;
  document.querySelectorAll('#dietGroup .pill-opt').forEach(b=>b.classList.remove('sel'));
  btn.classList.add('sel');
  state.family.diet = btn.dataset.val;
});

/* ============================================================
   GENERATE — calls AI (or mock) for the full rescue plan
   ============================================================ */
const generateBtn = document.getElementById('generateBtn');
generateBtn.addEventListener('click', async ()=>{
  if(state.ingredients.length===0){
    toast('Add at least one ingredient first.', '⚠️');
    document.getElementById('add').scrollIntoView({behavior:'smooth'});
    return;
  }
  generateBtn.disabled = true;
  generateBtn.innerHTML = '<span class="spinner"></span> Generating…';

  let result;
  try{
    result = state.apiKey ? await generateWithAI() : mockGenerate();
  }catch(err){
    console.error(err);
    toast('Live AI request failed — showing demo results instead.', '⚠️');
    result = mockGenerate();
  }

  state.result = result;
  renderResults(result);
  pushWeekly(result);
  renderGrocery(result.grocery);
  updateHeroRings(result);

  generateBtn.disabled = false;
  generateBtn.innerHTML = '✨ Generate My Rescue Plan';

  document.getElementById('results').classList.add('show');
  document.getElementById('results').scrollIntoView({behavior:'smooth'});
  toast('Your rescue plan is ready!', '🎉');
});

async function generateWithAI(){
  const prompt = buildPrompt();
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method:'POST',
    headers:{ 'Content-Type':'application/json', 'Authorization':`Bearer ${state.apiKey}` },
    body: JSON.stringify({
      model:'gpt-4o-mini',
      messages:[
        { role:'system', content:'You are a household food-rescue and nutrition assistant. Always respond with ONLY valid JSON matching the exact schema given. No markdown, no commentary.' },
        { role:'user', content: prompt }
      ],
      temperature:0.7,
      max_tokens:1200
    })
  });
  if(!res.ok) throw new Error('OpenAI request failed: '+res.status);
  const data = await res.json();
  const text = data.choices[0].message.content.trim().replace(/```json|```/g,'').trim();
  return normalizeResult(JSON.parse(text));
}

function buildPrompt(){
  return `Household ingredients on hand: ${state.ingredients.join(', ')}.
Family size: ${state.family.size} people.
Budget per meal: RM${state.family.budget}.
Diet preference: ${state.family.diet}.
Max cooking time: ${state.family.time} minutes.

Using mostly the ingredients on hand, respond with ONLY this JSON schema (fill every field with realistic numbers for a Malaysian household, RM currency):
{
 "recipe": {"name":"","rating":5,"time_mins":0,"cost_rm":0,"steps":["",""]},
 "nutrition": {"protein_g":0,"calories":0,"fat_level":"Low|Medium|High","carb_level":"Low|Medium|High","macros":{"protein_pct":0,"fat_pct":0,"carb_pct":0}},
 "money": {"today_rm":0,"restaurant_rm":0},
 "environment": {"waste_kg":0,"co2_kg":0,"water_l":0},
 "expiry": [{"item":"","status":"Fresh|Use Soon|Freeze Recommended","days_left":0}],
 "suggestions": ["","",""],
 "grocery": {"list":[{"item":"","have_enough":true,"note":""}],"estimated_cost_rm":0}
}`;
}

function normalizeResult(r){
  // defensive defaults in case AI omits a field
  r.recipe = r.recipe || {};
  r.recipe.name = r.recipe.name || 'Chef\'s Rescue Bowl';
  r.recipe.rating = r.recipe.rating || 5;
  r.recipe.time_mins = r.recipe.time_mins || state.family.time;
  r.recipe.cost_rm = r.recipe.cost_rm || state.family.budget;
  r.recipe.steps = (r.recipe.steps && r.recipe.steps.length) ? r.recipe.steps : ['Prepare all ingredients.','Cook over medium heat.','Season to taste.','Serve warm.'];
  r.nutrition = r.nutrition || {};
  r.nutrition.macros = r.nutrition.macros || {protein_pct:35,fat_pct:25,carb_pct:40};
  r.money = r.money || { today_rm:r.recipe.cost_rm, restaurant_rm:r.recipe.cost_rm*2.6 };
  r.environment = r.environment || { waste_kg:1.0, co2_kg:2.2, water_l:30 };
  r.expiry = (r.expiry && r.expiry.length) ? r.expiry : state.ingredients.slice(0,3).map(i=>({item:i,status:'Fresh',days_left:3}));
  r.suggestions = (r.suggestions && r.suggestions.length) ? r.suggestions : ['Use ingredients close to expiry first.'];
  r.grocery = r.grocery || { list:[], estimated_cost_rm: state.family.budget*3 };
  return r;
}

/* ---------- Mock generator (Demo Mode) ---------- */
function mockGenerate(){
  const n = state.ingredients.length || 1;
  const cost = Math.max(4, Math.min(state.family.budget, 6 + n*1.4)).toFixed(0);
  const restaurant = (cost*2.6).toFixed(0);
  const wasteKg = +(0.3 + n*0.15).toFixed(1);
  const statuses = ['Fresh','Use Soon','Freeze Recommended'];
  const expiry = state.ingredients.slice(0,5).map((item,i)=>({
    item, status: statuses[i % statuses.length], days_left: [4,2,0,5,1][i%5]
  }));
  const recipeBank = {
    Egg:'Omelette', Chicken:'Chicken Stir-Fry', Tomato:'Tomato Egg Drop Soup',
    Milk:'Creamy Pasta', Cheese:'Cheesy Bake', Onion:'Caramelized Onion Rice',
    Bread:'French Toast', Rice:'Fried Rice'
  };
  const mainIng = state.ingredients.find(i=>recipeBank[i]) || state.ingredients[0];
  const recipeName = recipeBank[mainIng] || (mainIng + ' Rescue Bowl');

  return normalizeResult({
    recipe:{
      name: recipeName, rating:5, time_mins: state.family.time, cost_rm:+cost,
      steps:[
        `Gather ${state.ingredients.slice(0,4).join(', ')} and prep your workspace.`,
        `Heat a pan and cook the ${mainIng.toLowerCase()} until nearly done.`,
        `Add the remaining ingredients and season to taste for ${state.family.diet.toLowerCase()} diet.`,
        `Plate and serve — enough for ${state.family.size} ${state.family.size>1?'people':'person'}.`
      ]
    },
    nutrition:{
      protein_g: 18+n*3, calories: 420+n*22,
      fat_level: n>5?'Medium':'Low', carb_level:'Medium',
      macros:{ protein_pct:38, fat_pct:22, carb_pct:40 }
    },
    money:{ today_rm:+cost, restaurant_rm:+restaurant },
    environment:{ waste_kg: wasteKg, co2_kg:+(wasteKg*2.3).toFixed(1), water_l: Math.round(wasteKg*29) },
    expiry: expiry.length ? expiry : [{item:'No items tracked', status:'Fresh', days_left:3}],
    suggestions:[
      `Buy fewer ${(state.ingredients[1]||'tomatoes').toLowerCase()}s next week — you still have some on hand.`,
      `Cook the ${(state.ingredients.find(i=>i.toLowerCase().includes('chick'))||state.ingredients[0]).toLowerCase()} before it turns.`,
      'Freeze any leftover cheese or dairy you won\'t use in two days.',
      'Use existing vegetables before your next grocery run.'
    ],
    grocery:{
      list:[
        {item:'Rice', have_enough:false, note:'Running low'},
        {item:'Milk', have_enough:false, note:'Buy 1L'},
        {item:'Broccoli', have_enough:false, note:'For balanced veg'},
        {item:'Chicken', have_enough:false, note:'For next 2 meals'},
        {item:'Egg', have_enough:true, note:`Still have ${6+n} at home`}
      ],
      estimated_cost_rm: Math.round(state.family.budget*3.4)
    }
  });
}

/* ============================================================
   RENDER — Results
   ============================================================ */
function renderResults(r){
  // Recipe
  document.getElementById('recipeName').textContent = r.recipe.name;
  document.getElementById('recipeStars').textContent = '★★★★★'.slice(0, r.recipe.rating) + '☆☆☆☆☆'.slice(0, 5-r.recipe.rating);
  document.getElementById('recipeTime').textContent = r.recipe.time_mins + ' mins';
  document.getElementById('recipeCost').textContent = r.recipe.cost_rm;
  const stepsEl = document.getElementById('recipeSteps');
  stepsEl.innerHTML='';
  r.recipe.steps.forEach(s=>{ const li=document.createElement('li'); li.textContent=s; stepsEl.appendChild(li); });

  // Nutrition
  renderNutrition(r.nutrition);

  // Money
  const saved = Math.max(0, r.money.restaurant_rm - r.money.today_rm);
  document.getElementById('moneyToday').textContent = 'RM'+r.money.today_rm;
  document.getElementById('moneyRestaurant').textContent = 'RM'+r.money.restaurant_rm;
  animateCounter(document.getElementById('moneySaved'), saved, 'RM');

  // Environment gauges
  renderGauge('gaugeWaste', r.environment.waste_kg, 3, 'kg', 'var(--rescue-600)');
  renderGauge('gaugeCO2', r.environment.co2_kg, 6, 'kg', 'var(--gold-600)');
  renderGauge('gaugeWater', r.environment.water_l, 80, 'L', 'var(--sky-600)');

  // Expiry
  const expEl = document.getElementById('expiryList');
  expEl.innerHTML='';
  const statusMap = { 'Fresh':'status-fresh', 'Use Soon':'status-soon', 'Freeze Recommended':'status-urgent' };
  r.expiry.forEach(item=>{
    const row=document.createElement('div'); row.className='expiry-item';
    const badgeClass = statusMap[item.status] || 'status-fresh';
    row.innerHTML = `<span class="name">${escapeHtml(item.item)}</span><span class="status-badge ${badgeClass}">${item.status}${item.days_left!=null && item.status!=='Fresh' ? ' · '+item.days_left+'d' : ''}</span>`;
    expEl.appendChild(row);
  });

  // Suggestions
  const sugEl = document.getElementById('suggestionList');
  sugEl.innerHTML='';
  r.suggestions.forEach(s=>{
    const row=document.createElement('div'); row.className='suggestion-item';
    row.innerHTML = `<span class="bullet">💡</span><span>${escapeHtml(s)}</span>`;
    sugEl.appendChild(row);
  });
}

function renderNutrition(n){
  const el = document.getElementById('nutriStats');
  el.innerHTML = `
    <div class="nutri-stat"><span class="label">Protein</span><span class="val">${n.protein_g}g</span></div>
    <div class="nutri-stat"><span class="label">Calories</span><span class="val">${n.calories}</span></div>
    <div class="nutri-stat"><span class="label">Fat</span><span class="val">${n.fat_level}</span></div>
    <div class="nutri-stat"><span class="label">Carbohydrate</span><span class="val">${n.carb_level}</span></div>
  `;
  const ctx = document.getElementById('nutritionChart').getContext('2d');
  if(nutritionChart) nutritionChart.destroy();
  nutritionChart = new Chart(ctx, {
    type:'doughnut',
    data:{
      labels:['Protein','Fat','Carbs'],
      datasets:[{ data:[n.macros.protein_pct, n.macros.fat_pct, n.macros.carb_pct],
        backgroundColor:['#1F6F54','#B9821F','#2A72B5'], borderWidth:0 }]
    },
    options:{ cutout:'68%', plugins:{ legend:{ display:false } }, animation:{ duration:900 } }
  });
}

function renderGauge(id, value, max, unit, color){
  const pct = Math.min(1, value/max);
  const r=38, c=2*Math.PI*r;
  const holder = document.getElementById(id);
  holder.innerHTML = `
    <svg width="88" height="88" viewBox="0 0 88 88">
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="var(--surface-tint)" stroke-width="8"/>
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c}">
        <animate attributeName="stroke-dashoffset" from="${c}" to="${c*(1-pct)}" dur="1s" fill="freeze" calcMode="spline" keySplines="0.22 0.9 0.32 1"/>
      </circle>
    </svg>
    <span class="val">${value}${unit}</span>
  `;
}

function animateCounter(el, target, prefix){
  const dur=900, start=performance.now();
  function frame(t){
    const p = Math.min(1,(t-start)/dur);
    const eased = 1-Math.pow(1-p,3);
    el.textContent = prefix + Math.round(target*eased);
    if(p<1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ============================================================
   HERO RESCUE RINGS (Apple Watch-style, cumulative)
   ============================================================ */
function drawRings(container, values){
  // values: {money:0-1, waste:0-1, nutrition:0-1}
  const rings = [
    {key:'money', r:54, color:'var(--gold-600)'},
    {key:'waste', r:40, color:'var(--rescue-600)'},
    {key:'nutrition', r:26, color:'var(--sky-600)'}
  ];
  let svg = `<svg width="140" height="140" viewBox="0 0 140 140">`;
  rings.forEach(ring=>{
    const c = 2*Math.PI*ring.r;
    const pct = Math.max(0.04, Math.min(1, values[ring.key]));
    svg += `
      <circle cx="70" cy="70" r="${ring.r}" fill="none" stroke="var(--surface-tint)" stroke-width="9"/>
      <circle cx="70" cy="70" r="${ring.r}" fill="none" stroke="${ring.color}" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c}" transform="rotate(-90 70 70)">
        <animate attributeName="stroke-dashoffset" from="${c}" to="${c*(1-pct)}" dur="1.1s" fill="freeze" calcMode="spline" keySplines="0.22 0.9 0.32 1"/>
      </circle>`;
  });
  svg += `</svg>`;
  container.innerHTML = svg;
}
function updateHeroRings(result){
  state.rescueTotals.money += (result.money.restaurant_rm - result.money.today_rm);
  state.rescueTotals.waste += result.environment.waste_kg;
  state.rescueTotals.nutrition = Math.min(100, state.rescueTotals.nutrition + 8);
  localStorage.setItem('frai_totals', JSON.stringify(state.rescueTotals));
  drawRings(document.getElementById('heroRings'), {
    money: state.rescueTotals.money/150,
    waste: state.rescueTotals.waste/15,
    nutrition: state.rescueTotals.nutrition/100
  });
}
drawRings(document.getElementById('heroRings'), {
  money: state.rescueTotals.money/150,
  waste: state.rescueTotals.waste/15,
  nutrition: state.rescueTotals.nutrition/100
});

/* ============================================================
   WEEKLY DASHBOARD (mock trend + real "today")
   ============================================================ */
function seedWeeklyIfEmpty(){
  if(state.weekly.length) return;
  const days=['Mon','Tue','Wed','Thu','Fri','Sat'];
  state.weekly = days.map(d=>({ day:d, money: Math.round(6+Math.random()*10), waste:+(0.4+Math.random()*0.8).toFixed(1), nutrition: Math.round(55+Math.random()*30) }));
}
seedWeeklyIfEmpty();

function pushWeekly(result){
  const today = new Date().toLocaleDateString('en-US',{weekday:'short'});
  const saved = Math.max(0, result.money.restaurant_rm - result.money.today_rm);
  const entry = { day: today+' (Today)', money: Math.round(saved), waste: result.environment.waste_kg, nutrition: Math.min(100, Math.round(result.nutrition.protein_g*1.5)) };
  state.weekly = state.weekly.filter(d=>!d.day.includes('(Today)'));
  state.weekly.push(entry);
  if(state.weekly.length>7) state.weekly.shift();
  localStorage.setItem('frai_weekly', JSON.stringify(state.weekly));
  renderWeeklyChart();
}

function renderWeeklyChart(){
  const ctx = document.getElementById('weeklyChart').getContext('2d');
  if(weeklyChart) weeklyChart.destroy();
  weeklyChart = new Chart(ctx, {
    type:'bar',
    data:{
      labels: state.weekly.map(d=>d.day),
      datasets:[
        { label:'Money Saved (RM)', data: state.weekly.map(d=>d.money), backgroundColor:'#B9821F', borderRadius:6 },
        { label:'Food Waste Prevented (kg ×10)', data: state.weekly.map(d=>+(d.waste*10).toFixed(0)), backgroundColor:'#1F6F54', borderRadius:6 },
        { label:'Nutrition Score', data: state.weekly.map(d=>d.nutrition), backgroundColor:'#2A72B5', borderRadius:6 }
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      scales:{ y:{ beginAtZero:true, grid:{ color:'#F0F0F2' } }, x:{ grid:{ display:false } } },
      plugins:{ legend:{ position:'bottom', labels:{ boxWidth:10, usePointStyle:true } } },
      animation:{ duration:800 }
    }
  });
}
renderWeeklyChart();

/* ============================================================
   GROCERY PLANNER
   ============================================================ */
function renderGrocery(grocery){
  const panel = document.getElementById('groceryPanel');
  if(!grocery || !grocery.list || !grocery.list.length){
    panel.innerHTML = '<div class="empty-note">No grocery data yet.</div>';
    return;
  }
  let html = '<h3 style="font-size:16px;margin-bottom:16px;">Next Week Grocery List</h3>';
  grocery.list.forEach(item=>{
    const ok = item.have_enough;
    html += `
      <div class="grocery-row">
        <div class="item"><span class="${ok?'check-no':'check-no'}" style="color:${ok?'var(--rescue-600)':'var(--coral-600)'}">${ok?'✕':'✓'}</span> ${escapeHtml(item.item)}</div>
        <div class="note">${ok ? 'No — ' + escapeHtml(item.note||'already have enough') : escapeHtml(item.note||'Add to list')}</div>
      </div>`;
  });
  html += `<div class="grocery-total"><span>Estimated Cost</span><span class="amt">RM${grocery.estimated_cost_rm}</span></div>`;
  panel.innerHTML = html;
}

/* ============================================================
   PDF REPORT — jsPDF
   ============================================================ */
document.getElementById('downloadBtn').addEventListener('click', ()=>{
  if(!state.result){ toast('Generate a plan first.', '⚠️'); return; }
  generatePdf(state.result);
});

function generatePdf(r){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:'pt', format:'a4' });
  const marginX = 48;
  let y = 60;
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica','bold'); doc.setFontSize(22); doc.setTextColor(18,80,60);
  doc.text('Food Rescue AI — Rescue Report', marginX, y);
  y += 18;
  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(110,110,115);
  doc.text(new Date().toLocaleString(), marginX, y);
  y += 30;

  function heading(t){
    doc.setFont('helvetica','bold'); doc.setFontSize(13); doc.setTextColor(29,29,31);
    doc.text(t, marginX, y); y += 16;
    doc.setDrawColor(230,230,234); doc.line(marginX, y-10, pageW-marginX, y-10);
  }
  function body(lines){
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(60,60,64);
    lines.forEach(line=>{
      const split = doc.splitTextToSize(line, pageW-marginX*2);
      doc.text(split, marginX, y);
      y += split.length*13 + 4;
    });
    y += 8;
  }
  function ensureSpace(minH){ if(y+minH > 780){ doc.addPage(); y=60; } }

  heading("Today's Recipe");
  body([`${r.recipe.name}  ·  ${'★'.repeat(r.recipe.rating)}  ·  ${r.recipe.time_mins} mins  ·  RM${r.recipe.cost_rm}`,
        ...r.recipe.steps.map((s,i)=>`${i+1}. ${s}`)]);

  ensureSpace(90);
  heading('Nutrition (per serving)');
  body([`Protein: ${r.nutrition.protein_g}g   Calories: ${r.nutrition.calories}   Fat: ${r.nutrition.fat_level}   Carbs: ${r.nutrition.carb_level}`]);

  ensureSpace(90);
  heading('Money Saved');
  const saved = Math.max(0, r.money.restaurant_rm - r.money.today_rm);
  body([`Today's meal: RM${r.money.today_rm}   Restaurant equivalent: RM${r.money.restaurant_rm}   Saved: RM${saved}`]);

  ensureSpace(90);
  heading('Environmental Impact');
  body([`Food waste prevented: ${r.environment.waste_kg} kg   CO₂ saved: ${r.environment.co2_kg} kg   Water saved: ${r.environment.water_l} L`]);

  ensureSpace(120);
  heading('AI Suggestions');
  body(r.suggestions.map(s=>'• '+s));

  if(r.grocery && r.grocery.list && r.grocery.list.length){
    ensureSpace(140);
    heading('Next Week Grocery List');
    body([
      ...r.grocery.list.map(g=>`${g.have_enough?'[Have enough]':'[Buy]'} ${g.item} — ${g.note||''}`),
      `Estimated cost: RM${r.grocery.estimated_cost_rm}`
    ]);
  }

  // embed live charts as images
  try{
    ensureSpace(220);
    heading('Nutrition Chart');
    const nutriImg = document.getElementById('nutritionChart').toDataURL('image/png',1.0);
    doc.addImage(nutriImg, 'PNG', marginX, y, 160, 160);
    y += 176;
  }catch(e){ /* chart not ready */ }

  try{
    ensureSpace(220);
    heading('Weekly Trend');
    const weekImg = document.getElementById('weeklyChart').toDataURL('image/png',1.0);
    const w = pageW - marginX*2;
    doc.addImage(weekImg, 'PNG', marginX, y, w, w*0.42);
    y += w*0.42 + 16;
  }catch(e){ /* chart not ready */ }

  doc.setFont('helvetica','italic'); doc.setFontSize(9); doc.setTextColor(150,150,155);
  doc.text('Generated by Food Rescue AI — Reduce Food Waste. Save Money. Eat Smarter.', marginX, 812);

  doc.save('Food-Rescue-AI-Report.pdf');
  toast('Report downloaded.', '📄');
}

/* ============================================================
   INIT
   ============================================================ */
renderChips();

})();
