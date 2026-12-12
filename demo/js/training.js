/* AI training: where the merchant enters how the assistant should answer.
   Everything saved here is what the customer chat uses. */

function trainingPage() {
  const a = S.ai, left = a.drafts.length, f = a.facts;
  const steps = [['Sign up', 1], ['Connect page', 1], [esc(a.name) + ' read your shop', 1], ['Approve answers' + (left ? ' · ' + left + ' left' : ''), left ? 0 : 1], ['Practice and go live', a.live && a.enabled ? 1 : 0]];
  const cur = steps.findIndex(s => !s[1]);
  return `<ol class="setup">${steps.map(([s, ok], k) => '<li class="' + (ok ? 'ok' : '') + (k === cur ? ' cur' : '') + '"' + (k === cur ? ' aria-current="step"' : '') + '><i>' + (ok ? ic(17, 14) : k + 1) + '</i>' + s + '</li>').join('')}</ol>
<div class="grid train">
<div class="col">
<section class="card"><div class="spread"><h2>Answers to check</h2><span class="pill ${left ? 's0' : ''}">${left ? left + ' waiting' : 'All approved'}</span></div>
<p>${esc(a.name)} drafted these from your old chats and from replies you sent in the inbox. Nothing is used until you approve it.</p>
${a.drafts.map((d, i) => `<form class="draft ${d.conflict ? 'conflict' : ''}" onsubmit="approveDraft(event,${i})"><div class="spread"><h3>${esc(d.q)}</h3><small style="margin:0">${d.count > 1 ? 'Asked ' + d.count + ' times · ' : ''}from ${esc(d.from || 'you')}</small></div>
<label>Customer words that trigger it, separated by commas<input name="k" required value="${esc(d.keys || d.q)}"></label>
${d.conflict ? '<p class="warn">Your old chats gave two different answers. Pick the right one.</p><div class="row wrapping">' + d.conflict.map((c, k) => '<button type="button" class="soft" onclick="pickConflict(' + i + ',' + k + ')">' + esc(c) + '</button>').join('') + '</div>' : ''}
<label>Answer<textarea name="a" rows="2" required>${esc(d.a)}</textarea></label>
<div class="row"><button class="primary">Approve</button>${btn('Discard', 'discardDraft(' + i + ')', 'soft')}</div></form>`).join('') || ''}</section>

<section class="card"><div class="spread"><h2>Questions ${esc(a.name)} couldn’t answer</h2><span class="pill ${a.unanswered.length ? 's0' : ''}">${a.unanswered.length}</span></div>
${a.unanswered.length ? a.unanswered.map((u, i) => `<form class="draft" onsubmit="answerUnknown(event,${i})"><div class="spread"><h3>${esc(u.q)}</h3><small style="margin:0">Asked ${u.count} ${u.count == 1 ? 'time' : 'times'}</small></div><div class="row"><input name="a" required placeholder="Type the answer customers should get" aria-label="Answer"><button class="primary">Save</button></div></form>`).join('') : '<p>None right now. When a customer asks something new, it shows up here.</p>'}</section>

<section class="card"><div class="spread"><h2>Saved replies</h2><span class="pill">${a.faqs.length}</span></div>
<p>When a customer’s message contains the trigger words, ${esc(a.name)} sends your answer word for word.</p>
${a.faqs.map((q, i) => '<div class="line"><div class="grow"><h3>' + esc(q.q) + '</h3><small>' + esc(q.a) + '</small></div><label class="switch" style="margin:0"><input type="checkbox" aria-label="Use this reply" ' + (q.on !== false ? 'checked' : '') + ' onchange="S.ai.faqs[' + i + '].on=this.checked;save()"></label>' + btn('Edit', 'reviseFaq(' + i + ')', 'soft') + '<button class="round" aria-label="Delete reply" onclick="deleteFaq(' + i + ')">' + ic(9, 16) + '</button></div>').join('')}
<form class="draft" onsubmit="addFaq(event)"><h3>Add a reply</h3><label>Customer words that trigger it, separated by commas<input name="k" required placeholder="eid offer, eid sale"></label><label>Answer<textarea name="a" rows="2" required placeholder="What should ${esc(a.name)} say?"></textarea></label><button class="primary">Add reply</button></form></section>

<section class="card"><h2>Shop facts</h2><p>${esc(a.name)} builds its delivery, payment and return answers from these. Prices and stock always come from Products.</p>
<form onsubmit="saveFacts(event)"><div class="two"><label>Delivery inside Dhaka (৳)<input name="din" type="number" min="0" required value="${f.deliveryIn}"></label><label>Delivery outside Dhaka (৳)<input name="dout" type="number" min="0" required value="${f.deliveryOut}"></label></div>
<label>Delivery time<input name="days" required maxlength="40" value="${esc(f.deliveryDays)}"></label><label>Payment<textarea name="pay" rows="2" required>${esc(f.payment)}</textarea></label><label>Returns and exchange<textarea name="ret" rows="2" required>${esc(f.returns)}</textarea></label><label>Opening hours<input name="hours" required maxlength="80" value="${esc(f.hours)}"></label><button class="primary">Save shop facts</button></form></section>
</div>

<div class="col">
<section class="card ai"><div class="row"><div class="orb">${ic(5, 28)}</div><div><h2>${esc(a.name)}</h2><small>${a.enabled ? '<span class="dot"></span> Answering customers' : 'Paused · the team answers'}</small></div></div>
<form onsubmit="saveAssistant(event)"><label>Assistant name<input name="n" required maxlength="20" value="${esc(a.name)}"></label>
<div class="two"><label>Reply language<select name="lang" style="width:100%">${[['auto', 'Same as the customer'], ['en', 'English'], ['bl', 'Banglish'], ['bn', 'Bangla']].map(([v, l]) => '<option value="' + v + '" ' + (a.language === v ? 'selected' : '') + '>' + l + '</option>').join('')}</select></label>
<label>Calls customers<select name="hon" style="width:100%">${[['apu', 'Apu'], ['vaiya', 'Vaiya'], ['sir', 'Sir'], ['', 'No title']].map(([v, l]) => '<option value="' + v + '" ' + (a.honorific === v ? 'selected' : '') + '>' + l + '</option>').join('')}</select></label></div>
<label>Greeting (leave empty for the standard one)<input name="g" maxlength="160" value="${esc(a.greeting)}" placeholder="Assalamu alaikum apu! Kemon achen?"></label>
<label class="spread">Automatic replies<input type="checkbox" name="on" ${a.enabled ? 'checked' : ''}></label><button class="primary wide">Save assistant</button></form></section>

<section class="card"><h2>Practice</h2><p>Type what a customer might send. Nothing reaches a real chat.</p>
<form class="row" onsubmit="practice(event)"><input name="q" required placeholder="dam koto? delivery charge?" aria-label="Test message"><button class="primary">Test</button></form>
<div class="chipset">${['Delivery charge koto?', 'A109 dam koto?', 'Return kora jabe?', 'Custom size hobe?', '200 taka kom hobe?'].map(t => '<button onclick="practiceAsk(this.textContent)">' + t + '</button>').join('')}</div>
<div id="practiceOut" aria-live="polite"></div>${btn('Open the customer chat ' + ic(13, 16), 'openChat()', 'soft wide stack')}</section>

<section class="card"><h2>Channels</h2><p>Switch ${esc(a.name)} on or off for each one.</p>
${channels.map((c, i) => '<label class="line spread" style="margin:0">' + '<span class="row">' + badge(i) + c + '</span><input type="checkbox" ' + (a.channelOn[i] ? 'checked' : '') + ' onchange="S.ai.channelOn[' + i + ']=this.checked;save();toast(this.checked?\'Assistant on for ' + c + '\':\'Assistant off for ' + c + '\')"></label>').join('')}
<label class="line spread" style="margin:0"><span class="row">${badge(0)}Post comments · public reply, then inbox</span><input type="checkbox" ${a.comments ? 'checked' : ''} onchange="S.ai.comments=this.checked;save()"></label></section>

<section class="card rules"><h2>Rules ${esc(a.name)} always follows</h2>
<div class="line"><span class="pill sx">Locked</span><span class="grow">Never invents a price, stock level or discount.</span></div>
<div class="line"><span class="pill sx">Locked</span><span class="grow">Says so when it doesn’t know, then hands the chat to you.</span></div>
<label class="line spread" style="margin:0"><span>Hand over when a customer asks for a discount</span><input type="checkbox" ${a.rules.discount ? 'checked' : ''} onchange="S.ai.rules.discount=this.checked;save()"></label>
<label class="line spread" style="margin:0"><span>Hand over when a customer sounds upset</span><input type="checkbox" ${a.rules.upset ? 'checked' : ''} onchange="S.ai.rules.upset=this.checked;save()"></label></section>

<section class="card"><h2>Learn from more chats</h2><p>Find questions your team already answered in the inbox, or import question and answer pairs.</p>
${btn('Find answers in conversations', 'learnFromChats()', 'soft wide')}<label>Import examples (.json with question and answer)<input type="file" accept=".json" onchange="readExamples(this)"></label><small id="importInfo"></small></section>
</div></div>`;
}

