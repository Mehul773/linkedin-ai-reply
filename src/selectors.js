// selectors.js — classic script. The ONLY file to edit when LinkedIn changes its DOM.
//
// Modern LinkedIn (verified live 2026-06-29) ships HASHED, per-build CSS class names
// (e.g. "_489dd918") and has stripped data-urn / data-view-name / data-id. Class- and
// data-attribute selectors are therefore useless. We anchor ONLY on stable things:
//   - role="listitem"            → a feed item
//   - aria-label on action buttons (Comment / Like / React) → stable for accessibility
//   - contenteditable / role=textbox → the comment editor
(() => {
  const AIR = (window.AIR = window.AIR || {});

  AIR.SELECTORS = {
    postItem: '[role="listitem"]',
    commentButton: 'button[aria-label*="Comment" i]',
    likeButton: 'button[aria-label*="Like" i], button[aria-label*="React" i]',
    commentBox: '[contenteditable="true"], [role="textbox"]',
  };
  const S = AIR.SELECTORS;

  // A real feed post = a listitem that contains a Comment button.
  AIR.findPosts = () =>
    [...document.querySelectorAll(S.postItem)].filter((li) => li.querySelector(S.commentButton));

  AIR.findCommentButton = (post) => post.querySelector(S.commentButton);

  // Action bar = nearest ancestor of the Comment button (within the post) that also
  // holds a Like/React button — i.e. the Like/Comment/Repost/Send row.
  AIR.findActionBar = (post) => {
    const c = post.querySelector(S.commentButton);
    let p = c;
    while (p && p !== post) {
      if (p.querySelector(S.likeButton) && p.querySelector(S.commentButton)) return p;
      p = p.parentElement;
    }
    return c ? c.parentElement : null;
  };

  // Post text = the item's text with interactive chrome (buttons, links, icons) stripped.
  // Bounded by truncatePostText() downstream. Some trailing social-count text may remain;
  // acceptable for prompt context.
  AIR.findPostText = (post) => {
    const clone = post.cloneNode(true);
    clone.querySelectorAll('button, [role="button"], a, svg').forEach((e) => e.remove());
    return clone.innerText.replace(/\s+/g, ' ').trim();
  };

  // Comment editor, scoped to THIS post so we never grab the top "Start a post" box.
  AIR.findCommentBox = (post) => post.querySelector(S.commentBox);
})();
