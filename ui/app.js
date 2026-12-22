"use strict";

const { invoke } = window.__TAURI__.core;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

let data; // what Rust last said: accounts, apps, view, version
let page = "accounts";
let filter = "all";
let drawn = "";
const opening = new Map(); // account id -> when to stop waiting for it

// Text always goes in as text, never as markup: a name can't bring anything with it.
function make(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

const appName = (id) => data.apps.find((a) => a.id === id).name;
const byId = (id) => data.accounts.find((a) => a.id === id);

/* What is on screen */

function statusText(account) {
  if (opening.has(account.id) && account.status !== "running") return "Opening…";
  return { running: "Running", closed: "Closed", new: "Not signed in", missing: "Folder missing", unavailable: "App not found" }[account.status];
}

// The first letters of the first two words. By character, so that an emoji stays whole.
function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map((word) => [...new Intl.Segmenter().segment(word)][0].segment.toUpperCase()).join("");
}

// Dark and light swap on a colour too dark for dark text.
const light = (colour) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
function paint(node, colour) {
  node.style.setProperty("--own", colour);
  node.classList.toggle("on-dark", light(colour) < 0.198);
  return node;
}

function art({ avatar, colour, name }) {
  const box = make("span", "art");
  if (colour) paint(box, colour); // otherwise the colour of what it is in
  box.setAttribute("aria-hidden", "true");
  if (avatar === "initials") {
    const letters = initials(name) || "?";
    box.append(make("span", `letters${[...letters].length > 1 ? " two" : ""}`, letters));
  } else {
    const picture = make("img", "");
    picture.src = `avatars/${avatar}.svg`;
    picture.alt = "";
    picture.draggable = false;
    box.append(picture);
  }
  return box;
}

const avatarOf = (id) => data.avatars.find((a) => a.id === id);
// Without a colour chosen by the user, a picture is on its own.
const shownColour = ({ avatar, colour }) => colour ?? avatarOf(avatar).colour;

function accountCard(account) {
  const colour = shownColour(account);
  const status = statusText(account);
  const about = make("span", "about", make("span", "app", appName(account.app)), make("span", "status", status));
  const go = make("span", "go", account.status === "running" ? "Show" : "Open");
  go.setAttribute("aria-hidden", "true");
  const open = make("button", "open", art({ ...account, colour }), make("span", "name", account.name), about, go);
  open.dataset.open = account.id;
  open.title = `${account.name}\n${appName(account.app)} · ${status}`;
  const more = make("button", "icon more", icon("more"));
  more.dataset.more = account.id;
  more.setAttribute("aria-label", `More for ${account.name}`);
  more.setAttribute("aria-haspopup", "menu");
  const card = paint(make("div", `account ${status === "Opening…" ? "opening" : account.status}`, open, more), colour);
  card.dataset.id = account.id;
  return card;
}

