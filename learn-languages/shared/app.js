/*
 * تعلم الإنجليزية مجانًا — Built by Abdallah El-Daly
 *
 * الملف ده فيه "تشغيل" اللعبة. البيانات نفسها في data.js:
 *   WORDS      : قايمة [كلمة إنجليزي، معناها]
 *   SENTENCES  : قايمة [جملة إنجليزي، ترجمتها]
 *   CATEGORIES : اسم كل مجموعة جمل، بنفس ترتيب المجموعات
 *
 * عشان تضيف جمل: زوّدها في آخر SENTENCES، وضيف اسم لكل 12 جملة في CATEGORIES.
 */

// ========== 1. الإعدادات ==========
const SENTENCES_PER_LEVEL = 12;
const WORDS_PER_LEVEL = 20;
const BLITZ_SECONDS = 60;
const STORAGE_KEY = LANG.storageKey; // ما تغيرش الاسم ده، وإلا تقدم اللاعبين هيضيع

const app = document.getElementById('app');

// ========== 2. حفظ تقدم اللاعب في المتصفح ==========
// xp: النقاط | done: المستويات المخلصة | miss: الأغلاط | best: أحسن رقم في التحدي
let player = { xp: 0, done: {}, miss: {}, best: 0 };
try {
  Object.assign(player, JSON.parse(localStorage.getItem(STORAGE_KEY)));
} catch (error) { /* لو التخزين مقفول، اللعبة بتشتغل عادي من غير حفظ */ }

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(player)); } catch (error) {}
}

// ========== 3. حالة اللعبة ==========
let kind = 's';                  // 's' = جمل، 'w' = كلمات
const level = { s: 0, w: 0 };    // المستوى المختار لكل نوع (بيبدأ من صفر)
let game = null;                 // الجولة الشغالة دلوقتي

const items = () => (kind === 'w' ? WORDS : SENTENCES);
const levelSize = () => (kind === 'w' ? WORDS_PER_LEVEL : SENTENCES_PER_LEVEL);
const levelCount = () => Math.ceil(items().length / levelSize());

// ========== 4. أدوات مساعدة ==========
// ترتيب عشوائي
function shuffle(list) {
  return list
    .map(item => [Math.random(), item])
    .sort((a, b) => a[0] - b[0])
    .map(pair => pair[1]);
}

// إنشاء عنصر في الصفحة
function el(tag, className, text, onClick) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  if (onClick) element.onclick = onClick;
  return element;
}
const button = (text, onClick, className) => el('button', className, text, onClick);
const add = (...elements) => app.append(...elements);
function row(...elements) {
  const box = el('div', 'row');
  box.append(...elements);
  return box;
}
function clearScreen() { app.textContent = ''; }

// ========== 5. الصوت والاحتفال ==========
// بندوّر على صوت نسائي للغة دي من الأصوات اللي في جهاز المستخدم
const FEMALE_NAMES = /female|samantha|zira|aria|jenny|karen|google|anna|katja|hedda|helena|monica|mónica|paulina|elvira|amelie|amélie|audrey|hortense|denise|alva|sofie|hillevi|yelda|filiz|emel|kyoko|nanami|haruka|ayumi/i;
function femaleVoice() {
  const voices = speechSynthesis.getVoices()
    .filter(voice => voice.lang.toLowerCase().startsWith(LANG.speech.slice(0, 2)));
  return voices.find(voice => FEMALE_NAMES.test(voice.name) && !/male(?<!female)/i.test(voice.name))
    || voices[0] || null;
}

// نطق النص بصوت الجهاز
function say(text, speed = 0.9) {
  try {
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = LANG.speech;
    speech.voice = femaleVoice();
    speech.pitch = 1.15; // صوت أعلى شوية عشان يبقى حيوي
    speech.rate = speed;
    speechSynthesis.speak(speech);
  } catch (error) {}
}

// نغمة للإجابة الصح أو الغلط
let audio;
function beep(isCorrect) {
  try {
    audio = audio || new AudioContext();
    const notes = isCorrect ? [660, 880] : [220, 160];
    notes.forEach((frequency, i) => {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.value = 0.08;
      tone.connect(volume).connect(audio.destination);
      tone.start(audio.currentTime + i * 0.1);
      tone.stop(audio.currentTime + i * 0.1 + 0.1);
    });
  } catch (error) {}
}

