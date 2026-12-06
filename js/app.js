// Điểm vào của app: nối giao diện với các module logic.
import { readExport, buildSnapshot, BUILDER_APPRENTICE, LAB_ASSISTANT } from './parse.js';
import { slotStatus, assignedItem, attention, upcoming, urgency } from './status.js';
import { loadNamesCache, refreshGameData, nameOf, itemTitle } from './names.js';
import { fetchRemoteAccounts, planSync } from './remote.js';
import {
  loadAccounts, importExport, renameAccount, deleteAccount, loadView, saveView,
} from './accounts.js';
import {
  formatDuration, formatClock, formatDateTime, dayKey, dayLabel, formatAge,
} from './format.js';

const TICK_MS = 1000;
const STALE_MS = 24 * 3600 * 1000; // bản export cũ hơn mức này thì tô vàng chữ "cập nhật"
const DELETE_CONFIRM_MS = 3000;
const SYNC_INTERVAL_MS = 60 * 1000; // tải lại acc mặc định (accounts.json) tối đa mỗi phút một lần
const DOUBLE_TAP_GUARD_MS = 500; // lần bấm xác nhận đến sớm hơn mức này là cú chạm đúp, bỏ qua
const MAX_NAME_LENGTH = 24;
const BASES = [['home', 'Làng chính'], ['builder', 'Làng thợ xây'], ['other', 'Khác']];
const BASE_TITLE = Object.fromEntries(BASES);
// Mục của làng thợ xây chỉ ghi tên làng: thợ hay Star Lab đã rõ qua tên mục.
const SLOT_TAGS = { lab: 'Lab', pet: 'Pet', bbBuilder: BASE_TITLE.builder, starLab: BASE_TITLE.builder };
const IDLE_TEXT = { lab: 'Lab trống', pet: 'Pet House trống', starLab: 'Star Lab trống' };
const IMPORT_ERRORS = {
  json: 'Không đọc được JSON. Hãy dán đúng nội dung đã copy từ game.',
  format: 'Đây không phải dữ liệu export của Clash of Clans (thiếu tag hoặc timestamp).',
  future: 'Thời gian export ở tương lai so với giờ trên máy. Kiểm tra lại giờ máy hoặc nội dung đã dán.',
  'storage-error': 'Không lưu được: trình duyệt chặn hoặc hết chỗ lưu.',
};
// Lý do hiện ở chân trang khi một acc mặc định chưa cập nhật được.
const SYNC_ERRORS = {
  network: 'không tải được',
  json: 'nội dung link không phải dữ liệu export',
  format: 'nội dung link không phải dữ liệu export',
  future: 'thời gian export ở tương lai',
  duplicate: 'trùng acc với link khác',
  'storage-error': 'không lưu được vào trình duyệt',
};

const $ = (id) => document.getElementById(id);

let accounts = loadAccounts(); // [{ tag, name, export }]
let snapshots = new Map(); // tag → snapshot
let gameData = loadNamesCache(); // { version, fetchedAt, attemptedAt, names, thWeaponMax } hoặc null
let namesLoading = false;
let view = loadView();
let nextChangeAt = Infinity; // mốc gần nhất làm đổi nội dung: tới mốc này thì vẽ lại toàn bộ
let renderedDay = '';
let menuTag = null; // acc đang mở menu ⋯
let editing = null; // { tag, value } khi đang đổi tên
let deleteArmed = null; // { tag, timer } sau lần bấm Xoá đầu tiên
let syncing = false; // đang tải acc mặc định
let lastSyncAt = 0;
let syncText = ''; // dòng trạng thái đồng bộ ở chân trang

// ---------- Tiện ích DOM (chỉ dùng textContent, không dùng innerHTML) ----------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, onClick, className) {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

// Chữ đếm ngược; tick() cập nhật mỗi giây dựa vào data-at.
function countdown(at, now) {
  const node = el('span', 'left', formatDuration(at - now));
  node.dataset.at = String(at);
  return node;
}

// Tô dòng theo mức gần của mốc (spec mục 11.1): class 'near' hoặc 'soon' trên .row.
function markUrgency(row, msLeft) {
  const level = urgency(msLeft);
  row.classList.toggle('near', level === 'near');
  row.classList.toggle('soon', level === 'soon');
}