function draw() {
  const { view } = data;
  const centred = view.layout === "grid" && view.centred;
  document.body.className = [
    data.system === "macos" && "mac",
    !view.sidebar && "no-sidebar",
    view.layout === "list" && "is-list",
  ].filter(Boolean).join(" ");

  $("#accounts-page").hidden = page !== "accounts";
  $("#settings-page").hidden = page !== "settings";
  $("#view-tools").hidden = page !== "accounts";
  $("#options-button").hidden = view.layout !== "grid";
  $("#settings-row").setAttribute("aria-current", page === "settings");
  $("#version").textContent = `Version ${data.version}`;
  $$("[data-layout]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.layout === view.layout));
  $$("[data-size]").forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.size === view.size);
    b.disabled = view.layout !== "grid";
  });
  $$("[data-view]").forEach((box) => (box.checked = view[box.dataset.view]));

  if (filter !== "all" && !data.accounts.some((a) => a.app === filter)) filter = "all";
  const shown = data.accounts.filter((a) => filter === "all" || a.app === filter);
  const kinds = data.apps.filter((app) => data.accounts.some((a) => a.app === app.id));
  const filters = [{ id: "all", name: "All" }, ...(kinds.length > 1 ? kinds : [])];
  $("#filters").replaceChildren(...filters.map(({ id, name }) => {
    const count = data.accounts.filter((a) => id === "all" || a.app === id).length;
    const row = make("button", "row", icon(id === "all" ? "people" : "app"), make("span", "", name), make("small", "", String(count)));
    row.dataset.filter = id;
    row.setAttribute("aria-current", page === "accounts" && filter === id);
    return row;
  }));

  const list = $("#accounts");
  $("#accounts-page").className = centred ? "centred-page" : view.layout === "list" ? "list-page" : "";
  list.className = view.layout === "list" ? "list" : `grid ${view.size}${centred ? " centred" : ""}`;
  const focused = document.activeElement?.dataset ?? {};
  if (shown.length) {
    list.replaceChildren(...shown.map(accountCard));
  } else {
    const add = make("button", "button primary", "New account");
    add.dataset.action = "add";
    list.className = centred ? "centred" : "";
    list.replaceChildren(make("div", "empty", "There are no accounts here yet.", add));
  }
  // Drawing again must not lose the keyboard's place.
  for (const kind of ["open", "more", "filter"]) {
    if (focused[kind]) $(`[data-${kind}="${CSS.escape(focused[kind])}"]`)?.focus();
  }
}

async function refresh() {
  try {
    data = await invoke("state");
  } catch (error) {
    return toast(String(error));
  }
  if (data.notice) {
    $("#notice p").textContent = data.notice;
    $("#notice").hidden = false;
  }
  for (const [id, until] of opening) {
    const account = byId(id);
    if (!account || account.status === "running") opening.delete(id);
    else if (Date.now() > until) {
      opening.delete(id);
      const app = appName(account.app);
      tell(`${app} didn't open`, `Try again. If it still doesn't open, start ${app} the normal way to see what it says.`);
    }
  }
  const now = JSON.stringify([data.accounts, data.apps, data.view, [...opening.keys()], page, filter]);
  if (now !== drawn) {
    drawn = now;
    draw();
  }
}

/* Messages */

let toastTimer;
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").classList.add("shown");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("shown"), 5000);
}

// Shows the one dialog there is. `submit` may throw: its message is shown and the dialog stays.
function ask({ title, text = "", action, danger = false, cancel = true, fields = null, submit = async () => {} }) {
  closeMenus();
  const dialog = $("#dialog");
  if (dialog.open) return Promise.resolve(false);
  $("#dialog-title").textContent = title;
  $("#dialog-text").textContent = text;
  $("#dialog-error").textContent = "";
  $("#dialog-fields").hidden = !fields;
  $("#cancel").hidden = !cancel;
  const ok = $("#ok");
  ok.textContent = action;
  ok.className = `button ${danger ? "danger" : "primary"}`;
  if (fields) {
    $("#name").value = fields.name;
    chooseLook(fields.look);
    $("#app-field").hidden = !(fields.apps?.length > 1);
    $("#normal-field").hidden = true;
  }
  return new Promise((resolve) => {
    let done = false;
    const form = dialog.querySelector("form");
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (ok.disabled) return;
      ok.disabled = true;
      try {
        await submit();
        done = true;
        dialog.close();
      } catch (error) {
        $("#dialog-error").textContent = String(error);
        if (fields) $("#name").focus();
      }
      ok.disabled = false;
    };
    $("#cancel").onclick = () => dialog.close();
    dialog.onclose = () => resolve(done);
    dialog.showModal();
    if (fields) $("#name").select();
    else (danger ? $("#cancel") : ok).focus();
  });
}

const tell = (title, text) => ask({ title, text, action: "OK", cancel: false });

/* The look of an account: a character, an abstract picture or the initials, and a colour */

let look; // what is chosen in the dialog, always with the colour it is shown in
let custom; // whether a picture is on a colour chosen by the user
let last; // the last avatar chosen of each kind, to come back to
let recent; // the user's own colours, with the ones just made

const kindOf = (id) => avatarOf(id)?.kind ?? "initials";