// نجوم بتقع من فوق (بتتلغي لو المستخدم مقلل الحركة)
function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const icons = ['🎉', '⭐', '✨', '🎊'];
  for (let i = 0; i < 24; i++) {
    const star = el('span', 'fx', icons[i % icons.length]);
    star.style.left = Math.random() * 95 + '%';
    star.style.animationDelay = Math.random() * 0.4 + 's';
    document.body.append(star);
    setTimeout(() => star.remove(), 1800);
  }
}

// لقب اللاعب حسب نقاطه
function rank() {
  if (player.xp < 200) return '🐣 مبتدئ';
  if (player.xp < 1000) return '🚶 متعلّم';
  if (player.xp < 3000) return '🏃 شاطر';
  if (player.xp < 8000) return '🦅 محترف';
  return '👑 أسطورة';
}

// ========== 6. معاني الكلمات ==========
let dictionary;
function meaning(word) {
  dictionary = dictionary || new Map(WORDS.map(([w, m]) => [w.toLowerCase(), m]));
  const clean = word.toLowerCase().replace(/[^\p{L}']/gu, '');
  // نجرب الكلمة زي ما هي، وبعدين من غير الإضافات (s / ed / ing)
  const guesses = [
    clean,
    clean.replace(/s$/, ''), clean.replace(/es$/, ''),
    clean.replace(/ed$/, ''), clean.replace(/d$/, ''),
    clean.replace(/ing$/, ''), clean.replace(/ing$/, 'e'),
  ];
  if (clean.includes("'")) guesses.push(clean.replace(/'.*/, ''), clean.replace(/.*'/, ''));
  const found = guesses.find(guess => dictionary.has(guess));
  return found !== undefined ? dictionary.get(found) : 'مفيش معنى متسجل';
}

// جملة كل كلمة فيها بتتداس وتظهر معناها
function clickableSentence(text) {
  const sentence = el('div', 'big en');
  const hint = el('div', 'muted');
  text.split(' ').forEach(word => {
    const span = el('span', 'word', word, () => {
      if (WORDS.length && (!LANG.fewWords || meaning(word) !== 'مفيش معنى متسجل')) hint.textContent = `${word.replace(/[.,?!]/g, '')}: ${meaning(word)}`;
      say(word);
    });
    span.tabIndex = 0;
    span.onkeydown = event => { if (event.key === 'Enter') span.click(); };
    sentence.append(span, ' ');
  });
  const box = el('div');
  box.append(sentence, hint);
  return box;
}

// صفحة كل الكلمات اللي في الجمل، مع بحث
function showDictionary() {
  clearScreen();
  const allText = SENTENCES.map(pair => pair[0].toLowerCase()).join(' ');
  const words = [...new Set(allText.match(/\p{L}+(?:'\p{L}+)?/gu))].sort();
  const search = el('input');
  search.placeholder = 'دوّر على كلمة';
  const list = el('div', 'column');

  function showResults() {
    list.textContent = '';
    words
      .filter(word => word.startsWith(search.value.toLowerCase()))
      .slice(0, 100) // أول 100 نتيجة بس عشان الصفحة تفضل سريعة
      .forEach(word => list.append(button(`${word} — ${meaning(word)}`, () => say(word))));
  }
  search.oninput = showResults;

  add(button('الرئيسية', showHome), el('h2', '', `كل كلمات الجمل (${words.length})`), search, list);
  showResults();
}

// ========== 7. الشاشة الرئيسية ==========
// قايمة اختيار (select) ولما تتغير نعيد رسم الشاشة
function addSelect(label, options, value, onPick) {
  const select = el('select');
  select.setAttribute('aria-label', label);
  options.forEach(([optionValue, text]) => {
    const option = el('option', '', text);
    option.value = optionValue;
    select.append(option);
  });
  select.value = value;
  select.onchange = () => { onPick(select.value); showHome(); };
  add(el('div', 'muted', label), row(select));
}

// اختيار مجموعة الجمل: التصنيف الأول وبعدين المجموعة
function addSentencePicker(current) {
  const baseName = name => name.replace(/ \d+$/, ''); // "البيت 3" تبقى "البيت"
  const categories = [...new Set(CATEGORIES.map(baseName))];
  const chosen = baseName(CATEGORIES[current]);
  const groups = CATEGORIES.map((_, i) => i).filter(i => baseName(CATEGORIES[i]) === chosen);

  addSelect('التصنيف', categories.map(name => [name, name]), chosen,
    name => { level.s = CATEGORIES.findIndex(c => baseName(c) === name); });

  if (groups.length > 1) {
    const options = groups.map((i, n) =>
      [i, `${player.done['s' + i] ? '✅ ' : ''}${n + 1} من ${groups.length}`]);
    addSelect('المجموعة', options, current, value => { level.s = Number(value); });
  }
}

// اختيار مستوى الكلمات برقم
function addWordPicker(current) {
  const goTo = number => {
    level.w = Math.max(0, Math.min(levelCount() - 1, number));
    showHome();
  };
  const input = el('input');
  input.type = 'number';
  input.min = 1;
  input.max = levelCount();
  input.value = current + 1;
  input.setAttribute('aria-label', 'رقم المستوى');
  input.onchange = () => goTo((Number(input.value) || 1) - 1);

  add(el('div', 'muted', `المستوى${player.done['w' + current] ? ' ✅' : ''} — كل ما الرقم يزيد الكلمات بتبقى أقل شيوعًا`));
  add(row(button('السابق', () => goTo(current - 1)), input, button('التالي', () => goTo(current + 1))));
}

function showHome() {
  game = null;
  clearScreen();

  const total = levelCount();
  const current = level[kind] = Math.min(level[kind], total - 1);
  const finished = Object.keys(player.done).filter(key => key[0] === kind).length;

  add(el('h1', '', LANG.title));
  add(el('div', 'muted', `${rank()} — نقاطك: ${player.xp} ⭐ — أحسن تحدي: ${player.best} — خلصت ${finished} من ${total} مستوى`));
  const bar = el('progress');
  bar.max = total;
  bar.value = finished;
  add(bar);

  const tab = (type, text) =>
    button(text, () => { kind = type; showHome(); }, kind === type ? 'active' : '');
  if (WORDS.length) add(row(tab('s', `جمل كل يوم (${SENTENCES.length})`), tab('w', 'الكلمات')));

  if (kind === 's') addSentencePicker(current);
  else addWordPicker(current);

  const size = levelSize();
  const levelItems = items().slice(current * size, (current + 1) * size);
  const menu = el('div', 'column');
  menu.append(
    button('📖 اتعلّم الأول', () => startGame('learn', levelItems), 'primary'),
    button('✅ اختار المعنى', () => startGame('pick', levelItems)),
    button('🎧 اسمع واختار', () => startGame('hear', levelItems)),
    kind === 'w'
      ? (LANG.noSpaces ? '' : button('⌨️ اسمع واكتب', () => startGame('type', levelItems)))
      : LANG.noSpaces ? '' : button('🧩 رتّب الجملة', () => startGame('order', levelItems)),
    button(`⚡ تحدي الـ${BLITZ_SECONDS} ثانية`, startBlitz, 'primary'),
  );

  const mistakes = items().filter(pair => player.miss[pair[0]]);
  if (mistakes.length) {
    menu.append(button(`🔁 راجع أغلاطك (${mistakes.length})`,
      () => startGame('pick', mistakes.slice(0, 20), true)));
  }
  if (WORDS.length && !LANG.fewWords) menu.append(button('📚 كل كلمات الجمل', showDictionary));
  add(menu);
}

// ========== 8. الجولة ==========
// mode: learn | pick | hear | type | order | blitz
function startGame(mode, list, isReview = false) {
  game = {
    mode,
    isReview,
    questions: mode === 'learn' ? list : shuffle(list),
    index: 0,
    correct: 0,
    tries: 0,
    combo: 0, // إجابات صح ورا بعض
    levelKey: kind + level[kind],
    endsAt: Date.now() + BLITZ_SECONDS * 1000,
  };
  showQuestion();
}

const secondsLeft = () => Math.max(0, Math.ceil((game.endsAt - Date.now()) / 1000));

function startBlitz() {
  const pool = kind === 'w' ? WORDS.slice(0, 1000) : SENTENCES;
  startGame('blitz', shuffle(pool).slice(0, 100));
  const thisGame = game;
  const timer = setInterval(() => {
    if (game !== thisGame) return clearInterval(timer); // اللاعب خرج من التحدي
    const clock = document.getElementById('clock');
    if (clock) clock.textContent = `⏱️ ${secondsLeft()}`;
    if (secondsLeft() === 0) {
      clearInterval(timer);
      game.index = game.questions.length;
      showQuestion();
    }
  }, 250);
}

function nextQuestion() {
  game.index++;
  showQuestion();
}

function questionTitle() {
  if (game.mode === 'blitz') return `⚡ تحدي الـ${BLITZ_SECONDS} ثانية`;
  if (game.isReview) return '🔁 مراجعة الأغلاط';
  if (kind === 's') return `الموضوع: ${CATEGORIES[level.s]}`;
  return `الكلمات: المستوى ${level.w + 1}`;
}

function showQuestion() {
  clearScreen();
  if (game.index >= game.questions.length) return showResult();

  const { mode } = game;
  const [english, arabic, roman] = game.questions[game.index]; // roman: نطق بحروف لاتينية (للياباني)
  const englishView = () => {
    const view = kind === 's' && !LANG.noSpaces ? clickableSentence(english) : el('div', 'big en', english);
    if (roman) view.append(el('div', 'muted en', roman));
    return view;
  };

  // الشريط اللي فوق: رجوع + العداد + التايمر
  const counter = el('div', 'muted', `${game.index + 1} / ${game.questions.length}  🔥 ${game.combo}`);
  add(row(button('الرئيسية', showHome), counter));
  if (mode === 'blitz') {
    const clock = el('div', 'big', `⏱️ ${secondsLeft()}`);
    clock.id = 'clock';
    add(clock);
  }

  const bar = el('progress');
  bar.max = game.questions.length;
  bar.value = game.index;
  const card = el('div', 'card');
  add(el('h2', '', questionTitle()), bar, card);

  const listenButtons = () =>
    row(button('🔊 اسمع', () => say(english)), button('🐢 ببطء', () => say(english, 0.55)));

  // وضع المذاكرة: مفيش أسئلة
  if (mode === 'learn') {
    card.append(englishView(), el('div', 'big', arabic));
    const back = () => { game.index = Math.max(0, game.index - 1); showQuestion(); };
    add(listenButtons(), row(button('رجوع', back), button('التالي', nextQuestion, 'primary')));
    say(english);
    return;
  }

  // محتوى الكارت حسب نوع السؤال
  if (mode === 'pick' || mode === 'blitz') card.append(el('div', 'big en', english));
  if (mode === 'hear') card.append(el('div', 'big', '🎧'), el('div', 'muted', 'اسمع واختار المعنى'));
  if (mode === 'type' || mode === 'order') {
    const help = mode === 'type'
      ? `اكتب الكلمة بـ${LANG.name}، أول حرف ${english[0]} وعدد الحروف ${english.length}`
      : 'دوس على الكلمات بالترتيب';
    card.append(el('div', 'big', arabic), el('div', 'muted', help));
  }
  add(listenButtons());
  if (mode !== 'order') say(english);

  // التصحيح: بيتنادى مرة واحدة بس لكل سؤال
  let answered = false;
  function finish(isCorrect) {
    if (answered) return;
    answered = true;
    game.tries++;
    game.combo = isCorrect ? game.combo + 1 : 0;
    beep(isCorrect);

    if (isCorrect) {
      game.correct++;
      player.xp += 10 + Math.min(game.combo, 10); // مكافأة على الإجابات المتتالية
      if (game.combo % 5 === 0) celebrate();
      if (game.isReview) delete player.miss[english];
    } else {
      player.miss[english] = 1;
    }
    save();

    if (mode === 'blitz') { // في التحدي ننقل لوحدنا
      const thisGame = game;
      const thisIndex = game.index;
      setTimeout(() => {
        if (game === thisGame && game.index === thisIndex) nextQuestion();
      }, 700);
      return;
    }

    const feedback = el('div', 'card');
    feedback.append(el('div', '', isCorrect ? 'صح! 🎉' : 'الإجابة الصح:'), englishView(), el('div', '', arabic));
    add(feedback, row(button('كمّل', nextQuestion, 'primary')));
    feedback.scrollIntoView({ block: 'nearest' });
  }

  if (mode === 'pick' || mode === 'hear' || mode === 'blitz') showChoices(arabic, answered, finish);
  if (mode === 'type') showTyping(english, finish);
  if (mode === 'order') showWordOrder(english, finish);
}

// أربع اختيارات: واحد صح وتلاتة غلط
function showChoices(rightAnswer, _, finish) {
  const wrong = shuffle(items().filter(pair => pair[1] !== rightAnswer)).slice(0, 3).map(pair => pair[1]);
  const box = el('div', 'column');
  let picked = false;
  shuffle([rightAnswer, ...wrong]).forEach(choice => {
    const choiceButton = button(choice, () => {
      if (picked) return;
      picked = true;
      const isCorrect = choice === rightAnswer;
      choiceButton.className = isCorrect ? 'correct' : 'wrong';
      finish(isCorrect);
    });
    box.append(choiceButton);
  });
  add(box);
}

// كتابة الكلمة
function showTyping(english, finish) {
  const input = el('input', 'en');
  input.autocomplete = 'off';
  input.autocapitalize = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', `الكلمة بـ${LANG.name}`);
  const check = () => {
    const typed = input.value.trim().toLowerCase();
    if (typed) finish(typed === english.toLowerCase());
  };
  input.onkeydown = event => { if (event.key === 'Enter') check(); };
  add(input, row(button('اتأكد', check, 'primary')));
  input.focus();
}

// ترتيب كلمات الجملة
function showWordOrder(english, finish) {
  const words = english.split(' ');
  const answer = el('div', 'row en');
  const bank = el('div', 'row en');
  const chosen = [];
  shuffle(words).forEach(word => {
    const wordButton = button(word, () => {
      chosen.push(word);
      answer.append(el('span', 'big', word));
      wordButton.remove();
      if (chosen.length === words.length) finish(chosen.join(' ') === english);
    });
    bank.append(wordButton);
  });
  const reset = () => { if (chosen.length < words.length) showQuestion(); };
  add(answer, bank, row(button('امسح وابدأ تاني', reset)));
}

// ========== 9. النتيجة ==========
function showResult() {
  const { mode, correct, tries, isReview, levelKey } = game;
  const total = game.questions.length;
  const card = el('div', 'card');

  if (mode === 'blitz') {
    player.best = Math.max(player.best, correct);
    save();
    celebrate();
    card.append(el('div', 'big', `⚡ ${correct} إجابة صح`),
      el('div', '', `من ${tries} محاولة — أحسن رقم ليك: ${player.best}`));
    add(card, row(button('العب تاني', startBlitz, 'primary'), button('الرئيسية', showHome)));
    return;
  }

  const passed = mode !== 'learn' && correct >= total * 0.8; // النجاح من 80%
  if (passed) celebrate();
  if (passed && !isReview) {
    player.done[levelKey] = 1;
    save();
  }

  const title = mode === 'learn' ? 'خلصت المذاكرة 👏' : passed ? 'ممتاز! 🏆' : 'قربت، جرّب تاني 💪';
  const details = mode === 'learn' ? 'دلوقتي اختبر نفسك' : `جاوبت ${correct} من ${total} صح`;
  card.append(el('div', 'big', title), el('div', '', details));
  add(card, row(button('ارجع للمستوى', showHome, 'primary')));
  if (passed && !isReview) {
    add(row(button('المستوى اللي بعده', () => { level[kind]++; showHome(); })));
  }
}

// ========== 10. البداية ==========
showHome();

// ========== 11. عداد الزوار ==========
// الرقم متخزن في خدمة خارجية (Abacus)، فتحديث الموقع بـ git ما بيأثرش عليه.
// كل متصفح بيتعد مرة واحدة بس، وبعد كده بنقرا الرقم من غير ما نزوده.
async function showVisitors() {
  const box = document.getElementById('visitors');
  if (!box || !location.hostname.endsWith('github.io')) return; // ما نعدش التجارب المحلية
  const flag = 'counted-' + LANG.code;
  let counted = false;
  try { counted = localStorage.getItem(flag); } catch (error) {}
  try {
    const action = counted ? 'get' : 'hit';
    const response = await fetch(`https://abacus.jasoncameron.dev/${action}/abdallaheldaly-languages/${LANG.code}`);
    const data = await response.json();
    if (typeof data.value !== 'number') return;
    box.textContent = `👥 عدد الزوار: ${data.value}`;
    try { localStorage.setItem(flag, '1'); } catch (error) {}
  } catch (error) { /* لو الخدمة واقعة، اللعبة بتشتغل عادي */ }
}
showVisitors();