function slotTag(item) {
  if (item.slot === null) return 'Khác';
  return SLOT_TAGS[item.slot] ?? null;
}

// sectionTitle: tiêu đề nhóm chứa mục trên thẻ acc. Nhãn trùng tiêu đề đó thì bỏ.
function itemName(item, sectionTitle = null) {
  const node = el('span', 'name', itemTitle(gameData, item) + (item.helperId !== null ? ' ⚡' : ''));
  const tag = slotTag(item);
  if (tag && tag !== sectionTitle) node.append(el('span', 'tag', tag));
  return node;
}

const helperNames = (ids) => ids.map((id) => nameOf(gameData, id)).join(', ');

function attentionText(entry) {
  switch (entry.kind) {
    case 'done': return `${itemTitle(gameData, entry.item)} đã xong`;
    case 'free': return `${entry.count} thợ rảnh`;
    case 'idle': return IDLE_TEXT[entry.slot];
    case 'helper-unassigned': return `${nameOf(gameData, entry.helperId)} chưa giao việc`;
    case 'helper-turn': return `${helperNames(entry.helperIds)} có lượt mới`;
    case 'clocktower': return 'Clock Tower sẵn sàng';
    default: return '';
  }
}

// Làng của một mục "Cần làm ngay". Trợ thủ chỉ có ở làng chính, Clock Tower chỉ có ở làng thợ xây.
function attentionBase(entry) {
  if (entry.kind === 'done') return entry.item.base;
  if (entry.kind === 'clocktower' || entry.slot === 'bbBuilder' || entry.slot === 'starLab') return 'builder';
  return 'home';
}

// Một dòng "<tên làng>: a · b · c". Phần tử là chuỗi hoặc node.
function villageLine(title, parts) {
  const line = el('span', 'village');
  line.append(el('span', 'base', `${title}:`));
  parts.forEach((part, index) => line.append(index === 0 ? ' ' : ' · ', part));
  return line;
}

const builderTag = () => el('span', 'tag', BASE_TITLE.builder);

// ---------- Vẽ ----------

function rebuildSnapshots() {
  snapshots = new Map(accounts.map((account) => [account.tag, buildSnapshot(account.export)]));
}

function render() {
  const now = Date.now();
  // Thẻ đang đổi tên bị vẽ lại giữa chừng: chỉ trả focus cho ô nhập mới nếu ô cũ đang được focus.
  const renameFocused = document.activeElement?.closest('.rename') != null;
  renderedDay = dayKey(now);
  const hasAccounts = accounts.length > 0;
  // Lần đầu mở trên máy mới: đang tải acc mặc định thì chưa hiện hướng dẫn "Chưa có acc nào".
  $('empty').hidden = hasAccounts || syncing;
  $('timeline-view').hidden = !hasAccounts || view !== 'timeline';
  $('accounts-view').hidden = !hasAccounts || view !== 'accounts';
  for (const node of document.querySelectorAll('[data-view]')) {
    node.setAttribute('aria-pressed', String(node.dataset.view === view));
  }
  if (hasAccounts && view === 'timeline') renderTimeline(now);
  if (hasAccounts && view === 'accounts') renderAccounts(now);
  renderFooter(now);
  nextChangeAt = findNextChange(now);
  if (renameFocused) focusRenameInput({ preventScroll: true });
}

// Mốc gần nhất (sau now) làm đổi nội dung ngoài chữ đếm ngược, xét mọi acc.
function findNextChange(now) {
  let next = Infinity;
  for (const snapshot of snapshots.values()) {
    const candidates = [
      ...upcoming(snapshot, now).map((event) => event.at),
      ...snapshot.helpers.map((helper) => helper.readyAt),
      snapshot.exportedAt + STALE_MS,
    ];
    for (const at of candidates) {
      if (at !== null && at > now && at < next) next = at;
    }
  }
  return next;
}

