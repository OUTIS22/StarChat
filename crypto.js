// გამჭოლი დაშიფვრა (E2E): ფაილები და წერილების ტექსტი
const store = window.StarStorage;
const MARK = 'E2E1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const secrets = new Set(); // გაშიფრული წერილები
let keyPromise = null;

function getKey() {
  keyPromise ||= (async () => {
    const phrase = (prompt('საიდუმლო ფრაზა (მინიმუმ 16 სიმბოლო, ორივესთვის ერთი):') || '')
      .trim().normalize('NFC');
    if (phrase.length < 16) throw new Error('ფრაზა ძალიან მოკლეა. განაახლე გვერდი და სცადე თავიდან.');
    const base = await crypto.subtle.importKey('raw', encoder.encode(phrase), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode('starchat-v1'), iterations: 600000 },
      base, 256);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bits));
    const code = [...hash.slice(0, 3)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    alert('შემოწმების კოდი: ' + code + '\nორივე მოწყობილობაზე ერთნაირი უნდა იყოს.');
    return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
  })();
  return keyPromise;
}

async function encrypt(bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await getKey(), bytes);
  return new Blob([iv, data]);
}

async function decrypt(bytes) {
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12) }, await getKey(), bytes.slice(12));
}

async function encryptText(text) {
  const bytes = new Uint8Array(await (await encrypt(encoder.encode(text))).arrayBuffer());
  return MARK + ':' + btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
}

async function decryptText(value) {
  const bytes = Uint8Array.from(atob(value.slice(MARK.length + 1)), c => c.charCodeAt(0));
  return decoder.decode(await decrypt(bytes));
}

// ატვირთვა
const addEntry = store.addEntry;
store.addEntry = async (entry) => {
  try {
    const copy = { ...entry };
    if (copy.file) {
      const sealed = await encrypt(await copy.file.arrayBuffer());
      copy.file = new File([MARK, sealed], copy.file.name, { type: copy.file.type });
    }
    if (copy.category === 'letters' && copy.content) copy.content = await encryptText(copy.content);
    return await addEntry(copy);
  } catch (err) {
    alert('დაშიფვრა ვერ მოხერხდა: ' + err.message);
    return false;
  }
};

// ფაილის გახსნა
const getFile = store.getFile;
store.getFile = async (path) => {
  const blob = await getFile(path);
  if (await blob.slice(0, MARK.length).text() !== MARK) return blob; // ძველი ფაილი
  const bytes = new Uint8Array(await blob.arrayBuffer()).slice(MARK.length);
  return new Blob([await decrypt(bytes)], { type: blob.type });
};

// წერილების გახსნა
window.addEventListener('starchat:changed', async () => {
  const locked = store.getEntries().filter(e => e.content.startsWith(MARK + ':'));
  if (!locked.length) return;
  for (const entry of locked) {
    try {
      entry.content = await decryptText(entry.content);
      secrets.add(entry.content);
    } catch {
      entry.content = '🔒 ვერ გაიშიფრა (შეამოწმე ფრაზა)';
    }
  }
  window.dispatchEvent(new Event('starchat:changed'));
});

// ბოტის პასუხმა წერილი ბაზაში ღიად არ უნდა შეინახოს
const saveChatMessage = store.saveChatMessage;
store.saveChatMessage = (role, text) => {
  const leaks = role === 'bot' && [...secrets].some(s => text.includes(s.slice(0, 40)));
  return saveChatMessage(role, leaks ? '🔒 პასუხი დაშიფრულ წერილს შეიცავდა' : text);
};