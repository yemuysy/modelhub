'use strict';
const $ = (id) => document.getElementById(id);
let lang = document.documentElement.lang;
let canCancel = false, statusKey = '', probeId = 0, gpuValue = null;
const t = (k) => messages[k]?.[lang === 'en' ? 1 : 0] || k;
const rpc = (op, data = {}) => window.__TAURI__.core.invoke('call', { op, data });
let rows = [],
  selected = 0,
  busy = false,
  extra = {},
  details = null;
const active = () => rows[selected];
function make(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function btn(key, fn, cls) {
  const e = make('button', t(key), cls);
  e.type = 'button';
  e.onclick = fn;
  e.dataset.key = key;
  return e;
}
function notify(key, bad = false) {
  statusKey = key;
  $('notice').textContent = t(key);
  $('notice').className = bad ? 'error' : '';
}
function ask(title, text, fields = [], target = null) {
  const modal = $('modal');
  $('question').textContent = t(title);
  $('form').replaceChildren(make('p', t(text)));
  if (target) $('form').append(make('code', target));
  const values = {};
  for (const [key, opts] of fields) {
    const label = make('label', t(key)),
      select = make('select');
    for (const opt of opts) select.add(new Option(t(opt), opt));
    values[key] = select;
    label.append(select);
    $('form').append(label);
  }
  return new Promise((resolve) => {
    const finish = (approved) => {
      modal.close();
      resolve(approved
        ? Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.value]))
        : null);
    };
    $('choices').replaceChildren(
      btn('cancel', () => finish(false)),
      btn('ok', () => finish(true), 'primary'),
    );
    modal.oncancel = () => resolve(null);
    modal.showModal();
    $('choices').firstElementChild.focus();
  });
}
async function task(fn, canStop = false) {
  if (busy) return;
  busy = true;
  notify('working');
  $('view').inert = true;
  $('nav').inert = true;
  canCancel = canStop;
  toolbar();

  try {
    const msg = await fn();
    notify(msg || '');
  } catch (e) {
    notify(messages[e] ? e : 'failed', true);
  } finally {
    busy = false;
    $('view').inert = false;
    $('nav').inert = false;
    canCancel = false;
    render();
  }
}
function update(list) {
  if (!list) return;
  const initial = rows.length === 0;
  extra = list.items ? list : {};
  const id = ++probeId;
  gpuValue = list.gpu ?? null;
  if (gpuValue === null) {
    const setGpu = (value) => {
      if (id !== probeId) return;
      gpuValue = typeof value === 'string' ? value : '';
      if ($('gpuValue')) $('gpuValue').textContent = gpuText();
    };
    rpc('gpu').then(setGpu, () => setGpu(''));
  }
  rows = list.items || list;
  const preferred = initial ? rows.findIndex((m) => m.current) : -1;
  selected = preferred >= 0 ? preferred : Math.min(selected, Math.max(0, rows.length - 1));
}
async function refresh() {
  update(await rpc('list'));
}
function reload() {
  return task(async () => {
    details = null;
    await refresh();
  });
}
function change(i) {
  selected = i;
  details = null;
  notify('');
  render();
  $('view').scrollTop = 0;
  $('nav')
    .children.namedItem('item' + i)
    ?.focus();
}
function nav() {
  const n = $('nav');
  n.replaceChildren();
  rows.forEach((r, i) => {
    if (
      ![r.name, r.path, r.source, r.branch]
        .join(' ')
        .toLowerCase()
        .includes($('search').value.toLowerCase())
    )
      return;
    const b = btn('', () => change(i));
    b.id = 'item' + i;
    b.setAttribute('aria-current', String(i === selected));
    b.title = r.name;
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', 'M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22');
    icon.append(path);
    const text = make('span');
    text.append(make('b', r.name), make('small', subtitle(r)));
    b.append(icon, text);
    n.append(b);
  });
  if (!n.children.length) n.append(make('p', t(rows.length ? 'nothing' : 'none'), 'meta'));
}
function toolbar() {
  const bar = $('bar');
  bar.replaceChildren(btn('list', reload), ...tools(), btn('add', add, 'primary'));
  for (const el of bar.children) el.disabled = busy;
  if (busy && canCancel) bar.append(btn('cancel', () => rpc('cancel')));
}
async function add() {
  const data = await addOptions();
  if (!data) return;
  task(async () => {
    const list = await rpc('add', data);
    if (list) {
      update(list);
      $('search').value = '';
      change(Math.max(0, rows.length - 1));
    }
  });
}
const send = (op, data = {}) => rpc(op, { id: selected, path: active()?.path, ...data });
const simple = (key) => btn(key, () => task(() => send(key)));
function section(title, ...items) {
  const box = make('div', null, 'group');
  box.append(...items);
  if (title) $('view').append(make('h2', t(title)));
  $('view').append(box);
}
function row(a, b, cls) {
  const e = make('div', null, 'row');
  e.append(make('span', a, b != null ? 'dim' : ''));
  if (b != null) e.append(make('span', b, cls));
  return e;
}
function actions(...buttons) {
  const div = make('div', null, 'actions');
  div.append(...buttons);
  $('view').append(div);
}
function render() {
  document.documentElement.lang = lang;

  $('title').textContent = t('title');
  $('subtitle').textContent = t('subtitle');
  $('search').placeholder = t('search');
  $('search').setAttribute('aria-label', t('search'));
  $('listTitle').textContent = t('library') + '   ·   ' + rows.length;
  nav();
  toolbar();
  const r = active(),
    v = $('view');
  v.replaceChildren(
    make('h1', r ? r.name : t('subtitle')),
    make('p', r ? r.path || r.source : t('empty'), 'dim'),
  );
  detail(r);
  if (r && !r.preset)
    actions(
      btn(
        'forget',
        async () => {
          if (await ask('forget', 'forgetAsk'))
            task(async () => {
              await send('forget');
              removed();
              details = null;
              await refresh();
            });
        },
        'danger',
      ),
    );
}
$('search').oninput = nav;
window.applyPrefs = (changed) => {
  const scroll = [$('nav').scrollTop, $('view').scrollTop];
  const field = $('view').querySelector('textarea');
  const caret = field && [field.selectionStart,field.selectionEnd,field.scrollTop];
  const expanded = $('view').querySelector('details')?.open;
  lang = document.documentElement.lang;
  if (changed === 'testDevice') mode = $('prefDevice').value;
  render();
  const replacement = $('view').querySelector('textarea');
  if (replacement && caret) {
    replacement.setSelectionRange(caret[0],caret[1]);
    replacement.scrollTop = caret[2];
  }
  if (expanded) $('view').querySelector('details').open=true;
  $('notice').textContent = t(statusKey);
  $('nav').scrollTop=scroll[0];
  $('view').scrollTop=scroll[1];
};
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'f' && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    $('search').focus();
  }
});