function renderTimeline(now) {
  const list = $('attention-list');
  list.replaceChildren();
  for (const account of accounts) {
    const entries = attention(snapshots.get(account.tag), now);
    if (entries.length === 0) continue;
    const row = el('li');
    row.append(el('span', 'acc', account.name));
    for (const [base, title] of BASES) {
      const texts = entries.filter((entry) => attentionBase(entry) === base).map(attentionText);
      if (texts.length > 0) row.append(villageLine(title, texts));
    }
    list.append(row);
  }
  $('attention').hidden = list.childElementCount === 0;

  const events = accounts
    .flatMap((account) => upcoming(snapshots.get(account.tag), now).map((event) => ({ ...event, account })))
    .sort((a, b) => a.at - b.at);
  const timeline = $('timeline');
  timeline.replaceChildren();
  if (events.length === 0) {
    timeline.append(el('p', 'muted', 'Không còn mục nào đang chạy. Bắt đầu nâng cấp mới trong game rồi nhập lại JSON.'));
    return;
  }
  let day = null;
  let rows = null;
  for (const event of events) {
    if (dayKey(event.at) !== day) {
      day = dayKey(event.at);
      rows = el('ul', 'rows');
      timeline.append(el('h2', null, dayLabel(event.at, now)), rows);
    }
    rows.append(timelineRow(event, now));
  }
}

function timelineRow(event, now) {
  const row = el('li', 'row');
  const estimated = event.kind === 'item' && event.item.estimated;
  const what = el('span', 'what');
  if (event.kind === 'item') what.append(itemName(event.item));
  else if (event.kind === 'helper-turn') what.append(el('span', 'name', `Trợ thủ có lượt mới (${helperNames(event.helperIds)})`));
  else what.append(el('span', 'name', 'Clock Tower sẵn sàng'), builderTag());
  what.append(el('span', 'acc', event.account.name));
  row.append(el('span', 'time', (estimated ? '~' : '') + formatClock(event.at)), what, countdown(event.at, now));
  markUrgency(row, event.at - now);
  return row;
}

function renderAccounts(now) {
  $('accounts-view').replaceChildren(
    ...accounts.map((account) => accountCard(account, snapshots.get(account.tag), now)),
  );
}

function accountCard(account, snapshot, now) {
  const card = el('article', 'card');
  card.append(cardHead(account, snapshot, now), slotsLine(snapshot, now));
  for (const [base, title] of BASES) {
    // Xếp theo giờ xong nên mục đã xong tự đứng đầu.
    const items = snapshot.items.filter((item) => item.base === base).sort((a, b) => a.endAt - b.endAt);
    if (items.length === 0) continue;
    const rows = el('ul', 'rows');
    for (const item of items) rows.append(cardRow(item, title, now));
    card.append(el('h3', null, title), rows);
  }
  const helpers = helperBlock(snapshot, now);
  if (helpers) card.append(helpers);
  if (snapshot.clockTowerReadyAt !== null) {
    const ready = snapshot.clockTowerReadyAt <= now;
    const line = el('p', ready ? 'line hl' : 'line', ready
      ? 'Clock Tower sẵn sàng'
      : `Clock Tower sẵn sàng lúc ${formatDateTime(snapshot.clockTowerReadyAt, now)}`);
    line.append(builderTag());
    card.append(line);
  }
  return card;
}

function cardRow(item, sectionTitle, now) {
  const row = el('li', 'row');
  const name = itemName(item, sectionTitle);
  if (item.endAt <= now) {
    name.prepend(el('span', 'done', '✓ '));
    row.append(name, el('span', 'left done', 'đã xong'), el('span', 'when'));
  } else {
    const when = (item.estimated ? '~' : '') + formatDateTime(item.endAt, now);
    row.append(name, countdown(item.endAt, now), el('span', 'when', when));
    markUrgency(row, item.endAt - now);
  }
  return row;
}

function cardHead(account, snapshot, now) {
  const head = el('div', 'card-head');
  if (editing?.tag === account.tag) {
    head.append(renameForm(account));
    return head;
  }
  const title = el('div', 'card-title');
  title.append(el('strong', null, account.name));
  if (account.name !== account.tag) title.append(el('span', 'muted', ` ${account.tag}`));
  const levels = [
    snapshot.townHall !== null ? `TH${snapshot.townHall}` : null,
    snapshot.builderHall !== null ? `BH${snapshot.builderHall}` : null,
  ].filter(Boolean);
  if (account.url) levels.push('jstash'); // acc mặc định, tự cập nhật từ link trong accounts.json
  const meta = el('span', 'meta', levels.length > 0 ? `${levels.join(' · ')} · ` : '');
  const age = el('span', now - snapshot.exportedAt >= STALE_MS ? 'stale' : null, `cập nhật ${formatAge(now - snapshot.exportedAt)}`);
  age.dataset.since = String(snapshot.exportedAt);
  meta.append(age);
  title.append(meta);
  head.append(title, cardMenu(account));
  return head;
}