function chooseLook(start) {
  look = { avatar: start.avatar, colour: shownColour(start) };
  custom = look.avatar !== "initials" && start.colour != null;
  last = { initials: "initials", [kindOf(look.avatar)]: look.avatar };
  for (const { id, kind } of [data.avatars.find((a) => a.id === data.free_look.avatar), ...data.avatars].filter(Boolean)) last[kind] ??= id;
  recent = [...data.recent];
  if (start.colour && isOwn(start.colour)) recent = [look.colour, ...recent.filter((c) => c !== look.colour)];
  showPicker(false);
  drawLook();
  $('#avatars [aria-checked="true"]')?.scrollIntoView({ block: "nearest" });
}

// Initials always have a colour; a picture only when it isn't its own.
const chosenLook = () => ({ avatar: look.avatar, colour: custom || look.avatar === "initials" ? look.colour : null });

const isOwn = (colour) => !data.colours.some((c) => c.value === colour);

function choice(group, id, name, chosen, ...content) {
  const button = make("button", "", ...content);
  button.type = "button";
  button.dataset[group] = id;
  button.title = name;
  button.setAttribute("role", "radio");
  button.setAttribute("aria-label", name);
  button.setAttribute("aria-checked", chosen);
  button.tabIndex = chosen ? 0 : -1;
  return button;
}

function drawLook() {
  const kind = kindOf(look.avatar);
  const name = $("#name").value;
  $("#preview").replaceChildren(art({ ...look, name }));
  $$("#kinds button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.kind === kind));
  $("#avatars").hidden = kind === "initials";
  const list = $("#avatars");
  $("#custom-row").hidden = kind === "initials";
  $("#colour-label").hidden = kind !== "initials";
  $("#custom").checked = custom;
  $("#colour-choice").hidden = kind !== "initials" && !custom;
  if (list.dataset.of !== kind) {
    list.dataset.of = kind;
    list.replaceChildren(...data.avatars.filter((a) => a.kind === kind).map((a) =>
      choice("avatar", a.id, a.id[0].toUpperCase() + a.id.slice(1), false, art({ avatar: a.id }))));
  }
  for (const button of list.children) {
    const chosen = button.dataset.avatar === look.avatar;
    button.setAttribute("aria-checked", chosen);
    button.tabIndex = chosen ? 0 : -1;
    paint(button.firstChild, custom ? look.colour : avatarOf(button.dataset.avatar).colour);
  }
  const swatch = (value, label) => choice("colour", value, label, value === look.colour && $("#picker").hidden, paint(make("span"), value));
  $("#colours").replaceChildren(...data.colours.map((c) => swatch(c.value, c.name)));
  $("#recent").replaceChildren(...recent.slice(0, 8).map((c) => swatch(c, c)));
  $("#recent-label").hidden = !recent.length;
  // One of each group has to be reachable with Tab.
  for (const group of ["#colours", "#recent"]) if (!$(`${group} [tabindex="0"]`)) $(group).firstChild?.setAttribute("tabindex", "0");
}

function pick({ avatar, colour, kind }) {
  if (kind) avatar = last[kind];
  if (avatar) {
    look.avatar = last[kindOf(avatar)] = avatar;
    if (avatar !== "initials" && !custom) look.colour = avatarOf(avatar).colour;
  } else {
    showPicker(false);
    look.colour = colour;
  }
  drawLook();
}

/* The picker works in hue, saturation and value: a colour keeps its hue on the way to grey or black. */

let hsv = [0, 0, 0];

function toHex([h, s, v]) {
  const part = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${part(5)}${part(3)}${part(1)}`;
}

function toHsv(colour) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? d / v : 0, v];
}

function showPicker(shown) {
  // Closing it is what puts a new colour among the recent ones.
  if (!shown && !$("#picker").hidden && isOwn(look.colour)) recent = [look.colour, ...recent.filter((c) => c !== look.colour)];
  $("#picker").hidden = !shown;
  $("#own").setAttribute("aria-expanded", shown);
}

function drawPicker(typing) {
  const [h, s, v] = hsv;
  const shade = $("#shade");
  shade.style.setProperty("--hue", `hsl(${h} 100% 50%)`);
  shade.style.setProperty("--x", `${s * 100}%`);
  shade.style.setProperty("--y", `${(1 - v) * 100}%`);
  shade.setAttribute("aria-valuenow", Math.round(v * 100));
  shade.setAttribute("aria-valuetext", `Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`);
  $("#hue").value = h;
  if (!typing) $("#hex").value = look.colour;
  drawLook();
}

function mix(next) {
  hsv = next;
  look.colour = toHex(hsv);
  drawPicker();
}

$("#own").onclick = () => {
  showPicker($("#picker").hidden);
  hsv = toHsv(look.colour);
  drawPicker();
  if ($("#picker").hidden) return;
  $("#shade").focus({ preventScroll: true });
  $("#own").scrollIntoView({ block: "nearest" });
};
$("#hue").oninput = () => mix([Number($("#hue").value), hsv[1], hsv[2]]);
$("#hex").oninput = () => {
  const [, digits] = $("#hex").value.trim().toLowerCase().match(/^#?([0-9a-f]{6})$/) ?? [];
  if (!digits) return;
  look.colour = `#${digits}`;
  hsv = toHsv(look.colour);
  drawPicker(true);
};
function closePicker() {
  showPicker(false);
  drawLook();
}
$("#hex").onkeydown = (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  closePicker();
  $("#own").focus();
};
$("#dialog").addEventListener("click", (event) => {
  if (!$("#picker").hidden && !event.target.closest("#picker, #own")) closePicker();
});
// Escape closes the picker first, then the dialog.
$("#dialog").addEventListener("cancel", (event) => {
  if ($("#picker").hidden) return;
  event.preventDefault();
  closePicker();
  $("#own").focus();
});
$("#hex").onblur = () => ($("#hex").value = look.colour);
const within = (n) => Math.max(0, Math.min(1, n));
$("#shade").onpointerdown = $("#shade").onpointermove = (event) => {
  if (event.type === "pointerdown") $("#shade").setPointerCapture(event.pointerId);
  else if (!$("#shade").hasPointerCapture(event.pointerId)) return;
  const box = $("#shade").getBoundingClientRect();
  mix([hsv[0], within((event.clientX - box.x) / box.width), within(1 - (event.clientY - box.y) / box.height)]);
};
$("#shade").onkeydown = (event) => {
  const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key] ?? [];
  if (x === undefined) return;
  event.preventDefault();
  const step = event.shiftKey ? 0.1 : 0.02;
  mix([hsv[0], within(hsv[1] + x * step), within(hsv[2] + y * step)]);
};

