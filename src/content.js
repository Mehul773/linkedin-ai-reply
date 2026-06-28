// content.js — DOM glue (classic script). Depends on global AIR (selectors.js).
(() => {
  const MARK = 'data-air-injected';
  const INTENTS = [
    ['auto', 'Auto'], ['insightful', 'Insightful'], ['agree_expand', 'Agree & Expand'],
    ['congratulate', 'Congratulate'], ['ask_question', 'Ask Question'],
  ];
  let defaultIntent = 'auto';
  chrome.storage.local.get('defaultIntent', (r) => { if (r.defaultIntent) defaultIntent = r.defaultIntent; });

  const el = (tag, cls, txt) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  };

  function injectButtons() {
    for (const post of AIR.findPosts()) {
      const bar = AIR.findActionBar(post);
      if (!bar || bar.hasAttribute(MARK)) continue;
      bar.setAttribute(MARK, '1');
      const btn = el('button', 'air-btn', '✨ AI Reply');
      btn.addEventListener('click', (e) => { e.preventDefault(); togglePanel(post, bar, btn); });
      bar.appendChild(btn);
    }
  }

  function togglePanel(post, bar, btn) {
    const existing = bar.parentElement.querySelector(':scope > .air-panel');
    if (existing) { existing.remove(); return; }
    document.querySelectorAll('.air-panel').forEach((p) => p.remove()); // one open at a time
    bar.parentElement.insertBefore(buildPanel(post), bar.nextSibling);
  }

  function buildPanel(post) {
    const panel = el('div', 'air-panel');
    let intent = defaultIntent;

    const close = el('button', 'air-close', '✕');
    close.addEventListener('click', () => panel.remove());

    const chips = el('div', 'air-chips');
    INTENTS.forEach(([key, label]) => {
      const chip = el('button', 'air-chip' + (key === intent ? ' air-chip--active' : ''), label);
      chip.addEventListener('click', () => {
        intent = key;
        chips.querySelectorAll('.air-chip').forEach((c) => c.classList.remove('air-chip--active'));
        chip.classList.add('air-chip--active');
      });
      chips.appendChild(chip);
    });

    const seed = el('textarea', 'air-seed');
    seed.placeholder = 'Your rough thought (optional)…';

    const go = el('button', 'air-go', 'Generate');
    const cards = el('div', 'air-cards');

    go.addEventListener('click', async () => {
      const postText = AIR.findPostText(post);
      cards.innerHTML = '';
      if (!postText) { showMsg(cards, "Couldn't read this post."); return; }
      go.disabled = true; go.innerHTML = '<span class="air-spin"></span> Generating…';
      let resp;
      try {
        resp = await chrome.runtime.sendMessage({ type: 'generate', postText, intent, seed: seed.value });
      } catch (e) { resp = { error: 'unknown', message: String(e?.message || e) }; }
      go.disabled = false; go.textContent = 'Generate';
      renderResult(cards, post, resp);
    });

    panel.append(close, chips, seed, go, cards);
    return panel;
  }

  function showMsg(cards, text) {
    cards.innerHTML = '';
    cards.appendChild(el('div', 'air-msg', text));
  }

  function renderResult(cards, post, resp) {
    cards.innerHTML = '';
    if (!resp || resp.error) {
      const m = resp?.message || 'Something went wrong.';
      const box = el('div', 'air-msg', m);
      if (resp?.error === 'no_key') {
        const link = el('a', null, ' Open settings');
        link.href = '#'; link.style.color = '#0a66c2';
        link.addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage?.(); });
        box.appendChild(link);
      }
      cards.appendChild(box);
      return;
    }
    if (resp.degraded) cards.appendChild(el('div', 'air-msg', 'Response was unstructured — showing best effort.'));
    resp.replies.forEach((text) => cards.appendChild(buildCard(text, post)));
  }

  function buildCard(text, post) {
    const card = el('div', 'air-card');
    card.appendChild(el('div', 'air-card__text', text));
    const actions = el('div', 'air-card__actions');
    const insert = el('button', 'air-insert', 'Insert');
    const copy = el('button', 'air-copy', 'Copy');
    insert.addEventListener('click', () => insertReply(post, text, card));
    copy.addEventListener('click', async () => {
      await navigator.clipboard.writeText(text); copy.textContent = 'Copied ✓';
      setTimeout(() => (copy.textContent = 'Copy'), 1500);
    });
    actions.append(insert, copy);
    card.appendChild(actions);
    return card;
  }

  async function insertReply(post, text, card) {
    // Open the comment editor if needed, then insert.
    let box = AIR.findCommentBox(post);
    if (!box) {
      AIR.findCommentButton(post)?.click();
      box = await waitFor(() => AIR.findCommentBox(post), 1500);
    }
    if (!box) {
      await navigator.clipboard.writeText(text);
      showMsg(card.parentElement, "Couldn't find the comment box — copied it instead, paste manually.");
      return;
    }
    box.focus();
    // execCommand insertText fires the input events LinkedIn's Quill editor listens for.
    const ok = document.execCommand && document.execCommand('insertText', false, text);
    if (!ok) {
      box.textContent = text;
      box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    }
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function waitFor(fn, ms) {
    return new Promise((resolve) => {
      const t0 = Date.now();
      (function poll() {
        const v = fn();
        if (v) return resolve(v);
        if (Date.now() - t0 > ms) return resolve(null);
        setTimeout(poll, 100);
      })();
    });
  }

  // Inject now + on SPA mutations (debounced).
  let pending = null;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; injectButtons(); }, 400);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  injectButtons();
})();