const size = (n) => (n / 1073741824).toFixed(2) + ' GiB';
const subtitle = (r) => (r.current ? t('preferred') + ' · ' : '') + (r.valid ? size(r.size) : t('badModel'));
const removed = () => {};
const addOptions = () => ({});
let promptText = '',
  mode = $('prefDevice').value;
const tools = () => [
  btn('download', async () => {
    if (await ask('download', 'downloadAsk'))
      task(async () => {
        update(await rpc('download'));
        change(rows.length - 1);
      }, true);
  }),
];
function gpuText() {
  if (gpuValue === null) return t('gpuWait');
  if (!gpuValue) return t('noGPU');
  return gpuValue.split('\n').map(line => {
    const [name, total, free] = line.split(', ');
    return total && free ? name + ' · ' + total + ' / ' + free + ' MiB' : t('noGPU');
  }).join('\n');
}
function gpuRow() {
  const item = row(t('gpu'),gpuText());
  item.lastElementChild.id='gpuValue';
  return item;
}
function detail(r) {
  if (r) {
    actions(
      btn('verify', () =>
        task(async () => {
          details = await send('verify');
        }, true),
      ),
      ...(r.valid && !r.current ? [btn('setLocal', () => task(async () => {
        await send('setLocal');
        await refresh();
        return 'savedLocal';
      }))] : []),
      ...(extra.custom && r.current ? [btn('resetLocal', () => task(async () => {
        await rpc('resetLocal');
        await refresh();
        return 'savedLocal';
      }))] : []),
      simple('open'),
    );
    if (!r.valid) $('view').append(make('p', t('badModel'), 'danger'));
    section(
      '',
      row(t('size'), size(r.size) + (r.current ? '  ·  ' + t('preferred') : ''), 'accent'),
      row(t('memory'), '≈ ' + size(r.size + 1.5 * 1073741824)),
      gpuRow(),
      ...(details?.sha ? [row(details.known ? t('known') : 'SHA-256', details.sha)] : []),
    );
  } else section('', gpuRow());
  if (!extra.ready) $('view').append(make('p', t('engine'), 'meta'));
  if (r?.valid) {
    $('view').append(make('h2', t('prompt')));
    const field = make('textarea');
    field.id = 'promptText';
    field.rows = 2;
    field.maxLength = 2000;
    field.value = promptText;
    field.placeholder = t('defaultPrompt');
    field.oninput = () => (promptText = field.value);
    field.setAttribute('aria-label', t('prompt'));
    $('view').append(field);
    const select = make('select');
    select.id = 'runDevice';
    select.setAttribute('aria-label', t('defaultDevice'));
    for (const k of ['auto', 'cpu']) select.add(new Option(t(k), k));
    select.value = mode;
    select.onchange = () => (mode = select.value);
    actions(
      select,
      btn(
        'test',
        () =>
          task(async () => {
            details = null;
            details = await send('test', {
              cpu: mode === 'cpu',
              prompt: promptText || t('defaultPrompt'),
            });
          }, true),
        'primary',
      ),
    );
    if (details?.answer)
      section(
        '',
        row(details.answer),
        row(
          t('first') +
            ' ' +
            (details.first ?? '—') +
            ' ms    ·    ' +
            t('elapsed') +
            ' ' +
            details.elapsed +
            ' ms    ·    ' +
            t('rate') +
            ' ' +
            (details.rate ?? '—') +
            ' tok/s',
        ),
      );
  }
  const integration = make('details');
  integration.append(make('summary', t('integration')));
  const buttons = make('div', null, 'actions');
  if (r?.valid) buttons.append(btn('use', async () => {
    if (await ask('use', 'useAsk', [], r.path))
      task(async () => {
        await send('exportDocNest');
        return 'exported';
      });
  }));
  buttons.append(btn('reset', async () => {
    if (await ask('reset', 'resetAsk'))
      task(async () => {
        await rpc('resetDocNest');
        return 'resetDone';
      });
  }));
  integration.append(buttons);
  $('view').append(integration);
}

render();
reload();
