// Google sign-in, profiles and comments (Firebase)
const firebaseConfig = window.SITE?.firebase ?? {};
const OWNER_UID = window.SITE?.ownerUid ?? '';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const PAGES = ['shaders', 'mods', 'textures', 'videos', 'community'];  // pages with comments
const page = document.body.dataset.page;
const $ = id => document.getElementById(id);

const note = $('talkNote');
const say = text => { if (note) note.textContent = text; };

/* ---------- log in / sign up box (works even before Firebase is set up) ---------- */
const authBox = $('auth');
const google = $('google');
const authSay = text => { $('authMsg').textContent = text; };
let joining = false;

function openAuth(signingUp) {
  joining = signingUp;
  $('authTitle').textContent = signingUp ? 'SIGN UP' : 'LOG IN';
  $('authText').textContent = signingUp
    ? 'Create your account with Google, then pick your name and picture.'
    : 'Welcome back. Continue with your Google account.';
  authSay(firebaseConfig.apiKey ? '' : 'Sign-in is not switched on yet. Please check back soon.');
  authBox.showModal();
}
google.disabled = true;
$('login').addEventListener('click', () => openAuth(false));
$('signup').addEventListener('click', () => openAuth(true));
$('closeAuth').addEventListener('click', () => authBox.close());
$('signIn')?.addEventListener('click', () => openAuth(false));

if (!firebaseConfig.apiKey) {
  say('Comments and sign-in are not switched on yet.');
} else {
  start().catch(error => {
    console.error(error);
    say('Comments could not load. Check your connection and reload.');
    authSay('Sign-in could not load. Check your connection and reload.');
  });
}

