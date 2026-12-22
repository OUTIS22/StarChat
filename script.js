import './storage.js';
import './crypto.js';

const $ = (id) => document.getElementById(id);
const store = window.StarStorage;
const profileNames = { L: '💙 L', N: '💖 N' };

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, text, onClick) {
  const b = make('button', className, text);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

// ---------- გასვლა ----------
const logoutButton = button('profile-change-button', '👤', () => {
  if (confirm('გინდა ანგარიშიდან გასვლა?')) store.logout();
});
logoutButton.title = 'გასვლა';
document.querySelector('header').appendChild(logoutButton);

// ---------- ჩანართები ----------
const tabs = document.querySelectorAll('.tab');
tabs.forEach(tab => tab.addEventListener('click', () => {
  tabs.forEach(t => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.panel').forEach(p =>
    p.classList.toggle('active', p.id === tab.dataset.tab));
}));

// ---------- კატეგორიები ----------
const categories = {
  media: ['🖼️ მედია', 'ფოტოები და ვიდეოები'],
  stories: ['📖 ისტორიები', 'ჩვენი ამბები'],
  music: ['🎵 მუსიკა', 'ჩვენი სიმღერები'],
  opinions: ['💭 მოსაზრებები', 'ფიქრები და იდეები'],
  letters: ['💌 წერილები', 'სიტყვები ერთმანეთისთვის'],
  works: ['✍️ ნაწარმოებები', 'ლექსები და მოთხრობები'],
  ideas: ['🌠 იდეები', 'ოცნებები და გეგმები'],
  dates: ['📅 მნიშვნელოვანი თარიღები', 'მნიშვნელოვანი თარიღები'],
  favorites: ['🔖 რჩეულები', 'ყველაზე ძვირფასი ჩანაწერები'],
  other: ['📚 სხვა ჩანაწერები', 'ყველაფერი დანარჩენი']
};
const categoryTitle = (key) => categories[key] ? categories[key][0] : 'ჩანაწერი';

let currentCategory = null;
let selectedFile = null;

function showPage(id) {
  ['universeHome', 'categoryPage', 'entryFormPage'].forEach(p => { $(p).hidden = p !== id; });
}

function showCategory(key) {
  if (!categories[key]) return;
  currentCategory = key;
  showPage('categoryPage');
  $('categoryPageTitle').textContent = categories[key][0];
  $('categoryPageDescription').textContent = categories[key][1];
  renderCategory();
}

function setFile(file) {
  selectedFile = file || null;
  $('fileName').textContent = selectedFile ? '✅ ' + selectedFile.name : '';
}

$('categoryGrid').addEventListener('click', (e) => {
  const card = e.target.closest('[data-category]');
  if (card) showCategory(card.dataset.category);
});
$('backToUniverse').addEventListener('click', () => showPage('universeHome'));
$('backToCategory').addEventListener('click', () => showCategory(currentCategory));
$('addEntryButton').addEventListener('click', () => {
  $('entryForm').reset();
  setFile(null);
  $('entryCategory').value = currentCategory;
  $('entryStatus').textContent = '';
  showPage('entryFormPage');
});

[['pickMedia', 'entryMedia'], ['pickAudio', 'entryAudio']].forEach(([pick, input]) => {
  $(pick).addEventListener('click', () => {
    $(input).value = '';
    $(input).click();
  });
  $(input).addEventListener('change', () => {
    if ($(input).files[0]) setFile($(input).files[0]);
  });
});

$('entryForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = $('entryTitle').value.trim();
  if (!title) return;
  const submit = e.target.querySelector('[type="submit"]');
  const category = $('entryCategory').value;
  submit.disabled = true;
  $('entryStatus').textContent = 'ინახება... ⏳';
  const saved = await store.addEntry({
    title,
    content: $('entryContent').value.trim(),
    category,
    visibility: $('entryVisibility').value,
    file: selectedFile
  });
  submit.disabled = false;
  $('entryStatus').textContent = saved ? '' : 'შენახვა ვერ მოხერხდა.';
  if (saved) showCategory(category);
});