$("#custom").onchange = () => {
  custom = $("#custom").checked;
  if (!custom) look.colour = avatarOf(look.avatar).colour;
  showPicker(false);
  drawLook();
  if (custom) $("#colour-choice").scrollIntoView({ block: "nearest" });
};

$("#name").addEventListener("input", drawLook);
$("#dialog-fields").addEventListener("click", (event) => {
  const button = event.target.closest("[data-avatar], [data-colour], [data-kind]");
  if (!button) return;
  pick(button.dataset);
  if (button.dataset.kind) $('#avatars [aria-checked="true"]')?.scrollIntoView({ block: "nearest" });
  if (button.dataset.colour) $('.colours [aria-checked="true"]')?.focus();
});
// Arrows choose, as in any group where one is chosen.
$("#dialog-fields").addEventListener("keydown", (event) => {
  const group = event.target.closest('[role="radiogroup"]');
  const across = group?.id === "avatars" ? getComputedStyle(group).gridTemplateColumns.split(" ").length : 12;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across }[event.key];
  if (!group || !step) return;
  event.preventDefault();
  const next = [...group.children][[...group.children].indexOf(event.target) + step];
  if (!next) return;
  pick(next.dataset);
  const chosen = group.querySelector('[aria-checked="true"]');
  chosen.focus();
  chosen.scrollIntoView({ block: "nearest" });
});