async function start() {
  say('Loading comments…');
  const [{ initializeApp }, A, F] = await Promise.all(
    ['app.js', 'auth.js', 'firestore.js'].map(file => import(SDK + file)));

  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const provider = new A.GoogleAuthProvider();

  let me = null;          // signed-in user
  let myProfile = null;   // { name, photo }
  let docs = [];
  let count = 20;
  let stop;
  let renderId = 0;
  const profiles = new Map();

  const cleanName = name => Array.from((name ?? '').trim()).slice(0, 32).join('') || 'Player';
  const googlePhoto = url => /^https:\/\/lh\d\.googleusercontent\.com\//.test(url ?? '') ? url : '';
  const usable = url => googlePhoto(url) || (/^data:image\/(webp|jpeg|png);base64,/.test(url ?? '') ? url : '');
  const isOwner = uid => Boolean(OWNER_UID) && uid === OWNER_UID;

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;           // text only: comments can never inject HTML
    return node;
  };

  function avatar(profile) {
    const src = usable(profile?.photo);
    if (!src) return el('span', 'avatar', Array.from(profile?.name ?? '?')[0].toUpperCase());
    const img = el('img', 'avatar');
    img.src = src; img.alt = ''; img.referrerPolicy = 'no-referrer';
    img.onerror = () => img.replaceWith(avatar({ name: profile.name }));
    return img;
  }

  const getProfile = uid => {
    if (!profiles.has(uid)) {
      profiles.set(uid, F.getDoc(F.doc(db, 'users', uid)).then(s => s.data() ?? null).catch(() => null));
    }
    return profiles.get(uid);
  };

  /* ---------- account ---------- */
  const signInErrors = {
    'auth/popup-blocked': 'Allow pop-ups for this site, then try again.',
    'auth/unauthorized-domain': 'This web address is not authorised in Firebase yet.'
  };

  async function signIn() {
    try {
      await A.signInWithPopup(auth, provider);
    } catch (error) {
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error.code)) return;
      console.error(error);
      authSay(signInErrors[error.code] ?? 'Sign-in failed. If you opened this inside another app, use Chrome or Safari.');
    }
  }

  async function loadMyProfile(user) {
    const google = user.providerData.find(p => p.providerId === 'google.com');
    const idRef = F.doc(db, 'ids', user.uid);    // lets the owner block a Google account
    if (!(await F.getDoc(idRef)).exists()) await F.setDoc(idRef, { g: google.uid });

    const ref = F.doc(db, 'users', user.uid);
    const snap = await F.getDoc(ref);
    if (snap.exists()) { joining = false; return snap.data(); }
    const data = { name: cleanName(user.displayName), photo: googlePhoto(user.photoURL) };
    await F.setDoc(ref, data);
    return data;
  }

  const accountButton = $('account');
  function showAccount() {
    accountButton.replaceChildren(...(me ? [avatar(myProfile)] : []));
    accountButton.hidden = !me;
    $('login').hidden = $('signup').hidden = Boolean(me);
    if ($('comments')) {
      $('signIn').hidden = Boolean(me);
      $('commentForm').hidden = !me;
    }
  }

  A.onAuthStateChanged(auth, async user => {
    me = user;
    myProfile = null;
    google.disabled = false;
    if (user) {
      authBox.close();
      try {
        myProfile = await loadMyProfile(user);
        profiles.set(user.uid, Promise.resolve(myProfile));
      } catch (error) {
        console.error(error);
        say('Signed in, but your profile did not load. Reload the page.');
      }
    } else {
      $('profile').close();
    }
    showAccount();
    render();
    if (user && joining) { joining = false; openProfile(); }   // brand-new account
  });

  accountButton.addEventListener('click', () => openProfile());
  google.addEventListener('click', signIn);

  /* ---------- profile and picture ---------- */
  let draftPhoto = '';
  const preview = () => $('pfp').replaceChildren(avatar({ name: $('displayName').value || 'P', photo: draftPhoto }));
  const profileSay = text => { $('profileMsg').textContent = text; };

  function openProfile() {
    if (!myProfile) return;
    $('displayName').value = myProfile.name;
    draftPhoto = myProfile.photo;
    profileSay('');
    disarm();
    preview();
    $('profile').showModal();
  }

  // Crop to a square and shrink to 128px so it fits in the free database
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      canvas.getContext('2d').drawImage(img,
        (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 128, 128);
      const webp = canvas.toDataURL('image/webp', 0.85);
      return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  $('pfpPick').addEventListener('click', () => $('pfpFile').click());
  $('pfpFile').addEventListener('change', async event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      draftPhoto = await shrink(file);
      preview();
      profileSay('Press SAVE to keep this picture.');
    } catch (error) {
      profileSay('That file could not be read as a picture.');
    }
  });
  $('pfpGoogle').addEventListener('click', () => {
    draftPhoto = googlePhoto(me.photoURL);
    preview();
    profileSay('Press SAVE to keep this picture.');
  });

  $('saveProfile').addEventListener('click', async () => {
    const data = { name: cleanName($('displayName').value), photo: draftPhoto };
    try {
      await F.setDoc(F.doc(db, 'users', me.uid), data);
      myProfile = data;
      profiles.set(me.uid, Promise.resolve(data));
      showAccount();
      render();
      $('profile').close();
    } catch (error) {
      console.error(error);
      profileSay('Could not save. Try again.');
    }
  });
  $('closeProfile').addEventListener('click', () => $('profile').close());
  $('signOut').addEventListener('click', () => A.signOut(auth));

  // Delete account: needs two taps, then a fresh Google confirmation
  const deleteButton = $('deleteAccount');
  function disarm() { delete deleteButton.dataset.armed; deleteButton.textContent = 'Delete account'; }
  deleteButton.addEventListener('click', async () => {
    if (!deleteButton.dataset.armed) {
      deleteButton.dataset.armed = '1';
      deleteButton.textContent = 'Tap again to delete everything';
      return;
    }
    const user = me;
    deleteButton.disabled = true;
    try {
      await A.reauthenticateWithPopup(user, provider);
      for (const name of PAGES) {
        const mine = await F.getDocs(F.query(F.collection(db, 'pages', name, 'comments'), F.where('uid', '==', user.uid)));
        await Promise.all(mine.docs.map(d => F.deleteDoc(d.ref)));
      }
      await F.deleteDoc(F.doc(db, 'users', user.uid));
      await F.deleteDoc(F.doc(db, 'ids', user.uid));
      await F.deleteDoc(F.doc(db, 'cooldown', user.uid)).catch(() => {});  // refused if you just posted
      profiles.delete(user.uid);
      await A.deleteUser(user);
    } catch (error) {
      console.error(error);
      profileSay('Account not fully deleted. Try again.');
    }
    deleteButton.disabled = false;
    disarm();
  });

  /* ---------- comments ---------- */
  const ago = date => {
    const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    const seconds = (date - Date.now()) / 1000;
    for (const [unit, size] of [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
      if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
    }
    return 'just now';
  };

  const action = (label, run) => {
    const button = el('button', 'link', label);
    button.type = 'button';
    button.addEventListener('click', () => run().catch(error => { console.error(error); say('That did not work. Try again.'); }));
    return button;
  };

  function row(snap, data, profile) {
    const item = el('li', 'comment');
    const body = el('div', 'body');
    const head = el('div', 'head');
    head.append(el('strong', '', profile?.name ?? 'Deleted user'));
    if (isOwner(data.uid)) head.append(el('span', 'chip owner', 'OWNER'));
    if (data.edition) head.append(el('span', 'chip', data.edition.toUpperCase()));
    if (data.createdAt) head.append(el('time', '', ago(data.createdAt.toDate())));
    const tools = el('div', 'tools');
    if (me && (me.uid === data.uid || isOwner(me.uid))) {
      tools.append(action('Delete', async () => { if (confirm('Delete this comment?')) await F.deleteDoc(snap.ref); }));
    }
    if (me && isOwner(me.uid) && data.uid !== me.uid) {
      tools.append(action('Block user', async () => {
        if (!confirm('Block this user from commenting and delete this comment?')) return;
        const id = (await F.getDoc(F.doc(db, 'ids', data.uid))).data();
        if (id) await F.setDoc(F.doc(db, 'bans', id.g), { at: F.serverTimestamp() });
        await F.deleteDoc(snap.ref);
      }));
    }
    body.append(head, el('p', '', data.text), tools);
    item.append(avatar(profile ?? { name: '?' }), body);
    return item;
  }

  async function render() {
    const current = ++renderId;
    if (!stop) return;
    const rows = await Promise.all(docs.map(async snap => {
      const data = snap.data({ serverTimestamps: 'estimate' });
      return row(snap, data, await getProfile(data.uid));
    }));
    if (current !== renderId) return;            // a newer render has started
    $('commentList').replaceChildren(...rows);
    $('more').hidden = docs.length < count || count >= 200;
  }

  function watch() {
    stop?.();
    const latest = F.query(F.collection(db, 'pages', page, 'comments'), F.orderBy('createdAt', 'desc'), F.limit(count));
    stop = F.onSnapshot(latest, snapshot => {
      docs = snapshot.docs;
      say(docs.length ? '' : 'No comments yet. Be the first.');
      queueMicrotask(render);
    }, error => { console.error(error); say('Comments could not load.'); });
  }

  if (!$('comments')) return;                  // this page has no comments

  // Read comments only when the visitor gets near them (saves free quota)
  const lazy = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    lazy.disconnect();
    watch();
  }, { rootMargin: '400px' });
  lazy.observe($('comments'));

  $('more').addEventListener('click', () => { count += 20; watch(); });

  const input = $('commentText');
  const counter = () => { $('counter').textContent = `${input.value.length}/500`; };
  input.addEventListener('input', counter);

  $('commentForm').addEventListener('submit', async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!me || !text) return;
    const post = event.submitter ?? $('post');
    post.disabled = true;
    say('');
    const comment = F.doc(F.collection(db, 'pages', page, 'comments'));
    const edition = document.documentElement.dataset.edition;
    const batch = F.writeBatch(db);
    batch.set(comment, {
      uid: me.uid, text,
      edition: ['java', 'bedrock'].includes(edition) ? edition : '',
      createdAt: F.serverTimestamp()
    });
    batch.set(F.doc(db, 'cooldown', me.uid), { at: F.serverTimestamp(), ref: `${page}/${comment.id}` });
    try {
      await batch.commit();
      input.value = '';
      counter();
    } catch (error) {
      console.error(error);
      say(error.code === 'permission-denied' ? 'Not posted. Wait 30 seconds between comments.' : 'Not posted. Try again.');
    }
    post.disabled = false;
  });
}