// ---------- სრული ეკრანი და zoom ----------
const stage = $('lbStage');
let image = null;
let scale = 1, x = 0, y = 0;
const pointers = new Map();

function draw() {
  if (!image) return;
  if (scale === 1) { x = 0; y = 0; }
  image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  $('lbReset').textContent = Math.round(scale * 100) + '%';
}

function zoom(value) {
  const next = Math.min(8, Math.max(1, value));
  x *= next / scale;
  y *= next / scale;
  scale = next;
  draw();
}

function openLightbox(kind, url) {
  scale = 1; x = 0; y = 0;
  pointers.clear();
  const node = make(kind === 'image' ? 'img' : 'video', kind === 'image' ? 'lb-image' : 'lb-video');
  node.src = url;
  image = kind === 'image' ? node : null;
  if (image) {
    image.draggable = false;
    image.style.maxWidth = '100%';
    image.style.maxHeight = '100%';
    image.style.transformOrigin = 'center';
  } else {
    node.controls = true;
    node.autoplay = true;
    node.setAttribute('playsinline', '');
  }
  stage.replaceChildren(node);
  $('lbControls').hidden = !image;
  $('lightbox').hidden = false;
  draw();
}

$('lbClose').addEventListener('click', () => {
  stage.replaceChildren();
  image = null;
  $('lightbox').hidden = true;
});
$('lbIn').addEventListener('click', () => zoom(scale * 1.5));
$('lbOut').addEventListener('click', () => zoom(scale / 1.5));
$('lbReset').addEventListener('click', () => zoom(1));

stage.addEventListener('pointerdown', (e) => {
  if (!image) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
stage.addEventListener('pointermove', (e) => {
  const old = pointers.get(e.pointerId);
  if (!image || !old) return;
  const point = { x: e.clientX, y: e.clientY };
  if (pointers.size === 2) {
    const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
    const before = Math.hypot(old.x - other.x, old.y - other.y);
    const after = Math.hypot(point.x - other.x, point.y - other.y);
    if (before) zoom(scale * after / before);
  } else if (scale > 1) {
    x += point.x - old.x;
    y += point.y - old.y;
    draw();
  }
  pointers.set(e.pointerId, point);
});
['pointerup', 'pointercancel'].forEach(type =>
  stage.addEventListener(type, (e) => pointers.delete(e.pointerId)));
stage.addEventListener('dblclick', () => zoom(scale > 1 ? 1 : 2.5));

// ---------- მედია ----------
function buildMedia(entry) {
  if (!entry.fileId || !['image', 'video', 'audio'].includes(entry.fileType)) return null;
  const tag = entry.fileType === 'image' ? 'img' : entry.fileType;
  const node = make(tag, tag === 'audio' ? 'card-audio' : 'card-media');
  if (tag === 'audio') {
    node.controls = true;
    node.addEventListener('play', () =>
      document.querySelectorAll('audio').forEach(a => { if (a !== node) a.pause(); }));
  }
  if (tag === 'video') {
    node.muted = true;
    node.preload = 'metadata';
    node.setAttribute('playsinline', '');
  }
  let url = null;
  if (tag !== 'audio') {
    node.addEventListener('click', () => { if (url) openLightbox(entry.fileType, url); });
  }
  store.getFile(entry.fileId)
    .then(blob => {
      url = URL.createObjectURL(blob);
      node.src = tag === 'video' ? url + '#t=0.1' : url;
    })
    .catch(err => console.error('File:', err.message));
  return node;
}

// ---------- რეაქციები ----------
function buildReactions(entry) {
  const box = make('div');
  const row = make('div', 'reactions');
  const info = [];
  store.ALLOWED_REACTIONS.forEach(emoji => {
    const who = entry.reactions[emoji] || [];
    const active = who.includes(store.getProfile()) ? ' active' : '';
    row.appendChild(button('reaction-button' + active,
      who.length ? emoji + ' ' + who.length : emoji,
      () => store.toggleReaction(entry.id, emoji)));
    if (who.length) info.push(emoji + ' — ' + who.map(w => profileNames[w] || w).join(', '));
  });
  box.appendChild(row);
  if (info.length) box.appendChild(make('p', 'reaction-who', info.join('\n')));
  return box;
}

// ---------- კომენტარები ----------
function commentForm(entryId, parentId, placeholder) {
  const form = make('form', 'comment-form');
  const input = make('input');
  input.placeholder = placeholder;
  input.autocomplete = 'off';
  const send = make('button', '', '➤');
  send.type = 'submit';
  form.append(input, send);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    send.disabled = true;
    await store.addComment(entryId, input.value, parentId);
    send.disabled = false;
  });
  return form;
}