function approveDraft(e, i) {
  e.preventDefault(); const d = S.ai.drafts[i], keys = e.target.k.value.trim(), ans = e.target.a.value.trim();
  if (!keys || !ans) return;
  if (d.conflict) S.ai.facts.returns = ans;            // the return policy is a shop fact
  if (d.replaces != null) S.ai.faqs = S.ai.faqs.filter(f => f.q !== d.replaces);
  S.ai.faqs.unshift({ q: keys, a: ans, on: true }); S.ai.drafts.splice(i, 1); done('Answer approved. ' + S.ai.name + ' uses it now');
}
function pickConflict(i, k) { S.ai.drafts[i].a = S.ai.drafts[i].conflict[k]; save(); render(); }
function discardDraft(i) { S.ai.drafts.splice(i, 1); done('Draft discarded'); }
function answerUnknown(e, i) {
  e.preventDefault(); const u = S.ai.unanswered[i], ans = e.target.a.value.trim(); if (!ans) return;
  S.ai.faqs.unshift({ q: u.q.toLowerCase().replace(/[?.!,।]/g, '').trim(), a: ans, on: true }); S.ai.unanswered.splice(i, 1); done('Saved. ' + S.ai.name + ' can answer this now');
}
function addFaq(e) { e.preventDefault(); S.ai.faqs.unshift({ q: e.target.k.value.trim(), a: e.target.a.value.trim(), on: true }); done('Reply added'); }
function reviseFaq(i) { const f = S.ai.faqs[i]; if (!S.ai.drafts.some(d => d.replaces === f.q)) S.ai.drafts.unshift({ q: f.q, keys: f.q, a: f.a, count: 1, from: 'a saved reply you are editing', replaces: f.q }); save(); render(); scrollTo(0, 0); }
function deleteFaq(i) { S.ai.faqs.splice(i, 1); done('Reply deleted'); }
function saveFacts(e) {
  e.preventDefault(); const f = e.target;
  Object.assign(S.ai.facts, { deliveryIn: +f.din.value, deliveryOut: +f.dout.value, deliveryDays: f.days.value.trim(), payment: f.pay.value.trim(), returns: f.ret.value.trim(), hours: f.hours.value.trim() });
  done('Shop facts saved');
}
function saveAssistant(e) {
  e.preventDefault(); const f = e.target;
  Object.assign(S.ai, { name: f.n.value.trim() || 'Apu', language: f.lang.value, honorific: f.hon.value, greeting: f.g.value.trim(), enabled: f.on.checked });
  done('Assistant saved');
}
function practice(e) { e.preventDefault(); practiceAsk(e.target.q.value); }
function practiceAsk(q) {
  const r = AI.test(q), out = document.getElementById('practiceOut');
  out.innerHTML = '<div class="bubble">' + esc(q) + '</div>' + r.out.map(m => '<div class="bubble mine">' + esc(m.text) + '</div><small class="who" style="text-align:right">' + esc(S.ai.name) + ' · ' + esc(m.src) + (m.card ? ' · with ' + ({ product: 'a product card', products: 'product choices', sizes: 'size buttons', details: 'the details form', summary: 'an order summary' }[m.card.type] || 'a card') : '') + '</small>').join('') +
    (r.handoff ? '<div class="sysnote">Would hand over to the team: ' + esc(r.handoff.charAt(0).toLowerCase() + r.handoff.slice(1)) + '.' + (r.unknown ? ' Add a saved reply to teach it.' : '') + '</div>' : '');
}
function learnFromChats() {
  let found = 0;
  for (const c of S.convs) {
    let q = '';
    for (const m of c.msgs) {
      if (m.from === 'c') q = m.text;
      if (m.from === 'staff' && q && !m.card) {
        const known = S.ai.drafts.some(d => d.q.toLowerCase() === q.toLowerCase()) || S.ai.faqs.some(f => f.a === m.text);
        if (!known) { S.ai.drafts.push({ q, keys: q.toLowerCase().replace(/[?.!,।]/g, '').trim(), a: m.text, count: 1, from: 'a reply to ' + c.name }); found++; }
        q = '';
      }
    }
  }
  done(found ? found + ' draft answers found' : 'No new answers found in the inbox');
}
async function readExamples(input) {
  try {
    const rows = JSON.parse(await input.files[0].text());
    if (!Array.isArray(rows) || rows.some(x => typeof x?.question !== 'string' || typeof x?.answer !== 'string')) throw Error();
    for (const x of rows) S.ai.drafts.push({ q: x.question, keys: x.question.toLowerCase().replace(/[?.!,।]/g, '').trim(), a: x.answer, count: 1, from: 'your import' });
    done(rows.length + ' examples imported as drafts');
  } catch (e) { document.getElementById('importInfo').textContent = 'Use a JSON array with a question and an answer in every row.'; }
}