function cardMenu(account) {
  const menu = el('div', 'menu');
  if (menuTag !== account.tag) {
    const toggle = button('⋯', () => {
      menuTag = account.tag;
      disarmDelete();
      render();
    });
    toggle.setAttribute('aria-label', `Tuỳ chọn cho ${account.name}`);
    menu.append(toggle);
    return menu;
  }
  const armed = deleteArmed?.tag === account.tag;
  menu.append(button('Đổi tên', () => {
    menuTag = null;
    disarmDelete();
    editing = { tag: account.tag, value: account.name };
    render();
    focusRenameInput(); // focus ngay trong lúc xử lý cú chạm, để iPhone bật bàn phím
  }));
  // Acc mặc định cũng xoá được: lần đồng bộ sau nó được tải lại bản mới nhất (dùng như nút làm mới khi
  // dữ liệu lưu bị hỏng); acc đã bỏ khỏi accounts.json thì xoá hẳn.
  menu.append(button(armed ? 'Bấm lần nữa để xoá' : 'Xoá', () => onDelete(account.tag), armed ? 'danger' : null));
  menu.append(button('Đóng', () => {
    menuTag = null;
    disarmDelete();
    render();
  }));
  return menu;
}

function disarmDelete() {
  if (deleteArmed) clearTimeout(deleteArmed.timer);
  deleteArmed = null;
}

// Xoá cần bấm 2 lần trong 3 giây, để tránh lỡ tay.
function onDelete(tag) {
  if (deleteArmed?.tag === tag) {
    // Cú chạm đúp: lần chạm thứ hai rơi đúng vào nút vừa đổi thành "Bấm lần nữa để xoá". Bỏ qua, chưa xoá.
    if (Date.now() - deleteArmed.armedAt < DOUBLE_TAP_GUARD_MS) return;
    disarmDelete();
    menuTag = null;
    accounts = deleteAccount(tag);
    rebuildSnapshots();
    render();
    return;
  }
  disarmDelete();
  deleteArmed = {
    tag,
    armedAt: Date.now(),
    timer: setTimeout(() => {
      deleteArmed = null;
      render();
    }, DELETE_CONFIRM_MS),
  };
  render();
}

function renameForm(account) {
  const form = el('form', 'rename');
  const input = el('input');
  input.type = 'text';
  input.maxLength = MAX_NAME_LENGTH;
  input.value = editing.value;
  input.autocomplete = 'off';
  input.setAttribute('aria-label', `Tên mới cho ${account.tag}`);
  input.addEventListener('input', () => {
    editing.value = input.value; // giữ chữ đang gõ nếu thẻ bị vẽ lại
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    editing = null;
    render();
  });
  const save = el('button', 'primary', 'Lưu');
  save.type = 'submit';
  form.append(input, save, button('Huỷ', () => {
    editing = null;
    render();
  }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    accounts = renameAccount(account.tag, input.value);
    rebuildSnapshots(); // danh sách đọc lại từ storage có thể có acc do tab khác vừa nhập
    editing = null;
    render();
  });
  return form;
}

// Focus ô đổi tên (nếu đang hiện) và đặt con trỏ ở cuối chữ.
function focusRenameInput(options) {
  const input = document.querySelector('.rename input');
  if (!input) return;
  input.focus(options);
  input.setSelectionRange(input.value.length, input.value.length);
}

// Chỗ trống của từng làng, mỗi làng một dòng. Chỗ đang trống được tô nổi bật.
function slotsLine(snapshot, now) {
  const slots = slotStatus(snapshot, now);
  const part = (text, free) => el('span', free ? 'free' : null, text);
  const builderPart = (slot) => part(`Thợ ${slot.free}/${slot.total} rảnh`, slot.free > 0);
  const busyPart = (label, slot) => part(`${label} ${slot.busy ? 'bận' : 'trống'}`, !slot.busy);
  const home = [builderPart(slots.builders), busyPart('Lab', slots.lab)];
  if (slots.pet) home.push(busyPart('Pet', slots.pet));
  const builder = [];
  if (slots.bbBuilders) builder.push(builderPart(slots.bbBuilders));
  if (slots.starLab) builder.push(busyPart('Star Lab', slots.starLab));
  const block = el('p', 'slots');
  block.append(villageLine(BASE_TITLE.home, home));
  if (builder.length > 0) block.append(villageLine(BASE_TITLE.builder, builder));
  return block;
}