function buildComments(entry) {
  const box = make('div', 'comments');
  box.appendChild(make('h5', '', '💬 კომენტარები (' + entry.comments.length + ')'));

  function addComment(c, isReply) {
    const item = make('div', isReply ? 'comment reply' : 'comment');
    item.append(make('strong', '', profileNames[c.author] || ''), make('p', '', c.text));
    const actions = make('div', 'comment-actions');
    if (!isReply) {
      let form = null;
      actions.appendChild(button('', '↩️ პასუხი', () => {
        if (form) { form.remove(); form = null; return; }
        form = commentForm(entry.id, c.id, 'დაწერე პასუხი...');
        item.appendChild(form);
        form.querySelector('input').focus();
      }));
    }
    if (c.author === store.getProfile()) {
      actions.appendChild(button('', 'წაშლა', () => {
        if (confirm('წავშალო კომენტარი?')) store.deleteComment(entry.id, c.id);
      }));
    }
    item.appendChild(actions);
    box.appendChild(item);
  }

  entry.comments.filter(c => !c.parentId).forEach(c => {
    addComment(c, false);
    entry.comments.filter(r => r.parentId === c.id).forEach(r => addComment(r, true));
  });
  box.appendChild(commentForm(entry.id, null, 'დაწერე კომენტარი...'));
  return box;
}

// ---------- ბარათები და ძიება ----------
function createCard(entry) {
  const card = make('article', 'knowledge-card');
  card.appendChild(make('h4', '', entry.title));
  const media = buildMedia(entry);
  if (media) card.appendChild(media);
  if (entry.content) card.appendChild(make('p', '', entry.content));
  const visibility = entry.visibility === 'private' ? '🔒 პირადი' : '🌍 საერთო';
  card.appendChild(make('p', 'entry-meta',
    `${categoryTitle(entry.category)} · ${visibility} (${profileNames[entry.author] || ''})`));
  card.append(buildReactions(entry), buildComments(entry));
  if (entry.author === store.getProfile()) {
    card.appendChild(button('delete-button', 'წაშლა', () => {
      if (confirm('ნამდვილად გინდა წაშლა?')) store.deleteEntry(entry.id);
    }));
  }
  return card;
}

