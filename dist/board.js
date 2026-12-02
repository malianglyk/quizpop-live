"use strict";

const get = id => document.getElementById(id);
const api = ["127.0.0.1", "localhost"].includes(location.hostname)
  ? location.origin : document.querySelector('meta[name="commons-board-api"]').content;
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const tokenKey = "commons.board-key.v1";
const recentKey = "commons.recent-boards.v1";
const boardId = new URLSearchParams(location.search).get("board");
const boardPath = idPattern.test(boardId) ? `/api/boards/${boardId}` : null;
const imagePrefix = "data:image/jpeg;base64,";
const imageLimit = 23 + 4 * Math.ceil((96 * 1024) / 3);
const dates = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
let board = null;
let postSignature = "";
let pollTimer;
let readNumber = 0;
let deletingPost;
let pendingPost;

function readStore(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeStore(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Link viewing still works when storage is unavailable. */ }
}

function browserKey() {
  const existing = readStore(tokenKey);
  if (/^[a-f0-9]{64}$/.test(existing)) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  writeStore(tokenKey, key);
  if (readStore(tokenKey) !== key) throw new Error("Enable browser storage to create a board or publish a post.");
  return key;
}

async function request(path, { method = "GET", data } = {}) {
  if (location.protocol === "file:") throw new Error("Open the hosted site or the local server to use Idea Board.");
  const headers = new Headers();
  const key = method === "GET" ? readStore(tokenKey) : browserKey();
  if (/^[a-f0-9]{64}$/.test(key)) headers.set("Authorization", `Bearer ${key}`);
  if (data) headers.set("Content-Type", "application/json");
  let response;
  try {
    response = await fetch(`${api}${path}`, { method, headers, body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new Error("Can’t reach the board right now. Check your connection and try again.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error || "The board service is unavailable. Try again shortly.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function message(id, text = "") {
  const element = get(id);
  element.textContent = text;
  element.hidden = !text;
}

function boardUrl(id) {
  const url = new URL("board.html", location.href);
  url.searchParams.set("board", id);
  return url;
}

function recentBoards() {
  try {
    const data = JSON.parse(readStore(recentKey) || "[]");
    if (Array.isArray(data)) return data.filter(entry => idPattern.test(entry?.id) && typeof entry.title === "string");
  } catch { /* An invalid local entry does not affect the shared board. */ }
  return [];
}

function rememberBoard({ id, title }) {
  const recent = recentBoards().filter(entry => entry.id !== id);
  writeStore(recentKey, JSON.stringify([{ id, title }, ...recent].slice(0, 8)));
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function showStart() {
  const recent = recentBoards();
  get("recent-boards").hidden = recent.length === 0;
  get("recent-list").replaceChildren(...recent.map(({ id, title }) => {
    const item = node("li");
    const link = node("a", title);
    link.href = boardUrl(id);
    item.append(link);
    return item;
  }));
  get("board-start").hidden = false;
}

function postCard(post, isReply = false) {
  const card = node("article", "", "post-card");
  card.dataset.color = post.color;
  const heading = node(isReply ? "h3" : "h2", post.title);
  heading.id = `post-${post.id}`;
  heading.tabIndex = -1;
  card.append(heading);
  if (post.note) card.append(node("p", post.note));
  if (post.hasImage) {
    const image = node("img");
    image.src = `${api}${boardPath}/posts/${post.id}/image`;
    image.alt = `Image attached to ${post.title}`;
    image.loading = "lazy";
    card.append(image);
  }
  if (post.link) {
    const destination = new URL(post.link);
    const link = node("a", destination.hostname);
    link.href = destination;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    card.append(link);
  }
  const timestamp = new Date(post.created_at);
  const time = node("time", dates.format(timestamp));
  time.dateTime = timestamp.toISOString();
  const byline = node("span", `${post.author || "Anonymous"} · `);
  byline.append(time);
  const footer = node("footer");
  footer.append(byline);
  if (post.canDelete) {
    const remove = node("button", "Delete", "board-text-button");
    remove.type = "button";
    remove.setAttribute("aria-label", `Delete ${isReply ? "reply" : "post"} ${post.title}`);
    remove.addEventListener("click", () => {
      deletingPost = post.id;
      const item = isReply ? "reply" : "post";
      const followup = post.replies?.length ? " Its replies will become separate posts on the board." : "";
      get("delete-title").textContent = `Delete ${item}?`;
      get("delete-post").textContent = `Delete ${item}`;
      get("delete-description").textContent = `Remove “${post.title}” from this board?${followup}`;
      message("delete-error");
      get("delete-dialog").showModal();
    });
    footer.append(remove);
  }
  card.append(footer);
  return card;
}

function postThread(post, locked) {
  const thread = node("section", "", "post-thread");
  thread.setAttribute("aria-labelledby", `post-${post.id}`);
  thread.append(postCard(post));
  if (post.replies?.length) {
    const replies = node("ol", "", "post-replies");
    replies.setAttribute("aria-label", "Replies");
    for (const reply of post.replies) {
      const item = node("li");
      item.append(postCard(reply, true));
      replies.append(item);
    }
    thread.append(replies);
  }
  if (!locked && post.replies) {
    const reply = node("button", "Reply", "reply-button");
    reply.type = "button";
    reply.setAttribute("aria-label", `Reply to ${post.title}`);
    reply.addEventListener("click", () => openComposer(post));
    thread.append(reply);
  }
  return thread;
}

function showBoard(data) {
  if (!board) {
    rememberBoard(data);
    get("active-title").textContent = data.title;
    message("active-description", data.description);
    document.title = `${data.title} | Classroom Commons`;
  }
  board = data;
  get("board-view").hidden = false;
  get("new-post").hidden = data.locked;
  get("toggle-posting").hidden = !data.owner;
  get("toggle-posting").textContent = data.locked ? "Resume posting" : "Pause posting";
  get("board-access").textContent = data.locked ? "Posting paused" : "Anyone with the board link can post";
  get("share-access").textContent = data.locked ? "Anyone with the link can view this board." : "Anyone with the link can view and post to this board.";
  get("post-count").textContent = `${data.posts.length} ${data.posts.length === 1 ? "post" : "posts"}`;
  message("empty-board", data.posts.length ? "" : data.locked ? "There are no posts on this board yet." : "Be the first to post an idea, link, or image.");
  const signature = JSON.stringify([data.locked, data.posts]);
  if (signature !== postSignature) {
    get("board-posts").replaceChildren(...data.posts.map(post => postThread(post, data.locked)));
    postSignature = signature;
  }
}

async function refreshBoard() {
  clearTimeout(pollTimer);
  const currentRead = ++readNumber;
  try {
    const data = await request(boardPath);
    if (currentRead === readNumber) {
      message("board-status");
      showBoard(data);
    }
  } catch (error) {
    if (currentRead !== readNumber) return;
    message("board-status", error.message);
    if (error.status === 404) {
      get("board-view").hidden = true;
      showStart();
      return;
    }
  }
  if (currentRead === readNumber && !document.hidden) pollTimer = setTimeout(refreshBoard, 5000);
}

async function compressImage(file) {
  if (!file?.size) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error("Choose a JPG, PNG, or WebP image under 12 MB.");
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("This image couldn’t be opened. Choose another image."); });
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  try {
    for (const dimension of [850, 600, 400]) {
      const scale = Math.min(1, dimension / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/jpeg", .76);
      if (encoded.startsWith(imagePrefix) && encoded.length <= imageLimit) return encoded;
    }
  } finally {
    bitmap.close();
  }
  throw new Error("Choose a smaller image and try again.");
}

get("create-board").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = event.submitter;
  const fields = new FormData(form);
  form.dataset.requestId ||= crypto.randomUUID();
  button.disabled = true;
  message("create-error");
  try {
    const { id } = await request("/api/boards", { method: "POST", data: { ...Object.fromEntries(fields), id: form.dataset.requestId } });
    location.assign(boardUrl(id));
  } catch (error) {
    message("create-error", error.message);
    button.disabled = false;
  }
});

get("open-board").addEventListener("submit", event => {
  event.preventDefault();
  const url = URL.parse(get("board-link").value.trim());
  const id = url?.searchParams.get("board");
  if (!url || !["http:", "https:"].includes(url.protocol) || !url.pathname.endsWith("/board.html") || !idPattern.test(id)) {
    message("open-error", "Paste the link from Share board.");
    return;
  }
  location.assign(boardUrl(id));
});

function openComposer(parent = null) {
  get("create-post").reset();
  pendingPost = { id: crypto.randomUUID(), parentId: parent?.id };
  get("post-title").textContent = parent ? "New reply" : "New post";
  get("publish-post").textContent = parent ? "Publish reply" : "Publish post";
  message("reply-context", parent ? `Replying to “${parent.title}”` : "");
  message("post-error");
  get("post-dialog").showModal();
  get("post-name").focus();
}

get("new-post").addEventListener("click", () => openComposer());

get("create-post").addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.submitter;
  const fields = Object.fromEntries(new FormData(event.currentTarget));
  const dialog = get("post-dialog");
  button.disabled = true;
  dialog.dataset.saving = "true";
  message("post-error");
  try {
    fields.image = await compressImage(fields.image);
    const { id, parentId } = pendingPost;
    const target = parentId ? `${boardPath}/posts/${parentId}/replies` : `${boardPath}/posts`;
    await request(target, { method: "POST", data: { ...fields, id } });
    dialog.close();
    await refreshBoard();
    get(`post-${id}`)?.focus();
  } catch (error) {
    message("post-error", error.message);
  } finally {
    delete dialog.dataset.saving;
    button.disabled = false;
  }
});

get("toggle-posting").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await request(`${boardPath}/posting`, { method: "POST", data: { locked: !board.locked } });
    await refreshBoard();
  } catch (error) {
    message("board-status", error.message);
  } finally {
    button.disabled = false;
  }
});