function helperBlock(snapshot, now) {
  const { helpers } = snapshot;
  if (helpers.length === 0) return null;
  const firstReady = helpers[0].readyAt;
  const shared = firstReady !== null && helpers.every((helper) => helper.readyAt === firstReady) ? firstReady : null;
  const block = el('div', 'helpers');
  block.append(el('h3', null, shared !== null && shared > now
    ? `Trợ thủ · lượt mới ${formatDateTime(shared, now)}`
    : 'Trợ thủ'));
  const rows = el('ul', 'rows');
  for (const helper of helpers) {
    const row = el('li', null, `${nameOf(gameData, helper.id)} lv${helper.level}`);
    if (helper.id === BUILDER_APPRENTICE || helper.id === LAB_ASSISTANT) {
      const item = assignedItem(snapshot, helper, now);
      if (item) row.append(` → ${itemTitle(gameData, item)}`);
      else row.append(' · ', el('span', 'hl', 'chưa giao việc'));
    } else if (helper.readyAt === null || helper.readyAt <= now) {
      row.append(' · ', el('span', 'hl', 'có lượt mới'));
    }
    if (shared === null && helper.readyAt !== null && helper.readyAt > now) {
      row.append(` · lượt mới ${formatDateTime(helper.readyAt, now)}`);
    }
    rows.append(row);
  }
  block.append(rows);
  return block;
}

function renderFooter(now) {
  let text = 'Chưa tải được tên mục, sẽ thử lại.';
  if (gameData?.fetchedAt) text = `Tên mục: clash-of-clans-data (MIT), cập nhật ${formatDateTime(gameData.fetchedAt, now)}.`;
  else if (namesLoading) text = 'Đang tải tên mục…';
  $('names-status').textContent = text;
  $('sync-status').textContent = syncText;
}

// ---------- Đồng hồ ----------

function tick() {
  const now = Date.now();
  if (now >= nextChangeAt || dayKey(now) !== renderedDay) {
    render();
    return;
  }
  for (const node of document.querySelectorAll('[data-at]')) {
    const left = Number(node.dataset.at) - now;
    node.textContent = formatDuration(left);
    // Chữ đếm ngược chỉ nằm trong .row (timelineRow, cardRow).
    markUrgency(node.closest('.row'), left);
  }
  for (const node of document.querySelectorAll('[data-since]')) {
    node.textContent = `cập nhật ${formatAge(now - Number(node.dataset.since))}`;
  }
}

// ---------- Bảng tên ----------

function hasUnknownIds() {
  const names = gameData?.names ?? {};
  const known = (id) => Object.hasOwn(names, id);
  for (const snapshot of snapshots.values()) {
    if (snapshot.items.some((item) => !known(item.id) || (item.parentId !== null && !known(item.parentId)))) return true;
    if (snapshot.helpers.some((helper) => !known(helper.id))) return true;
  }
  return false;
}

async function refreshNames() {
  namesLoading = true;
  renderFooter(Date.now());
  const fresh = await refreshGameData({ now: Date.now(), hasUnknownIds: hasUnknownIds() });
  namesLoading = false;
  if (fresh) {
    gameData = fresh;
    render();
  } else {
    renderFooter(Date.now());
  }
}

// ---------- Acc mặc định (accounts.json) ----------

