import { supabase } from './supabase-client.js';
import { signIn, signOut, getCurrentUserAndProfile } from './auth.js';

const BUCKET = 'starchat-media';
let me = null;          // { id, handle }
let handles = {};       // id -> L / N
let entries = [];
let chat = [];

const emit = () => window.dispatchEvent(new Event('starchat:changed'));
const check = (res) => { if (res.error) throw res.error; return res.data; };

function toEntry(r) {
  const reactions = {};
  (r.reactions || []).forEach(x =>
    (reactions[x.emoji] ||= []).push(handles[x.user_id]));
  return {
    id: r.id, title: r.title, content: r.content || '',
    category: r.category, visibility: r.visibility,
    author: handles[r.author_id],
    fileId: r.file_path,
    fileType: r.file_type?.split('/')[0] ||
      (/\.(mp3|m4a|wav|aac|flac|ogg)$/i.test(r.file_path || '') ? 'audio' : null),
    reactions,
    comments: (r.comments || [])
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(c => ({ id: c.id, parentId: c.parent_id, text: c.text, author: handles[c.author_id] })),
  };
}

async function reload() {
  const rows = check(await supabase.from('entries')
    .select('*, reactions (user_id, emoji), comments (id, parent_id, author_id, text, created_at)')
    .order('created_at', { ascending: false }));
  entries = rows.map(toEntry);
  emit();
}

async function run(action) {
  try {
    await action();
    await reload();
    return true;
  } catch (err) {
    alert('შეცდომა: ' + err.message);
    return false;
  }
}

async function sync() {
  const gate = document.getElementById('authGate');
  try {
    const data = await getCurrentUserAndProfile();
    if (!data) {
      me = null; entries = []; chat = [];
      gate.classList.remove('hidden');
      emit();
      return;
    }
    me = { id: data.user.id, handle: data.profile.handle };
    const profiles = check(await supabase.from('profiles').select('id, handle'));
    handles = Object.fromEntries(profiles.map(p => [p.id, p.handle]));
    gate.classList.add('hidden');

    const res = await supabase.from('chat_messages')
      .select('sender_id, role, text')
      .order('created_at', { ascending: true });
    if (res.error) console.error('Chat:', res.error.message);
    chat = (res.data || []).filter(m => m.sender_id === me.id);

    await reload();
    window.dispatchEvent(new Event('starchat:ready'));
  } catch (err) {
    console.error(err);
    document.getElementById('loginError').textContent = err.message;
    gate.classList.remove('hidden');
  }
}

window.StarStorage = {
  ALLOWED_REACTIONS: ['❤️', '😂', '😮', '😢', '👍'],
  getProfile: () => me?.handle || '',
  getEntries: () => entries,
  getChatMessages: () => chat.map(m => ({ text: m.text, sender: m.role })),
  getMemory: () => chat.filter(m => m.role === 'user')
    .map(m => ({ text: m.text, author: me.handle })),

  async saveChatMessage(role, text) {
    const row = { sender_id: me.id, role, text };
    chat.push(row);
    const { error } = await supabase.from('chat_messages').insert(row);
    if (error) console.error('Chat:', error.message);
  },

  getFile: async (path) =>
    check(await supabase.storage.from(BUCKET).download(path)),

  addEntry: ({ title, content, category, visibility, file }) => run(async () => {
    let path = null;
    if (file) {
      const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'bin';
      path = `${me.id}/${crypto.randomUUID()}.${ext}`;
      check(await supabase.storage.from(BUCKET).upload(path, file));
    }
    check(await supabase.from('entries').insert({
      author_id: me.id, title, content, category, visibility,
      file_path: path, file_type: file?.type || null,
    }));
  }),

  deleteEntry: (id) => run(async () => {
    const path = entries.find(e => e.id === id)?.fileId;
    check(await supabase.from('entries').delete().eq('id', id));
    if (path) check(await supabase.storage.from(BUCKET).remove([path]));
  }),

  toggleReaction: (id, emoji) => run(async () => {
    const match = { entry_id: id, user_id: me.id, emoji };
    const on = entries.find(e => e.id === id)?.reactions[emoji]?.includes(me.handle);
    const table = supabase.from('reactions');
    check(await (on ? table.delete().match(match) : table.insert(match)));
  }),

  addComment: (entryId, text, parentId) => text.trim() && run(async () =>
    check(await supabase.from('comments').insert({
      entry_id: entryId, author_id: me.id, parent_id: parentId, text: text.trim(),
    }))),

  deleteComment: (entryId, id) => run(async () =>
    check(await supabase.from('comments').delete().eq('id', id))),

  async logout() {
    await signOut();
    location.reload();
  },
};

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = document.getElementById('loginError');
  error.textContent = '';
  try {
    await signIn(
      document.getElementById('loginEmail').value.trim(),
      document.getElementById('loginPassword').value
    );
    await sync();
  } catch (err) {
    error.textContent = err.message;
  }
});

supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') setTimeout(sync);
});

sync();