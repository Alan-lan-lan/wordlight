/* Wordlight: local dictionary first, public dictionary and translation for other words. */
const input = document.querySelector('#word-input');
const status = document.querySelector('#status');
const card = document.querySelector('#word-card');
const searchButton = document.querySelector('#search-button');
let current = WORD_SEED.serendipity;
let requestId = 0;
let activeController;
let saved = readStorage('wordlight-saved');
let history = readStorage('wordlight-history');
const speaker = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/></svg>';
function readStorage(key) { try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : []; } catch (_) { return []; } }
function persist(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { status.textContent = '浏览器未允许保存数据，当前仍可查词和朗读。'; } }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
function renderWord() {
 const isSaved = saved.some(item => item.word === current.word);
 card.innerHTML = `<div class="word-top"><div class="word-heading"><div><div class="word-label">A WORD TO KNOW</div><h2 class="word-title" lang="en">${escapeHtml(current.word)}</h2></div><button id="save-word" class="save-button ${isSaved ? 'active' : ''}" aria-pressed="${isSaved}">${isSaved ? '✓ 已收藏' : '＋ 加入单词本'}</button></div><div class="pronunciations"><span class="phonetic">${escapeHtml(current.phonetic || '暂无音标')}</span><button class="sound" data-speak="word">${speaker} 美式发音</button><button class="sound slow" data-speak="slow">慢速跟读</button></div></div><div class="definitions"><div class="section-kicker">单词释义 / MEANING</div>${current.meanings.map(m => `<div class="meaning"><span class="pos">${escapeHtml(m.pos)}</span><div><div class="meaning-text">${escapeHtml(m.zh || '中文释义暂不可用')}</div><div class="english-definition" lang="en">${escapeHtml(m.en)}</div></div></div>`).join('')}</div>`;
 document.querySelector('#example-card').innerHTML = `<div class="section-heading"><span class="example-label">放进句子里，记得更牢</span>${current.example ? `<button class="sound slow" data-speak="example" aria-label="朗读例句">${speaker} 听例句</button>` : ''}</div><div class="example-row">${current.example ? `<p class="example-text" lang="en">${escapeHtml(current.example)}</p><p class="example-translation">${escapeHtml(current.translation || '暂无例句中文翻译')}</p>` : '<p class="example-translation">这条词目暂未提供例句。</p>'}</div>`;
 document.querySelector('#source-note').innerHTML = current.local ? '内置学习词条 · 发音使用浏览器英语语音' : '词条来源：<a href="https://dictionaryapi.dev/" target="_blank" rel="noreferrer">Free Dictionary API</a> · 中文为 MyMemory 机器翻译，仅供学习参考';
 renderLists();
}
function renderLists() {
 document.querySelector('#saved-count').textContent = saved.length;
 document.querySelector('#saved-list').innerHTML = saved.length ? saved.map(item => `<div class="saved-item"><button data-word="${escapeHtml(item.word)}"><strong lang="en">${escapeHtml(item.word)}</strong><small>${escapeHtml(item.meaning)}</small></button><button class="remove" data-remove="${escapeHtml(item.word)}" aria-label="移除 ${escapeHtml(item.word)}">×</button></div>`).join('') : '<div class="empty-state"><span>♧</span>遇见喜欢的单词<br>点一下「加入单词本」</div>';
 document.querySelector('#history-list').innerHTML = history.length ? history.map(word => `<button data-word="${escapeHtml(word)}" lang="en">${escapeHtml(word)}</button>`).join('') : '<span class="history-empty">查过的单词会出现在这里</span>';
 document.querySelector('#clear-history').hidden = !history.length;
}
async function translate(text, signal) {
 const response = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en%7Czh-CN`, {signal});
 if (!response.ok) throw new Error('translation');
 const data = await response.json();
 if (data.responseStatus !== 200 || !data.responseData?.translatedText) throw new Error('translation');
 // Decode entities returned by the translation service without interpreting HTML.
 const parsed = new DOMParser().parseFromString(data.responseData.translatedText, 'text/html');
 return parsed.documentElement.textContent;
}
async function lookup(rawWord) {
 const word = rawWord.trim().toLowerCase();
 if (!/^[a-z]+(?:[-'][a-z]+)*$/.test(word)) { status.textContent = '请输入一个英文单词，例如 apple；暂不支持整句查询。'; input.focus(); return; }
 const id = ++requestId;
 if (activeController) activeController.abort();
 if ('speechSynthesis' in window) speechSynthesis.cancel();
 input.value = word; status.textContent = ''; card.setAttribute('aria-busy', 'true'); searchButton.disabled = true;
 const controller = new AbortController(); activeController = controller;
 const timeout = setTimeout(() => controller.abort(), 14000);
 try {
  let result;
  if (WORD_SEED[word]) { result = {...WORD_SEED[word], local:true}; }
  else {
   status.textContent = '正在查找单词和中文意思…';
   const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {signal:controller.signal});
   if (response.status === 404) throw new Error('not-found');
   if (!response.ok) throw new Error('network');
   const entries = await response.json();
   const entry = entries[0];
   const positions = {noun:'n.',verb:'v.',adjective:'adj.',adverb:'adv.',pronoun:'pron.',preposition:'prep.',conjunction:'conj.',interjection:'int.',exclamation:'int.',determiner:'det.'};
   const meanings = entry.meanings.slice(0,4).map(m => ({pos:positions[m.partOfSpeech] || m.partOfSpeech,zh:'',en:m.definitions.slice(0,2).map(d => d.definition).join(' ')}));
   const example = entry.meanings.flatMap(m => m.definitions).find(d => d.example)?.example || '';
   let missingTranslation = false;
   const translations = await Promise.allSettled([translate(word,controller.signal), ...meanings.map(m => translate(m.en.slice(0,450),controller.signal)), ...(example ? [translate(example.slice(0,450),controller.signal)] : [])]);
   if (id !== requestId) return;
   meanings.forEach((m,i) => { const item = translations[i+1]; if (item.status === 'fulfilled') m.zh = item.value; else missingTranslation = true; });
   if (!meanings.some(m => m.zh) && translations[0].status === 'fulfilled') meanings[0].zh = translations[0].value;
   result = {word:entry.word,phonetic:entry.phonetic || entry.phonetics.find(p => p.text)?.text || '',meanings,example,translation:example && translations[translations.length-1].status === 'fulfilled' ? translations[translations.length-1].value : ''};
   status.textContent = missingTranslation ? '部分中文翻译暂不可用，已保留英文释义。稍后可重试。' : '';
  }
  if (id !== requestId) return;
  current = result;
  history = [word, ...history.filter(item => item !== word)].slice(0,8);
  persist('wordlight-history',history);
  renderWord();
 } catch (error) {
  if (id !== requestId) return;
  status.textContent = error.message === 'not-found' ? `没有找到“${word}”，请检查拼写。` : error.name === 'AbortError' ? '查询超时，请稍后重试，或试试 hello、book 等内置单词。' : '暂时连接不到词典，请检查网络。你仍可查询 hello、book、apple 等内置单词。';
 } finally { clearTimeout(timeout); if (id === requestId) { card.setAttribute('aria-busy','false'); searchButton.disabled = false; } }
}
function speak(text, slow, button) {
 if (!('speechSynthesis' in window)) { status.textContent = '当前浏览器不支持朗读，请使用新版 Edge 或 Chrome。'; return; }
 speechSynthesis.cancel();
 document.querySelectorAll('.speaking').forEach(item => item.classList.remove('speaking'));
 const utterance = new SpeechSynthesisUtterance(text); utterance.lang = 'en-US'; utterance.rate = slow ? .65 : .88;
 const voices = speechSynthesis.getVoices(); const voice = voices.find(item => item.lang === 'en-US') || voices.find(item => item.lang.startsWith('en'));
 if (voice) utterance.voice = voice;
 utterance.onstart = () => button.classList.add('speaking');
 utterance.onend = () => button.classList.remove('speaking');
 utterance.onerror = event => { button.classList.remove('speaking'); if (!['interrupted','canceled'].includes(event.error)) status.textContent = '朗读暂不可用，请检查设备是否安装了英语语音。'; };
 speechSynthesis.speak(utterance);
}
document.querySelector('#search-form').addEventListener('submit', event => { event.preventDefault(); lookup(input.value); });
document.addEventListener('click', event => {
 const button = event.target.closest('button'); if (!button) return;
 if (button.dataset.word) lookup(button.dataset.word);
 if (button.dataset.speak) speak(button.dataset.speak === 'example' ? current.example : current.word,button.dataset.speak === 'slow',button);
 if (button.id === 'save-word') {
  if (saved.some(item => item.word === current.word)) saved = saved.filter(item => item.word !== current.word);
  else saved.unshift({word:current.word,meaning:current.meanings[0].zh || current.meanings[0].en});
  persist('wordlight-saved',saved); renderWord();
 }
 if (button.dataset.remove) { saved = saved.filter(item => item.word !== button.dataset.remove); persist('wordlight-saved',saved); renderWord(); }
 if (button.id === 'clear-history') { history = []; persist('wordlight-history',history); renderLists(); }
});
current = {...current,local:true}; renderWord();