// Tải bản export mới nhất của các acc mặc định rồi lưu như acc thường. Bản mới hơn mới được thay.
async function syncRemote() {
  if (syncing || Date.now() - lastSyncAt < SYNC_INTERVAL_MS) return;
  syncing = true;
  if (accounts.length === 0) {
    syncText = 'Đang tải acc mặc định…';
    render();
  }
  let results;
  try {
    results = await fetchRemoteAccounts();
  } finally {
    syncing = false;
    lastSyncAt = Date.now();
  }
  if (results.length === 0) {
    syncText = '';
    finishSync();
    return;
  }
  // So với danh sách đang hiện (không phải storage): nếu tab khác đã ghi bản mới vào storage thì
  // importExport trả 'updated' và tab này đọc lại, vẽ lại.
  const { remove, save, failed } = planSync(accounts, results);
  for (const { tag, url } of remove) deleteAccount(tag, url);
  let changed = remove.length > 0;
  for (const { value, name, url } of save) {
    const { status } = importExport(value, { name, url });
    if (status === 'added' || status === 'updated') changed = true;
    if (status === 'storage-error') failed.push({ name, error: status });
  }
  syncText = failed.length > 0
    ? `Chưa cập nhật được acc mặc định: ${failed.map(({ name, error }) => `${name} (${SYNC_ERRORS[error]})`).join(', ')}.`
    : `Đã kiểm tra dữ liệu mới của acc mặc định lúc ${formatClock(lastSyncAt)}.`;
  if (changed) {
    accounts = loadAccounts();
    rebuildSnapshots();
    render();
    refreshNames();
  } else {
    finishSync();
  }
}

// Đồng bộ xong mà không có gì đổi: chỉ vẽ lại chân trang, trừ khi chưa có acc nào (cần hiện lại khung
// "Chưa có acc nào" đã ẩn trong lúc tải). Vẽ lại cả trang không cần thiết sẽ làm nhảy con trỏ ô đổi tên.
function finishSync() {
  if (accounts.length === 0) render();
  else renderFooter(Date.now());
}

// ---------- Nhập JSON ----------

const dialog = $('import-dialog');
const importText = $('import-text');
const importError = $('import-error');
const pasteButton = $('paste-clipboard');

// Hiện lỗi dưới ô dán. invalid = true khi lỗi nằm ở nội dung đã dán, để trình đọc màn hình biết ô đang sai.
function showImportError(message, invalid = false) {
  importError.textContent = message;
  if (invalid) importText.setAttribute('aria-invalid', 'true');
  else importText.removeAttribute('aria-invalid');
}

function openImport() {
  importText.value = '';
  showImportError('');
  dialog.showModal();
  if (!pasteButton.autofocus) importText.focus();
}

$('open-import').addEventListener('click', openImport);
$('empty-import').addEventListener('click', openImport);
$('cancel-import').addEventListener('click', () => dialog.close());

importText.addEventListener('input', () => importText.removeAttribute('aria-invalid'));

if (navigator.clipboard?.readText) {
  pasteButton.hidden = false;
  // Màn cảm ứng: focus nút Dán khi mở hộp thoại, để bàn phím không bật lên che các nút.
  pasteButton.autofocus = matchMedia('(pointer: coarse)').matches;
  pasteButton.addEventListener('click', async () => {
    try {
      importText.value = await navigator.clipboard.readText();
      showImportError('');
    } catch {
      showImportError('Không đọc được clipboard, hãy dán thủ công.');
    }
  });
}

$('import-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const parsed = readExport(importText.value);
  if (!parsed.ok) {
    showImportError(IMPORT_ERRORS[parsed.error], true);
    return;
  }
  const result = importExport(parsed.value);
  if (result.status === 'older') {
    const stored = result.accounts.find((account) => account.tag === parsed.value.tag);
    const storedAt = formatDateTime(stored.export.timestamp * 1000, Date.now());
    showImportError(`Bản này cũ hơn bản đang lưu của ${stored.name} (bản đang lưu export lúc ${storedAt}). Giữ nguyên bản đang lưu.`, true);
    return;
  }
  if (result.status === 'storage-error') {
    showImportError(IMPORT_ERRORS['storage-error']);
    return;
  }
  accounts = result.accounts;
  rebuildSnapshots();
  dialog.close();
  render();
  refreshNames();
});

// ---------- Chế độ xem ----------

for (const node of document.querySelectorAll('[data-view]')) {
  node.addEventListener('click', () => {
    view = node.dataset.view;
    saveView(view);
    render();
  });
}

// ---------- Khởi động ----------

// Mở lại trang hoặc app từ nền (hay gặp với app trên màn hình chính iPhone): cập nhật đồng hồ và kiểm tra
// lại bảng tên. refreshGameData tự giới hạn số lần nên không tốn request khi không cần.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  tick();
  refreshNames();
  syncRemote();
});

rebuildSnapshots();
render();
setInterval(tick, TICK_MS);
refreshNames();
syncRemote();

// ---------- Service worker ----------

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.warn('Không đăng ký được service worker:', error);
  });
}