/* What can be done */

async function open(id) {
  const account = byId(id);
  if (!account || opening.has(id)) return;
  const app = appName(account.app);
  if (account.status === "missing") {
    const again = await ask({
      title: `The folder of ${account.name} is missing`,
      text: `It was deleted or can't be reached, and the sign-in was in it. If it is on another drive, connect that first. Otherwise ${app} can start again from the sign-in page.`,
      action: "Sign in again",
    });
    if (!again) return;
  }
  try {
    await invoke("open", { id });
    if (account.status !== "running") opening.set(id, Date.now() + 25000);
  } catch (error) {
    tell(`${account.name} didn't open`, String(error));
  }
  refresh();
}

async function add() {
  const apps = data.apps.filter((a) => a.installed);
  if (!apps.length) return tell("Nothing to open yet", "Install Claude or Codex on this computer, then add an account.");
  let app = apps.find((a) => a.id === filter) ?? apps[0];
  const choose = (next) => {
    app = next;
    $$("#app-choice button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.app === app.id));
    $("#normal-field").hidden = app.normal_listed;
    $("#normal").checked = false;
    $("#normal-text").textContent = `Use the sign-in ${app.name} already has`;
  };
  $("#app-choice").replaceChildren(...apps.map((a) => {
    const button = make("button", "", a.name);
    button.type = "button";
    button.dataset.app = a.id;
    button.onclick = () => choose(a);
    return button;
  }));
  let id;
  const asked = ask({
    title: "New account",
    text: "It opens in its own window, where you sign in once.",
    action: "Add and open",
    fields: { name: "", apps, look: data.free_look },
    submit: async () => {
      id = await invoke("add", { name: $("#name").value, app: app.id, normal: !$("#normal-field").hidden && $("#normal").checked, look: chosenLook() });
    },
  });
  choose(app);
  if (!(await asked)) return;
  page = "accounts";
  await refresh();
  open(id);
}

async function edit(account) {
  await ask({
    title: "Edit account",
    action: "Save",
    fields: { name: account.name, look: { avatar: account.avatar, colour: account.colour } },
    submit: () => invoke("edit", { id: account.id, name: $("#name").value, look: chosenLook() }),
  });
  refresh();
}

async function remove(account) {
  const app = appName(account.app);
  const bin = { windows: "Recycle Bin", macos: "Bin" }[data.system] ?? "trash";
  if (account.status === "running" && !account.normal) {
    return tell(`${account.name} is running`, `Quit that ${app}, then remove the account. It may still be open near the clock or in the menu bar.`);
  }
  const text = account.normal
    ? `This is the sign-in ${app} uses normally. It only leaves this list: nothing is deleted.`
    : `Its sign-in, settings and local files go to the ${bin}. To make the sign-in useless too, sign out in ${app} first, or empty the ${bin} afterwards.`;
  await ask({ title: `Remove ${account.name}?`, text, action: "Remove", danger: true, submit: () => invoke("remove", { id: account.id }) });
  refresh();
}

async function setView(change) {
  const view = { ...data.view, ...change };
  data.view = view;
  draw();
  try {
    await invoke("set_view", { view });
  } catch (error) {
    toast(String(error));
  }
  refresh();
}

/* Updates */

let newer = null;
async function checkUpdate(asked) {
  const button = $("#update-button");
  const text = $("#update-text");
  if (asked) {
    button.disabled = true;
    text.className = "";
    text.textContent = "Checking…";
  }
  try {
    const answer = await invoke("check_update");
    newer = answer.result === "newer" ? answer.version : null;
    if (newer) {
      text.className = "good";
      text.textContent = `Version ${newer} is available.`;
      button.textContent = "Open download page";
    } else if (asked) {
      text.className = "good";
      text.textContent = "You have the latest version.";
    }
    $("#update-row").hidden = !newer;
  } catch (error) {
    // At startup nobody asked: being offline is not worth a message.
    if (asked) {
      text.className = "problem";
      text.textContent = String(error);
    }
  }
  button.disabled = false;
}

$("#update-button").onclick = () =>
  newer ? invoke("show_update").catch((error) => tell("That didn't work", String(error))) : checkUpdate(true);

/* Menus */

function closeMenus() {
  $("#menu").hidden = $("#options").hidden = true;
  $$('[aria-expanded="true"]').forEach((b) => b.removeAttribute("aria-expanded"));
}

function place(popover, x, y) {
  popover.hidden = false;
  const box = popover.getBoundingClientRect();
  popover.style.left = `${Math.max(8, Math.min(x, innerWidth - box.width - 8))}px`;
  popover.style.top = `${Math.max(8, Math.min(y, innerHeight - box.height - 8))}px`;
}

function accountMenu(id, x, y) {
  closeMenus();
  const account = byId(id);
  if (!account) return;
  const item = (name, words, act) => {
    const button = make("button", "row", icon(name), make("span", "", words));
    button.setAttribute("role", "menuitem");
    button.onclick = () => { closeMenus(); act(account); };
    return button;
  };
  $("#menu").replaceChildren(item("edit", "Edit", edit), item("bin", account.normal ? "Take off the list" : "Remove", remove));
  place($("#menu"), x, y);
  $("#menu button").focus();
}

const actions = {
  add,
  settings: () => { page = "settings"; draw(); },
  sidebar: () => setView({ sidebar: !data.view.sidebar }),
  dismiss: () => { $("#notice").hidden = true; },
  options: (button) => {
    const box = button.getBoundingClientRect();
    place($("#options"), box.right - 260, box.bottom + 6);
    button.setAttribute("aria-expanded", "true");
  },
};

document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  const inMenu = event.target.closest(".popover");
  const wasOpen = button?.getAttribute("aria-expanded") === "true";
  if (!inMenu) closeMenus();
  if (!button || !data) return;
  const { action, open: id, more, layout, size, window: control } = button.dataset;
  if (button.dataset.filter) { filter = button.dataset.filter; page = "accounts"; draw(); }
  else if (id) open(id);
  else if (more && !wasOpen) {
    const box = button.getBoundingClientRect();
    accountMenu(more, box.left, box.bottom + 4);
    button.setAttribute("aria-expanded", "true");
  } else if (layout) setView({ layout });
  else if (size) setView({ size });
  else if (control) window.__TAURI__.window.getCurrentWindow()[control]();
  else if (action && !wasOpen) actions[action](button);
});

