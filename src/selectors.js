// selectors.js — classic script. The ONLY file to edit when LinkedIn changes its DOM.
(() => {
  const AIR = (window.AIR = window.AIR || {});

  AIR.SELECTORS = {
    // A feed post container. Multiple fallbacks, tried in order.
    post: ['div.feed-shared-update-v2', 'div[data-id^="urn:li:activity"]', 'div.fie-impression-container'],
    // The like/comment/repost action row inside a post.
    actionBar: ['.feed-shared-social-action-bar', '.social-actions-buttons', '.feed-shared-social-actions'],
    // The post's main text body.
    postText: ['.update-components-text', '.feed-shared-update-v2__description', '.update-components-update-v2__commentary'],
    // The "Comment" button that reveals the editor.
    commentButton: ['button[aria-label*="Comment" i]', 'button.comment-button'],
    // The contenteditable comment box (Quill editor).
    commentBox: ['.comments-comment-box .ql-editor[contenteditable="true"]', 'div.ql-editor[contenteditable="true"]'],
  };

  const firstMatch = (root, list) => {
    for (const sel of list) { const el = root.querySelector(sel); if (el) return el; }
    return null;
  };

  AIR.findPosts = () => {
    const out = new Set();
    for (const sel of AIR.SELECTORS.post) document.querySelectorAll(sel).forEach((el) => out.add(el));
    return [...out];
  };
  AIR.findActionBar = (postEl) => firstMatch(postEl, AIR.SELECTORS.actionBar);
  AIR.findPostText = (postEl) => {
    const el = firstMatch(postEl, AIR.SELECTORS.postText);
    return el ? el.innerText.replace(/\s*…\s*more\s*$/i, '').trim() : '';
  };
  AIR.findCommentButton = (postEl) => firstMatch(postEl, AIR.SELECTORS.commentButton);
  AIR.findCommentBox = (postEl) => firstMatch(postEl, AIR.SELECTORS.commentBox);
})();