function normalize(text) {
  return String(text || '').toLocaleLowerCase()
    .replace(/[.,!?;:()[\]{}"'“”‘’]/g, ' ').replace(/\s+/g, ' ').trim();
}

function renderCategory() {
  if (!currentCategory) return;
  const list = store.getEntries().filter(e => e.category === currentCategory);
  $('categoryCount').textContent = list.length + ' ჩანაწერი';
  if (list.length) $('categoryEntries').replaceChildren(...list.map(createCard));
  else $('categoryEntries').replaceChildren(make('p', 'empty-note', 'აქ ჯერ ჩანაწერები არ არის. ✨'));
}

function renderSearch() {
  const text = normalize($('universeSearch').value);
  const results = $('searchResults');
  results.replaceChildren();
  if (!text) return;
  const found = store.getEntries().filter(e => normalize(e.title + ' ' + e.content).includes(text));
  results.appendChild(make('h3', '', 'ძიების შედეგები'));
  if (found.length) results.append(...found.map(createCard));
  else results.appendChild(make('p', 'empty-note', 'ვერაფერი მოიძებნა. 🌙'));
}
$('universeSearch').addEventListener('input', renderSearch);

// ---------- ბოტი ----------
const STOP_WORDS = ['და', 'რა', 'არის', 'ეს', 'ის', 'მე', 'შენ', 'ჩვენ', 'რომ', 'თუ',
  'კი', 'არ', 'რას', 'როდის', 'სად', 'ვინ', 'მითხარი', 'მაჩვენე'];
const stem = (word) => word.slice(0, 5);
const shorten = (text, max) => text.length > max ? text.slice(0, max) + '...' : text;

function score(title, body, keys) {
  const inTitle = normalize(title).split(' ').map(stem);
  const inBody = normalize(body).split(' ').map(stem);
  return keys.reduce((sum, k) => sum + (inTitle.includes(k) ? 3 : inBody.includes(k) ? 1 : 0), 0);
}

function best(list, rate, count) {
  return list.map(item => ({ item, points: rate(item) }))
    .filter(r => r.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, count)
    .map(r => r.item);
}

function describe(e, i) {
  const line = `${i + 1}) „${e.title}“ — ${categoryTitle(e.category)}, ${profileNames[e.author] || ''}`;
  return e.content ? line + '\n' + shorten(e.content, 120) : line;
}

function answer(question) {
  const q = normalize(question);
  const entries = store.getEntries();
  if (/^(გამარჯობა|სალამი|hi|hello)/.test(q)) {
    return `გამარჯობა ${profileNames[store.getProfile()] || ''}! ✨ რას გავიხსენებთ?`;
  }
  if (q.includes('ბოლო ჩანაწერ')) {
    return entries.length ? entries.slice(0, 3).map(describe).join('\n\n') : 'ჯერ ჩანაწერები არ გვაქვს. 🌙';
  }
  if (q.includes('რამდენი ჩანაწერ')) return `ჩვენს სამყაროში ახლა ${entries.length} ჩანაწერია. ✨`;

  const keys = q.split(' ').filter(w => w.length > 2 && !STOP_WORDS.includes(w)).map(stem);
  const found = best(entries,
    e => score(e.title, e.content + ' ' + e.comments.map(c => c.text).join(' '), keys), 3);
  if (found.length) return 'ვიპოვე:\n\n' + found.map(describe).join('\n\n');

  const memory = best(store.getMemory(), m => score('', m.text, keys), 2);
  if (memory.length) {
    return 'ამ თემაზე ადრე გვისაუბრია:\n\n' + memory.map(m => '• ' + shorten(m.text, 140)).join('\n');
  }
  return 'ამაზე ჩანაწერი ვერ ვიპოვე. 🌙';
}

// ---------- ჩატი ----------
const chat = $('chat');
const welcome = chat.innerHTML;

function addMessage(text, sender) {
  chat.appendChild(make('div', 'message ' + sender, text));
  chat.scrollTop = chat.scrollHeight;
}

$('chatForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('messageInput').value.trim();
  if (!text || !store.getProfile()) return;
  const reply = answer(text);
  $('messageInput').value = '';
  addMessage(text, 'user');
  await store.saveChatMessage('user', text);
  addMessage(reply, 'bot');
  await store.saveChatMessage('bot', reply);
});

$('newChat').addEventListener('click', () => { chat.innerHTML = welcome; });

// ---------- მონაცემების განახლება ----------
window.addEventListener('starchat:changed', () => {
  renderCategory();
  renderSearch();
});

window.addEventListener('starchat:ready', () => {
  const messages = store.getChatMessages();
  chat.innerHTML = messages.length ? '' : welcome;
  messages.forEach(m => addMessage(m.text, m.sender));
});