document.addEventListener("change", (event) => {
  const name = event.target.dataset.view;
  if (name) setView({ [name]: event.target.checked });
});

document.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  const card = event.target.closest(".account");
  if (card) accountMenu(card.dataset.id, event.clientX, event.clientY);
});

// Arrows move between accounts to the nearest one in that direction, as with a TV remote.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") return closeMenus();
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!way || $("#dialog").open) return;
  const menu = !$("#menu").hidden;
  if (page !== "accounts" && !menu) return;
  const all = $$(menu ? "#menu button" : ".open");
  const from = document.activeElement;
  if (!all.length || from.closest("#sidebar, header, #options")) return;
  event.preventDefault();
  if (!all.includes(from)) return all[0].focus();
  const centre = (node) => { const b = node.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [x, y] = centre(from);
  const next = all.map((node) => {
    const [dx, dy] = [centre(node)[0] - x, centre(node)[1] - y];
    const along = dx * way[0] + dy * way[1];
    return { node, along, far: along + 3 * Math.abs(dx * way[1] + dy * way[0]) };
  }).filter((n) => n.along > 1).sort((a, b) => a.far - b.far)[0];
  next?.node.focus();
});

(async () => {
  await refresh();
  if (!data) return;
  if (data.view.check_at_start) checkUpdate(false);
  if (data.view.layout === "grid" && data.view.centred) $(".open")?.focus({ focusVisible: false });
  let waiting = false; // a slow answer must not pile up more questions
  setInterval(async () => {
    if (document.hidden || waiting) return;
    waiting = true;
    await refresh();
    waiting = false;
  }, 1500);
})();
