"use strict";

const STORE = "relay-full-static-v2";
const OWNER_ID = "pumpkintrue";
const TAG_THRESHOLD = 15;
const DAY = 24 * 60 * 60 * 1000;
const publicBullyingTerms = ["worthless", "nobody likes you", "go away", "loser", "you are ugly", "stupid"];
const directMessageRestrictedTerms = ["nsfw", "nude", "explicit", "adult content", "sexual"];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

let words = [];
let publicMatcher = null;
let directMatcher = null;
let activeRoute = "home";
let activeSpaceId = null;
let activeChannelId = "general";
let activeFilter = "all";
let moderationListLoaded = false;
let state = loadState();

function starterState() {
  const users = {
    pumpkintrue: { id: "pumpkintrue", username: "PumpkinTrue", displayName: "PumpkinTrue", adult: true, role: "Site owner", deleted: false, warnings: 0, lockedUntil: 0 },
    avery: { id: "avery", username: "averymakes", displayName: "Avery", adult: false, role: "Member", deleted: false, warnings: 0, lockedUntil: 0 },
    noa: { id: "noa", username: "noa.wav", displayName: "Noa", adult: true, role: "Member", deleted: false, warnings: 0, lockedUntil: 0 },
    sol: { id: "sol", username: "sol.draws", displayName: "Sol", adult: false, role: "Member", deleted: false, warnings: 0, lockedUntil: 0 }
  };
  const makeSpace = (id, name, description, topic, access, colors, ownerId, members, extra = {}) => ({
    id, name, description, topic, access, colors, ownerId, members, requests: [], banned: {}, prohibited: false, adult: false, rule: "Be kind, be constructive, and leave the space better than you found it.", channels: [{ id: "general", name: "general" }, { id: "introductions", name: "introductions" }], messages: { general: [], introductions: [] }, createdAt: Date.now(), ...extra
  });
  const spaces = [
    makeSpace("orbit", "Orbit Arcade", "A bright, chaotic corner for games and good company.", "Games & social", "public", ["#7258d9", "#ab71eb"], "noa", ["pumpkintrue", "avery", "noa"]),
    makeSpace("quiet", "Quiet Hours", "Soft focus, study sprints, and a room that never rushes you.", "Study together", "public", ["#22b29a", "#75d4ba"], "avery", ["pumpkintrue", "avery", "sol"]),
    makeSpace("pixel", "Pixel Garden", "Small art, big ideas, and a friendly critique circle.", "Art & design", "friends", ["#d77f5d", "#edb975"], "pumpkintrue", ["pumpkintrue", "sol"], { joinKey: "FRIENDS" }),
    makeSpace("vinyl", "After Dark Vinyl", "Album swaps, liner notes, and late-night listening sessions.", "Music", "private", ["#576fcd", "#9b80e8"], "noa", ["noa"]),
    makeSpace("midnight", "The Midnight Frame", "For adults who want to talk cinema without a spoiler filter.", "Film", "public", ["#c25c75", "#e592a1"], "noa", ["noa", "pumpkintrue"], { adult: true }),
    makeSpace("garden", "Open Gardens", "This space is temporarily unavailable while it is reviewed.", "Outdoors", "public", ["#6e9e79", "#b6c97c"], "sol", ["sol", "pumpkintrue"], { prohibited: true }),
    makeSpace("makers", "Tiny Makers", "A private craft bench for people making little things.", "Crafts", "private", ["#bb7565", "#e1a38b"], "avery", ["avery"])
  ];
  spaces[0].messages.general = [
    { id: "m1", authorId: "noa", text: "Welcome to Orbit Arcade. Grab a seat and tell us what you are playing.", createdAt: Date.now() - 1000 * 60 * 15, tags: 0 },
    { id: "m2", authorId: "avery", text: "I am trying a small co-op game tonight.", createdAt: Date.now() - 1000 * 60 * 8, tags: 0 }
  ];
  spaces[1].messages.general = [{ id: "m3", authorId: "sol", text: "The next quiet study sprint starts at the top of the hour.", createdAt: Date.now() - 1000 * 60 * 22, tags: 0 }];
  spaces[2].messages.general = [{ id: "m4", authorId: "pumpkintrue", text: "Post your latest sketch when you are ready.", createdAt: Date.now() - 1000 * 60 * 40, tags: 0 }];
  return {
    version: 2,
    currentUserId: OWNER_ID,
    users,
    spaces,
    tags: {},
    roomTimeouts: {},
    spamAttempts: {},
    events: [],
    inbox: [
      { id: "welcome", icon: "✦", title: "Welcome to Relay", body: "Your local community workspace is ready.", userId: OWNER_ID, unread: true, createdAt: Date.now() - 1000 * 60 * 3 },
      { id: "notice-orbit", icon: "◉", title: "Orbit Arcade is active", body: "You have 3 local members in this space.", userId: OWNER_ID, unread: true, createdAt: Date.now() - 1000 * 60 * 38 }
    ],
    directMessages: []
  };
}

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE));
    if (!stored || stored.version !== 2 || !stored.users || !stored.spaces) return starterState();
    return stored;
  } catch {
    return starterState();
  }
}

function saveState() {
  localStorage.setItem(STORE, JSON.stringify(state));
}

function currentUser() {
  return state.users[state.currentUserId];
}

function isOwner(userId = state.currentUserId) {
  return userId === OWNER_ID;
}

function getSpace(id = activeSpaceId) {
  return state.spaces.find((space) => space.id === id);
}

function getUser(id) {
  return state.users[id];
}

function displayUser(user) {
  if (!user) return "Unknown member";
  return user.deleted ? user.displayName : user.displayName || user.username;
}