get("delete-post").addEventListener("click", async event => {
  const button = event.currentTarget;
  const dialog = get("delete-dialog");
  button.disabled = true;
  dialog.dataset.saving = "true";
  try {
    await request(`${boardPath}/posts/${deletingPost}`, { method: "DELETE" });
    dialog.close();
    get("active-title").focus();
    await refreshBoard();
  } catch (error) {
    message("delete-error", error.message);
  } finally {
    delete dialog.dataset.saving;
    button.disabled = false;
  }
});

get("share-board").addEventListener("click", () => {
  get("share-url").value = boardUrl(boardId).href;
  message("share-message");
  get("share-dialog").showModal();
});

get("copy-link").addEventListener("click", async () => {
  const field = get("share-url");
  try {
    await navigator.clipboard.writeText(field.value);
    message("share-message", "Link copied.");
  } catch {
    field.focus();
    field.select();
    message("share-message", "Copy the selected link to share it.");
  }
});

for (const dialog of document.querySelectorAll("dialog")) {
  for (const button of dialog.querySelectorAll("[data-close]")) {
    button.addEventListener("click", () => { if (!dialog.dataset.saving) dialog.close(); });
  }
  dialog.addEventListener("cancel", event => { if (dialog.dataset.saving) event.preventDefault(); });
}

if (boardPath) {
  message("board-status", "Loading board…");
  refreshBoard();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(pollTimer);
    else refreshBoard();
  });
} else {
  if (boardId !== null) message("board-status", "That board link is incomplete. Ask for a fresh link or create a new board.");
  showStart();
}