function initials(value) {
  return String(value || "?").split(/[ ._-]/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "?";
}

function spaceSymbol(space) {
  const seed = [...space.id].reduce((total, char) => total + char.charCodeAt(0), 0);
  return ["◉", "✦", "⌁", "◒", "▣", "✜", "◌"][seed % 7];
}

function memberCount(space) {
  return space.members.length;
}

function isMember(space, userId = state.currentUserId) {
  return space.members.includes(userId);
}

function spaceTagCount(spaceId, userId = state.currentUserId) {
  return state.tags[`${userId}:${spaceId}`] || 0;
}

function roomTimeout(spaceId, userId = state.currentUserId) {
  return state.roomTimeouts[`${userId}:${spaceId}`] || 0;
}

function isGloballyLocked(userId = state.currentUserId) {
  const user = getUser(userId);
  return user && user.lockedUntil > Date.now();
}

function isRoomLocked(spaceId, userId = state.currentUserId) {
  return roomTimeout(spaceId, userId) > Date.now();
}

function avatarMarkup(userId) {
  const user = getUser(userId);
  return `<span class="avatar">${escapeHTML(initials(displayUser(user)))}</span>`;
}

function addEvent(icon, title, detail, userId = state.currentUserId) {
  state.events.unshift({ id: `e-${Date.now()}-${Math.random().toString(16).slice(2)}`, icon, title, detail, userId, createdAt: Date.now() });
  state.events = state.events.slice(0, 80);
}

function addInbox(title, body, icon = "◈", userId = state.currentUserId) {
  state.inbox.unshift({ id: `i-${Date.now()}-${Math.random().toString(16).slice(2)}`, icon, title, body, userId, unread: true, createdAt: Date.now() });
}

function persistAndRender() {
  saveState();
  renderAll();
}

function setRoute(route) {
  activeRoute = route;
  $$(".page").forEach((page) => page.classList.toggle("active", page.id === `${route}Page`));
  $$("[data-route]").forEach((button) => button.classList.toggle("active", button.dataset.route === route));
  const names = { home: "Home", discover: "Discover", create: "Create a space", space: "Space", messages: "Inbox", moderation: "Moderation" };
  $("#crumb").textContent = names[route] || "Relay";
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (route === "space") renderSpace();
}

function renderAll() {
  renderAccount();
  renderRailSpaces();
  renderHome();
  renderDiscover();
  renderInbox();
  renderModeration();
  if (activeRoute === "space") renderSpace();
}

function renderAccount() {
  const user = currentUser();
  $("#accountAvatar").textContent = initials(displayUser(user));
  $("#accountName").textContent = displayUser(user);
  $("#accountRole").textContent = user.deleted ? "Deleted account" : user.role;
  const unread = state.inbox.filter((item) => item.userId === user.id && item.unread).length;
  $("#inboxCount").textContent = unread;
  $("#inboxCount").style.display = unread ? "inline-block" : "none";
}

function renderRailSpaces() {
  const holder = $("#railSpaces");
  holder.replaceChildren();
  state.spaces.filter((space) => isMember(space)).forEach((space) => {
    const button = document.createElement("button");
    button.className = "rail-space";
    button.innerHTML = `<b></b><span></span>`;
    $("b", button).style.background = `linear-gradient(135deg, ${space.colors[0]}, ${space.colors[1]})`;
    $("b", button).textContent = spaceSymbol(space);
    $("span", button).textContent = space.name;
    button.addEventListener("click", () => openSpace(space.id));
    holder.append(button);
  });
}

function renderHome() {
  const user = currentUser();
  const joined = state.spaces.filter((space) => isMember(space));
  const tags = Object.entries(state.tags).filter(([key]) => key.startsWith(`${user.id}:`)).reduce((total, [, value]) => total + value, 0);
  const online = state.spaces.reduce((total, space) => total + space.members.length, 0);
  $("#metrics").innerHTML = `
    <article class="metric"><span>◉</span><div><b>${joined.length}</b><small>Spaces joined</small></div></article>
    <article class="metric"><span>◌</span><div><b>${online}</b><small>Local members online</small></div></article>
    <article class="metric"><span>◈</span><div><b>${tags}</b><small>Message tags</small></div></article>`;
  const holder = $("#homeSpaces");
  holder.replaceChildren();
  joined.forEach((space) => {
    const card = document.createElement("article");
    card.className = "home-space";
    card.innerHTML = `<div class="home-space-top"><span class="space-icon"></span><button aria-label="Open ${escapeHTML(space.name)}">•••</button></div><h3></h3><p><i class="online"></i>${memberCount(space)} member${memberCount(space) === 1 ? "" : "s"} · ${escapeHTML(space.topic)}</p>`;
    $(".space-icon", card).style.background = `linear-gradient(135deg, ${space.colors[0]}, ${space.colors[1]})`;
    $(".space-icon", card).textContent = spaceSymbol(space);
    $("h3", card).textContent = space.name;
    card.addEventListener("click", () => openSpace(space.id));
    holder.append(card);
  });
}

function matchesDiscoverFilter(space) {
  if (activeFilter === "all") return true;
  if (activeFilter === "adult") return space.adult;
  return space.access === activeFilter;
}

function renderDiscover() {
  const term = $("#discoverSearch").value.trim().toLowerCase();
  const visible = state.spaces.filter((space) => {
    const text = `${space.name} ${space.description} ${space.topic}`.toLowerCase();
    return matchesDiscoverFilter(space) && text.includes(term);
  });
  $("#discoverResults").textContent = `${visible.length} space${visible.length === 1 ? "" : "s"} found${term ? ` for “${term}”` : ""}.`;
  const holder = $("#discoverList");
  holder.replaceChildren();
  visible.forEach((space) => holder.append(buildDiscoverCard(space)));
}

function accessBadge(space) {
  const label = space.prohibited ? "Prohibited" : space.adult ? "18+" : space.access === "friends" ? "Friends only" : space.access;
  const kind = space.prohibited ? "prohibited" : space.adult ? "adult" : space.access;
  return `<span class="badge ${kind}">${escapeHTML(label)}</span>`;
}

function buildDiscoverCard(space) {
  const card = document.createElement("article");
  card.className = "discover-card";
  card.innerHTML = `<div class="discover-art"></div><div><div class="card-title"><h3></h3>${accessBadge(space)}</div><p class="description"></p><p class="card-meta"><span></span><span></span></p></div><div class="card-actions"></div>`;
  $(".discover-art", card).style.background = `linear-gradient(135deg, ${space.colors[0]}, ${space.colors[1]})`;
  $(".discover-art", card).textContent = spaceSymbol(space);
  $("h3", card).textContent = space.name;
  $(".description", card).textContent = space.description;
  const meta = $$(".card-meta span", card);
  meta[0].textContent = `${memberCount(space)} member${memberCount(space) === 1 ? "" : "s"}`;
  meta[1].textContent = space.topic;
  if (space.prohibited) {
    const cover = document.createElement("div");
    cover.className = "prohibited-cover";
    cover.textContent = "Temporarily prohibited";
    card.append(cover);
    return card;
  }
  const action = $(".card-actions", card);
  if (space.banned[state.currentUserId]) {
    action.append(makeButton("Banned", "disabled", () => {}));
  } else if (isMember(space)) {
    action.append(makeButton("Open", "join", () => openSpace(space.id)));
  } else if (space.requests.includes(state.currentUserId)) {
    const button = makeButton("Requested", "disabled", () => {});
    button.disabled = true;
    action.append(button);
  } else if (space.adult && !currentUser().adult && !isOwner()) {
    const button = makeButton("18+ only", "disabled", () => {});
    button.disabled = true;
    action.append(button);
  } else if (space.access === "public") {
    action.append(makeButton("Join", "join", () => joinSpace(space)));
  } else if (space.access === "private") {
    action.append(makeButton("Request", "request", () => requestSpace(space)));
  } else {
    action.append(makeButton("Use key", "key", () => requestJoinKey(space)));
  }
  return card;
}

function makeButton(label, classes, handler) {
  const button = document.createElement("button");
  button.className = `card-action ${classes}`;
  button.textContent = label;
  button.addEventListener("click", (event) => { event.stopPropagation(); handler(); });
  return button;
}

function joinSpace(space) {
  if (space.prohibited) return toast("This space is prohibited while it is reviewed.", "warn");
  if (space.banned[state.currentUserId]) return toast("You are banned from this space.", "warn");
  if (space.adult && !currentUser().adult && !isOwner()) return toast("This 18+ space requires an adult account.", "warn");
  if (!space.members.includes(state.currentUserId)) space.members.push(state.currentUserId);
  space.requests = space.requests.filter((id) => id !== state.currentUserId);
  addInbox(`You joined ${space.name}`, "Your space is ready. You can begin in #general.", "◉");
  addEvent("＋", "Joined a space", `${displayUser(currentUser())} joined ${space.name}.`);
  persistAndRender();
  openSpace(space.id);
  toast(`Joined ${space.name}.`);
}

function leaveSpace(space) {
  if (space.ownerId === state.currentUserId) return toast("Transfer ownership before leaving a space you own.", "warn");
  space.members = space.members.filter((id) => id !== state.currentUserId);
  addEvent("−", "Left a space", `${displayUser(currentUser())} left ${space.name}.`);
  persistAndRender();
  setRoute("discover");
  toast(`You left ${space.name}.`, "warn");
}

function requestSpace(space) {
  if (!space.requests.includes(state.currentUserId)) space.requests.push(state.currentUserId);
  addInbox(`Request sent to ${space.name}`, "The space owner can accept, deny, or permanently deny your request.", "◌");
  addEvent("◌", "Join request sent", `${displayUser(currentUser())} requested access to ${space.name}.`);
  persistAndRender();
  toast("Join request sent.");
}

function requestJoinKey(space) {
  openModal(`<p class="kicker">FRIENDS-ONLY SPACE</p><h2 id="modalTitle">Enter a join key</h2><p>${escapeHTML(space.name)} is open to people with a shared key.</p><label>Join key<input id="joinKeyInput" autocomplete="off" placeholder="Enter the key"></label><button id="submitJoinKey" class="button primary wide">Enter space <span>→</span></button>`);
  $("#submitJoinKey").addEventListener("click", () => {
    const key = $("#joinKeyInput").value.trim();
    if (key && key === space.joinKey) {
      closeModal();
      joinSpace(space);
    } else {
      toast("That key does not match this space.", "warn");
    }
  });
}

function openSpace(spaceId) {
  const space = getSpace(spaceId);
  if (!space) return;
  activeSpaceId = spaceId;
  activeChannelId = space.channels[0]?.id || "general";
  setRoute("space");
}

function renderSpace() {
  const space = getSpace();
  if (!space) return setRoute("home");
  const unavailable = $("#spaceUnavailable");
  const content = $("#spaceContent");
  unavailable.classList.toggle("hidden", !space.prohibited);
  content.classList.toggle("hidden", space.prohibited);
  if (space.prohibited) return;
  $("#spaceBanner").style.setProperty("--space-color", space.colors[0]);
  $("#spaceBanner").style.setProperty("--space-color-2", space.colors[1]);
  $("#spaceAccessBadge").className = `badge ${space.adult ? "adult" : space.access}`;
  $("#spaceAccessBadge").textContent = space.adult ? "18+" : space.access === "friends" ? "Friends only" : space.access;
  $("#spaceHeading").textContent = space.name;
  $("#spaceDescriptionText").textContent = space.description;
  $("#spaceMeta").textContent = `${memberCount(space)} member${memberCount(space) === 1 ? "" : "s"} · ${space.topic}`;
  $("#spaceRuleText").textContent = space.rule || "No custom rule has been set.";
  renderSpaceActions(space);
  renderChannels(space);
  renderChat(space);
}

function renderSpaceActions(space) {
  const holder = $("#spaceActions");
  holder.replaceChildren();
  if (isMember(space)) {
    const invite = document.createElement("button");
    invite.className = "button";
    invite.textContent = "Invite";
    invite.addEventListener("click", () => toast("Invite links require a server in the production version.", "warn"));
    holder.append(invite);
    if (space.ownerId !== state.currentUserId) {
      const leave = document.createElement("button");
      leave.className = "button";
      leave.textContent = "Leave";
      leave.addEventListener("click", () => leaveSpace(space));
      holder.append(leave);
    }
  }
  if (space.ownerId === state.currentUserId || isOwner()) {
    const manage = document.createElement("button");
    manage.className = "button";
    manage.textContent = "Manage";
    manage.addEventListener("click", () => openManageSpace(space));
    holder.append(manage);
  }
}

function renderChannels(space) {
  const holder = $("#channelList");
  holder.replaceChildren();
  space.channels.forEach((channel) => {
    const button = document.createElement("button");
    button.className = `channel-button ${channel.id === activeChannelId ? "active" : ""}`;
    button.textContent = channel.name;
    button.addEventListener("click", () => { activeChannelId = channel.id; renderChat(space); renderChannels(space); });
    holder.append(button);
  });
  $("#addChannel").style.display = space.ownerId === state.currentUserId || isOwner() ? "grid" : "none";
}

function renderChat(space) {
  const channel = space.channels.find((item) => item.id === activeChannelId) || space.channels[0];
  if (!channel) return;
  activeChannelId = channel.id;
  $("#chatChannelName").textContent = `# ${channel.name}`;
  const tags = spaceTagCount(space.id);
  const timeoutAt = roomTimeout(space.id);
  let policy = `${tags} / ${TAG_THRESHOLD} room tags`;
  if (timeoutAt > Date.now()) policy = `Room timeout · ${formatRemaining(timeoutAt)}`;
  else if (isGloballyLocked()) policy = `Account lock · ${formatRemaining(currentUser().lockedUntil)}`;
  $("#chatPolicy").textContent = policy;
  const feed = $("#chatFeed");
  feed.replaceChildren();
  const messages = space.messages[channel.id] || [];
  if (!messages.length) {
    const message = document.createElement("div");
    message.className = "system-line";
    message.textContent = `This is the beginning of #${channel.name}.`;
    feed.append(message);
  }
  messages.forEach((message) => feed.append(makeChatMessage(message)));
  feed.scrollTop = feed.scrollHeight;
  updateChatInput(space);
}

function makeChatMessage(message) {
  const user = getUser(message.authorId);
  const row = document.createElement("article");
  row.className = "chat-message";
  row.innerHTML = `${avatarMarkup(message.authorId)}<div class="message-content"><b></b><time></time><p></p></div>`;
  $("b", row).textContent = displayUser(user);
  $("time", row).textContent = relativeTime(message.createdAt);
  $("p", row).textContent = message.text;
  if (message.tags) {
    const tag = document.createElement("span");
    tag.className = "message-tag";
    tag.textContent = `${message.tags} match${message.tags === 1 ? "" : "es"} masked`;
    $("p", row).append(tag);
  }
  return row;
}

function updateChatInput(space) {
  const input = $("#chatInput");
  const send = $(".send-btn");
  const status = $("#chatStatus");
  const locked = isGloballyLocked();
  const timedOut = isRoomLocked(space.id);
  const banned = Boolean(space.banned[state.currentUserId]);
  const member = isMember(space);
  input.disabled = locked || timedOut || banned || !member;
  send.disabled = input.disabled;
  status.classList.toggle("warning", input.disabled);
  if (locked) status.textContent = `Your account is locked for ${formatRemaining(currentUser().lockedUntil)}.`;
  else if (timedOut) status.textContent = `You are timed out in this space for ${formatRemaining(roomTimeout(space.id))}.`;
  else if (banned) status.textContent = "You are banned from this space.";
  else if (!member) status.textContent = "Join this space before chatting.";
  else if (!publicMatcher) status.textContent = "Filter list unavailable from file://. Serve this folder or use GitHub Pages to enable filtering.";
  else status.textContent = `Public-room filter enabled. ${tagsNotice(space)}`;
}

function tagsNotice(space) {
  const tags = spaceTagCount(space.id);
  if (tags < TAG_THRESHOLD) return `${tags} of ${TAG_THRESHOLD} tags before a warning.`;
  return `${tags} tags have been recorded in this space.`;
}

function filterMessage(text, area) {
  const matcher = area === "direct" ? directMatcher : publicMatcher;
  if (!matcher) return { text, matches: 0 };
  let matches = 0;
  matcher.lastIndex = 0;
  const filtered = text.replace(matcher, (match, prefix, term) => {
    matches += 1;
    return `${prefix}${"#".repeat([...term].length)}`;
  });
  return { text: filtered, matches };
}

function recordMessageViolation(space, matches) {
  if (!matches) return;
  const user = currentUser();
  const key = `${user.id}:${space.id}`;
  state.tags[key] = (state.tags[key] || 0) + 1;
  const tags = state.tags[key];
  addEvent("◈", "Message tagged", `${space.name}: ${matches} matching term${matches === 1 ? " was" : "s were"} masked.`);

  if (isOwner()) {
    addEvent("★", "Owner exemption recorded", "The message was filtered and logged. Warning, timeout, lock, and ban actions were not applied.");
    return;
  }
  if (!user.adult && tags % 5 === 0 && tags % TAG_THRESHOLD !== 0) {
    state.roomTimeouts[key] = Date.now() + 15 * 60 * 1000;
    addInbox("Room timeout", `You have been timed out in ${space.name} for repeated tagged messages.`, "!");
    addEvent("!", "Minor room timeout", `${displayUser(user)} received a 15-minute timeout in ${space.name}.`);
  }
  if (tags % TAG_THRESHOLD === 0) applyEscalation(user, space);
}

function applyEscalation(user, space) {
  user.warnings = (user.warnings || 0) + 1;
  const stage = user.warnings;
  let title = "Account warning";
  let body = `You reached ${TAG_THRESHOLD} tagged messages in ${space.name}. Please review the community rules.`;
  if (stage === 2) {
    user.lockedUntil = Date.now() + DAY;
    title = "1-day account lock";
    body = `Your account is locked for one day after repeated tagged-message warnings.`;
  } else if (stage === 3) {
    user.lockedUntil = Date.now() + 3 * DAY;
    title = "3-day account lock";
    body = `Your account is locked for three days after repeated rule breaking.`;
  } else if (stage === 4) {
    user.lockedUntil = Date.now() + 7 * DAY;
    title = "7-day account lock";
    body = `Your account is locked for seven days after repeated rule breaking.`;
  } else if (stage >= 5) {
    user.deleted = true;
    user.displayName = `DeletedUser${String(Object.values(state.users).filter((candidate) => candidate.deleted).length).padStart(4, "0")}`;
    user.role = "Deleted account";
    title = "Account deleted";
    body = "This account was deleted after repeated community-rule violations.";
  }
  addInbox(title, body, "!", user.id);
  addEvent("!", title, `${displayUser(user)}: ${body}`, user.id);
}

function recordSpam(space, text) {
  const user = currentUser();
  const key = `${user.id}:${space.id}`;
  const now = Date.now();
  const recent = (state.spamAttempts[key] || []).filter((stamp) => now - stamp < 12000);
  recent.push(now);
  state.spamAttempts[key] = recent;
  const latest = (space.messages[activeChannelId] || []).slice(-1)[0];
  const duplicate = latest && latest.authorId === user.id && latest.text === text && now - latest.createdAt < 10000;
  if (recent.length >= 5 || duplicate) {
    addEvent("▤", "Spam wall detected", `${space.name}: rapid or duplicate messages were detected.`);
    if (!isOwner()) {
      state.roomTimeouts[key] = now + 30 * 1000;
      addInbox("Spam wall active", `Posting is paused in ${space.name} for 30 seconds.`, "!", user.id);
    } else {
      addEvent("★", "Owner exemption recorded", "The spam event was logged but the owner account remained able to test chat.");
    }
  }
}

function sendChat(event) {
  event.preventDefault();
  const space = getSpace();
  const input = $("#chatInput");
  const raw = input.value.trim();
  if (!space || !raw || input.disabled) return;
  const { text, matches } = filterMessage(raw, "public");
  recordSpam(space, text);
  recordMessageViolation(space, matches);
  if (!space.messages[activeChannelId]) space.messages[activeChannelId] = [];
  space.messages[activeChannelId].push({ id: `m-${Date.now()}`, authorId: state.currentUserId, text, createdAt: Date.now(), tags: matches });
  input.value = "";
  saveState();
  renderAll();
  if (isRoomLocked(space.id) && !isOwner()) toast("A room timeout has started.", "warn");
}

function renderInbox() {
  const user = currentUser();
  const holder = $("#inboxList");
  const items = state.inbox.filter((item) => item.userId === user.id).sort((a, b) => b.createdAt - a.createdAt);
  holder.replaceChildren();
  if (!items.length) {
    holder.innerHTML = `<div class="empty">Your inbox is clear.</div>`;
  } else {
    items.forEach((item) => {
      const row = document.createElement("article");
      row.className = `inbox-item ${item.unread ? "unread" : ""}`;
      row.innerHTML = `<span></span><div><h3></h3><p></p><time></time></div>`;
      $("span", row).textContent = item.icon;
      $("h3", row).textContent = item.title;
      $("p", row).textContent = item.body;
      $("time", row).textContent = relativeTime(item.createdAt);
      row.addEventListener("click", () => { item.unread = false; persistAndRender(); });
      holder.append(row);
    });
  }
  const select = $("#dmRecipient");
  const otherUsers = Object.values(state.users).filter((candidate) => candidate.id !== user.id && !candidate.deleted);
  select.replaceChildren(...otherUsers.map((candidate) => new Option(`${displayUser(candidate)} · @${candidate.username}`, candidate.id)));
}

function sendDirectMessage(event) {
  event.preventDefault();
  const recipientId = $("#dmRecipient").value;
  const raw = $("#dmInput").value.trim();
  if (!recipientId || !raw) return;
  const { text, matches } = filterMessage(raw, "direct");
  state.directMessages.push({ id: `d-${Date.now()}`, senderId: state.currentUserId, recipientId, text, tags: matches, createdAt: Date.now() });
  if (matches) addEvent("◈", "Direct message filtered", `${matches} sensitive or bullying term${matches === 1 ? " was" : "s were"} masked in a direct message.`);
  addInbox(`Message sent to ${displayUser(getUser(recipientId))}`, matches ? "Your message was sent with sensitive language masked." : "Your message was sent.", "✉");
  $("#dmInput").value = "";
  persistAndRender();
  toast("Direct message sent.");
}

function renderModeration() {
  const user = currentUser();
  const userTags = Object.entries(state.tags).filter(([key]) => key.startsWith(`${user.id}:`)).reduce((total, [, value]) => total + value, 0);
  const spaceTimeouts = Object.values(state.roomTimeouts).filter((until) => until > Date.now()).length;
  const prohibited = state.spaces.filter((space) => space.prohibited).length;
  $("#moderationSummary").innerHTML = `<article class="summary-card"><span>Current tags</span><b>${userTags}</b></article><article class="summary-card"><span>Warnings</span><b>${user.warnings || 0}</b></article><article class="summary-card"><span>Active timeouts</span><b>${spaceTimeouts}</b></article><article class="summary-card"><span>Prohibited spaces</span><b>${prohibited}</b></article>`;
  const log = $("#eventLog");
  const items = state.events.filter((event) => isOwner() || event.userId === user.id).slice(0, 30);
  log.replaceChildren();
  if (!items.length) log.innerHTML = `<div class="empty">No moderation events have been recorded yet.</div>`;
  items.forEach((event) => {
    const row = document.createElement("article");
    row.className = "event";
    row.innerHTML = `<span></span><div><b></b><p></p><time></time></div>`;
    $("span", row).textContent = event.icon;
    $("b", row).textContent = event.title;
    $("p", row).textContent = event.detail;
    $("time", row).textContent = relativeTime(event.createdAt);
    log.append(row);
  });
  const select = $("#prohibitSelect");
  const previous = select.value;
  select.replaceChildren(...state.spaces.map((space) => new Option(`${space.name}${space.prohibited ? " — prohibited" : ""}`, space.id)));
  select.value = state.spaces.some((space) => space.id === previous) ? previous : state.spaces[0]?.id;
  $("#toggleProhibit").disabled = !isOwner();
  $("#toggleProhibit").textContent = isOwner() ? "Toggle prohibited status" : "Site-owner access required";
}

function openManageSpace(space) {
  const manageAllowed = isOwner() || space.ownerId === state.currentUserId;
  if (!manageAllowed) return;
  const requestRows = space.requests.map((id) => `<div class="management-row"><span>${escapeHTML(displayUser(getUser(id)))}</span><div><button data-request="accept" data-user="${id}" class="button secondary">Accept</button><button data-request="deny" data-user="${id}" class="button danger">Deny</button></div></div>`).join("") || `<p class="modal-note">No pending join requests.</p>`;
  const memberOptions = space.members.filter((id) => id !== space.ownerId && id !== OWNER_ID).map((id) => `<option value="${id}">${escapeHTML(displayUser(getUser(id)))}</option>`).join("");
  const banRows = Object.keys(space.banned).map((id) => `<div class="management-row"><span>${escapeHTML(displayUser(getUser(id)))}</span><button class="button secondary" data-unban="${id}">Revoke ban</button></div>`).join("") || `<p class="modal-note">No banned members.</p>`;
  openModal(`<p class="kicker">MANAGE SPACE</p><h2 id="modalTitle">${escapeHTML(space.name)}</h2><p class="modal-note">Owners manage membership. The site owner can also review or prohibit any space.</p><h3 class="modal-subhead">Pending requests</h3><div class="management-list">${requestRows}</div><h3 class="modal-subhead">Ban a member</h3><label>Member<select id="banUser">${memberOptions || `<option value="">No eligible members</option>`}</select></label><label>Reason — minimum 10 words<textarea id="banReason" placeholder="Explain what happened so the member understands this action."></textarea></label><button id="banSubmit" class="button danger wide">Ban member</button><h3 class="modal-subhead">Banned members</h3><div class="management-list">${banRows}</div>`);
  $$("[data-request]").forEach((button) => button.addEventListener("click", () => handleRequest(space, button.dataset.user, button.dataset.request)));
  $$("[data-unban]").forEach((button) => button.addEventListener("click", () => {
    delete space.banned[button.dataset.unban];
    addEvent("✓", "Ban revoked", `${displayUser(getUser(button.dataset.unban))} can request or join ${space.name} again.`);
    persistAndRender();
    openManageSpace(space);
  }));
  $("#banSubmit").addEventListener("click", () => banMember(space));
}

function handleRequest(space, userId, action) {
  space.requests = space.requests.filter((id) => id !== userId);
  const target = getUser(userId);
  if (action === "accept") {
    if (!space.members.includes(userId)) space.members.push(userId);
    addInbox(`Request accepted: ${space.name}`, `You can now join ${space.name}.`, "✓", userId);
    addEvent("✓", "Join request accepted", `${displayUser(target)} joined ${space.name}.`);
    toast("Request accepted.");
  } else {
    addInbox(`Request denied: ${space.name}`, `The owner did not approve your request. You can request again later.`, "−", userId);
    addEvent("−", "Join request denied", `${displayUser(target)} was denied access to ${space.name}.`);
    toast("Request denied.", "warn");
  }
  persistAndRender();
  openManageSpace(space);
}

function banMember(space) {
  const userId = $("#banUser").value;
  const reason = $("#banReason").value.trim();
  const wordsInReason = reason.match(/\S+/g)?.length || 0;
  if (!userId) return toast("Choose a member to ban.", "warn");
  if (wordsInReason < 10) return toast("A ban reason must contain at least 10 words.", "warn");
  space.members = space.members.filter((id) => id !== userId);
  space.banned[userId] = { reason, at: Date.now() };
  addInbox(`Banned from ${space.name}`, `Reason: ${reason}`, "!", userId);
  addEvent("!", "Member banned", `${displayUser(getUser(userId))} was banned from ${space.name}. Reason: ${reason}`);
  persistAndRender();
  openManageSpace(space);
  toast("Member banned.", "warn");
}

function createSpace(event) {
  event.preventDefault();
  const name = $("#spaceName").value.trim();
  const description = $("#spaceDescription").value.trim() || "A new space is ready for its first conversation.";
  const topic = $("#spaceTopic").value.trim() || "New community";
  const access = $("input[name='spaceAccess']:checked").value;
  const joinKey = $("#spaceJoinKey").value.trim();
  const adult = $("#spaceAdult").checked;
  const rule = $("#spaceRule").value.trim() || "Be kind, be constructive, and leave the space better than you found it.";
  if (access === "friends" && !joinKey) return toast("Friends-only spaces need a join key.", "warn");
  const colorSets = [["#695dda", "#a477e7"], ["#36a795", "#72d2bb"], ["#c76d67", "#e19a72"], ["#5c70bd", "#8a9bdd"]];
  const id = `space-${Date.now()}`;
  const space = { id, name, description, topic, access, colors: colorSets[state.spaces.length % colorSets.length], ownerId: state.currentUserId, members: [state.currentUserId], requests: [], banned: {}, prohibited: false, adult, rule, joinKey: access === "friends" ? joinKey : "", channels: [{ id: "general", name: "general" }, { id: "introductions", name: "introductions" }], messages: { general: [], introductions: [] }, createdAt: Date.now() };
  state.spaces.unshift(space);
  addInbox(`${name} is live`, "Your space was created with its access and moderation settings.", "✦");
  addEvent("＋", "Space created", `${displayUser(currentUser())} created ${name}.`);
  saveState();
  $("#createForm").reset();
  $$(".choice").forEach((choice, index) => choice.classList.toggle("selected", index === 0));
  $("#joinKeyField").classList.add("hidden");
  activeSpaceId = id;
  renderAll();
  setRoute("space");
  toast(`${name} was created.`);
}

function addChannel() {
  const space = getSpace();
  if (!space || !(space.ownerId === state.currentUserId || isOwner())) return;
  openModal(`<p class="kicker">NEW CHANNEL</p><h2 id="modalTitle">Add a channel</h2><p>Channels help people keep separate conversations organized.</p><label>Channel name<input id="channelNameInput" maxlength="24" placeholder="e.g. events"></label><button id="createChannelSubmit" class="button primary wide">Add channel</button>`);
  $("#createChannelSubmit").addEventListener("click", () => {
    const value = $("#channelNameInput").value.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    if (!value) return toast("Use letters, numbers, or hyphens in the channel name.", "warn");
    if (space.channels.some((channel) => channel.id === value)) return toast("A channel with that name already exists.", "warn");
    space.channels.push({ id: value, name: value });
    space.messages[value] = [];
    activeChannelId = value;
    addEvent("＋", "Channel added", `#${value} was added to ${space.name}.`);
    persistAndRender();
    closeModal();
    toast(`Added #${value}.`);
  });
}

function showMembers() {
  const space = getSpace();
  if (!space) return;
  const list = space.members.map((id) => `<div class="management-row"><span>${escapeHTML(displayUser(getUser(id)))}${id === space.ownerId ? " · owner" : ""}</span><small>${getUser(id).adult ? "18+" : "Under 18"}</small></div>`).join("");
  openModal(`<p class="kicker">MEMBERS</p><h2 id="modalTitle">${escapeHTML(space.name)}</h2><div class="management-list">${list || `<p class="modal-note">No members.</p>`}</div>`);
}

function openAccountMenu() {
  const choices = Object.values(state.users).filter((user) => !user.deleted).map((user) => `<button data-account="${user.id}"><b>${escapeHTML(displayUser(user))}</b><br><small>@${escapeHTML(user.username)} · ${escapeHTML(user.role)} · ${user.adult ? "18+" : "under 18"}</small></button>`).join("");
  openModal(`<p class="kicker">LOCAL ACCOUNTS</p><h2 id="modalTitle">Switch testing profile</h2><p>This standalone build stores separate local states so you can test adult, under-18, member, and site-owner rules without a server.</p><div class="account-select">${choices}</div><p class="modal-note">Actual Google authentication must be configured with an identity provider and server-side verification before production use.</p>`);
  $$("[data-account]").forEach((button) => button.addEventListener("click", () => {
    state.currentUserId = button.dataset.account;
    activeSpaceId = null;
    saveState();
    closeModal();
    renderAll();
    setRoute("home");
    toast(`Switched to ${displayUser(currentUser())}.`);
  }));
}

function openSettings() {
  const user = currentUser();
  openModal(`<p class="kicker">SETTINGS</p><h2 id="modalTitle">Local profile settings</h2><p>Your display name is saved only in this browser.</p><label>Display name<input id="displayNameInput" maxlength="24" value="${escapeAttribute(user.displayName)}"></label><button id="saveDisplayName" class="button primary wide">Save changes</button><p class="modal-note">The site-owner account remains filtered and logged, but is exempt from warning, timeout, lock, and ban actions in this local build.</p>`);
  $("#saveDisplayName").addEventListener("click", () => {
    const value = $("#displayNameInput").value.trim();
    if (!value) return toast("A display name is required.", "warn");
    user.displayName = value;
    persistAndRender();
    closeModal();
    toast("Display name saved.");
  });
}

function toggleProhibited() {
  if (!isOwner()) return toast("Only the site owner can change this setting.", "warn");
  const space = getSpace($("#prohibitSelect").value);
  if (!space) return;
  space.prohibited = !space.prohibited;
  if (space.prohibited) {
    addEvent("!", "Space prohibited", `${space.name} was made inactive for joining and messaging.`);
    space.members.forEach((userId) => addInbox(`${space.name} is under review`, "This account is being moderated because of a space it was in. Messaging and joining are temporarily disabled.", "!", userId));
    toast(`${space.name} is now prohibited.`, "warn");
  } else {
    addEvent("✓", "Space restored", `${space.name} is active again.`);
    toast(`${space.name} is active again.`);
  }
  persistAndRender();
}

function loadFilterList() {
  fetch("./words.json", { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error("Cannot load word list");
      return response.json();
    })
    .then((items) => {
      words = [...new Set(items.map((item) => String(item).trim().toLowerCase()).filter(Boolean))];
      const publicTerms = [...new Set([...words, ...publicBullyingTerms])].sort((a, b) => b.length - a.length).map(escapeRegExp);
      const directTerms = [...new Set([...directMessageRestrictedTerms, ...publicBullyingTerms])].sort((a, b) => b.length - a.length).map(escapeRegExp);
      publicMatcher = makeMatcher(publicTerms);
      directMatcher = makeMatcher(directTerms);
      moderationListLoaded = true;
      renderAll();
    })
    .catch(() => {
      moderationListLoaded = false;
      renderAll();
      console.warn("Relay could not load words.json. Use a static server or GitHub Pages.");
    });
}

function makeMatcher(escapedTerms) {
  return new RegExp(`(^|[^\\p{L}\\p{N}])(${escapedTerms.join("|")})(?=$|[^\\p{L}\\p{N}])`, "giu");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function openModal(html) {
  $("#modalBody").innerHTML = html;
  const layer = $("#modalLayer");
  layer.classList.add("open");
  layer.setAttribute("aria-hidden", "false");
  const field = $("input, textarea, select", layer);
  if (field) setTimeout(() => field.focus(), 20);
}

function closeModal() {
  const layer = $("#modalLayer");
  layer.classList.remove("open");
  layer.setAttribute("aria-hidden", "true");
}

function toast(message, type = "") {
  const element = document.createElement("div");
  element.className = `toast ${type}`;
  element.textContent = message;
  $("#toastLayer").append(element);
  setTimeout(() => element.remove(), 4200);
}

function relativeTime(timestamp) {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function formatRemaining(until) {
  const remaining = Math.max(0, until - Date.now());
  const minutes = Math.ceil(remaining / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.ceil(hours / 24)}d`;
}

function escapeHTML(value) {
  const element = document.createElement("div");
  element.textContent = String(value ?? "");
  return element.innerHTML;
}

function escapeAttribute(value) {
  return escapeHTML(value).replace(/"/g, "&quot;");
}

function bindEvents() {
  document.addEventListener("click", (event) => {
    const route = event.target.closest("[data-route]");
    if (route) { event.preventDefault(); setRoute(route.dataset.route); }
  });
  $("#quickCreate").addEventListener("click", () => setRoute("create"));
  $("#mobileMenu").addEventListener("click", () => toast("Use the bottom navigation on mobile."));
  $("#discoverSearch").addEventListener("input", renderDiscover);
  $$(".filter").forEach((button) => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    $$(".filter").forEach((item) => item.classList.toggle("active", item === button));
    renderDiscover();
  }));
  $$(".choice").forEach((choice) => choice.addEventListener("click", () => {
    $$(".choice").forEach((item) => item.classList.toggle("selected", item === choice));
    $("#joinKeyField").classList.toggle("hidden", $("input", choice).value !== "friends");
  }));
  $("#createForm").addEventListener("submit", createSpace);
  $("#chatForm").addEventListener("submit", sendChat);
  $("#addChannel").addEventListener("click", addChannel);
  $("#openManageSpace").addEventListener("click", () => {
    const space = getSpace();
    if (space) openManageSpace(space);
  });
  $("#memberButton").addEventListener("click", showMembers);
  $("#accountMenu").addEventListener("click", openAccountMenu);
  $("#openSettings").addEventListener("click", openSettings);
  $("#helpBtn").addEventListener("click", () => openModal(`<p class="kicker">HOW THIS BUILD WORKS</p><h2 id="modalTitle">Standalone, not fake.</h2><p>All visible interactions work in the browser: creating spaces, requests, join keys, channels, chat, tagging, spam throttling, warnings, locks, bans, prohibition, and local inbox records.</p><p>It uses <b>localStorage</b>, so different devices cannot share data. Google login, real-time multi-user sync, secure age verification, and enforcement against modified clients need an external backend.</p><p class="modal-note">The stylesheet is self-contained and directly linked as <code>./styles.css</code>; no web font or CSS framework is needed.</p>`));
  $("#markRead").addEventListener("click", () => {
    state.inbox.filter((item) => item.userId === state.currentUserId).forEach((item) => { item.unread = false; });
    persistAndRender();
    toast("Inbox marked as read.");
  });
  $("#dmForm").addEventListener("submit", sendDirectMessage);
  $("#toggleProhibit").addEventListener("click", toggleProhibited);
  $("#clearEvents").addEventListener("click", () => {
    state.events = state.events.filter((item) => item.userId !== state.currentUserId || !isOwner());
    persistAndRender();
    toast("Visible event log cleared.");
  });
  $("#resetData").addEventListener("click", () => openModal(`<p class="kicker">RESET LOCAL DATA</p><h2 id="modalTitle">Start over?</h2><p>This clears all spaces you created, messages, requests, moderation records, and local settings in this browser.</p><button id="confirmReset" class="button danger wide">Reset local data</button>`));
  $("#closeModal").addEventListener("click", closeModal);
  $("#modalLayer").addEventListener("click", (event) => { if (event.target === event.currentTarget) closeModal(); });
  document.addEventListener("click", (event) => {
    if (event.target.id === "confirmReset") {
      localStorage.removeItem(STORE);
      location.reload();
    }
  });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeModal(); });
}

function initialise() {
  bindEvents();
  renderAll();
  setRoute("home");
  loadFilterList();
}

initialise();
