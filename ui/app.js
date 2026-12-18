'use strict';
const $ = (id) => document.getElementById(id);
let lang =
  localStorage.getItem('language') || (navigator.language.startsWith('zh') ? 'zh-CN' : 'en');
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
  $('lang').disabled = true;
  toolbar();
  if (canStop) $('bar').append(btn('cancel', () => rpc('cancel')));
  try {
    const msg = await fn();
    notify(msg || '');
  } catch (e) {
    notify(messages[e] ? e : 'failed', true);
  } finally {
    busy = false;
    $('view').inert = false;
    $('nav').inert = false;
    $('lang').disabled = false;
    render();
  }
}
function update(list) {
  if (!list) return;
  const initial = rows.length === 0;
  extra = list.items ? list : {};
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
  $('lang').value = lang;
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
$('lang').onchange = () => {
  lang = $('lang').value;
  localStorage.setItem('language', lang);
  notify('');
  render();
};
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'f' && !$('modal').open) {
    e.preventDefault();
    $('search').focus();
  }
});

const size = (n) => (n / 1073741824).toFixed(2) + ' GiB';
const subtitle = (r) => (r.current ? t('preferred') + ' · ' : '') + (r.valid ? size(r.size) : t('badModel'));
const removed = () => {};
const addOptions = () => ({});
let promptText = '',
  mode = 'auto';
const tools = () => [
  btn('download', async () => {
    if (await ask('download', 'downloadAsk'))
      task(async () => {
        update(await rpc('download'));
        change(rows.length - 1);
      }, true);
  }),
];
function detail(r) {
  const gpu =
    extra.gpu
      ?.split('\n')
      .map((x) => {
        const [name, total, free] = x.split(', ');
        return name + ' · ' + total + ' / ' + free + ' MiB';
      })
      .join('\n') || t('noGPU');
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
      row(t('gpu'), gpu),
      ...(details?.sha ? [row(details.known ? t('known') : 'SHA-256', details.sha)] : []),
    );
  } else section('', row(t('gpu'), gpu));
  if (!extra.ready) $('view').append(make('p', t('engine'), 'meta'));
  if (r?.valid) {
    $('view').append(make('h2', t('prompt')));
    const field = make('textarea');
    field.rows = 2;
    field.maxLength = 2000;
    field.value = promptText;
    field.placeholder = t('defaultPrompt');
    field.oninput = () => (promptText = field.value);
    field.setAttribute('aria-label', t('prompt'));
    $('view').append(field);
    const select = make('select');
    select.setAttribute('aria-label', t('auto'));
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

;(()=>{
 if(!window.__TAURI__?.core?.invoke)return;
 const messages={
 label:['版本与更新','Version & updates'],current:['当前版本','Current version'],latest:['最新稳定版','Latest stable release'],check:['检查更新','Check for updates'],open:['下载并校验','Download & verify'],rollback:['回退上版','Restore previous'],close:['关闭','Close'],checking:['正在访问 GitHub…','Contacting GitHub…'],error:['无法检查或启动更新，请检查网络或访问发布页。','Unable to check or start the update. Check your connection or visit Releases.'],none:['已是最新版本','Up to date'],manual:['仅在点击检查时连接 GitHub。可复制下方地址查看完整安装包。','Only contacts GitHub on request. Copy the URL below for full packages.'],tip:['Windows 便携版只更换主程序，请先完成正在进行的任务。在新窗口中核对路径，退出本程序后输入 YES 确认。其他依赖变化请下载完整包。','The Windows portable updater replaces only the executable. Finish active tasks, check the path in the new window, quit the app and type YES. Use the full package for dependency changes.'],confirm:['继续打开版本管理窗口？','Open the version manager?'],started:['请在版本管理窗口继续。','Continue in the version manager window.']};
 const zh=()=>document.documentElement.lang.startsWith('zh');
 const vt=k=>messages[k][zh()?0:1];
 const make=(tag,txt)=>{let e=document.createElement(tag);e.textContent=txt||'';return e};
 const btn=(key,f)=>{let e=make('button',vt(key));e.type='button';e.onclick=f;return e};
 const invoke=window.__TAURI__.core.invoke;
 const entry=btn('label',open);
 entry.id='versionButton';
 const foot=document.querySelector('aside footer, aside .bottom');
 if(!foot)return;
 foot.append(entry);
 new MutationObserver(()=>entry.textContent=vt('label')).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 async function open(){
 const dlg=make('dialog');dlg.id='releaseWindow';dlg.setAttribute('aria-label',vt('label'));
 const text=make('p',vt('manual')),result=make('p'),actions=make('div'),close=btn('close',()=>dlg.close());
 result.setAttribute('role','status');dlg.append(make('h2',vt('label')),text,result,actions,close);document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.showModal();
 try{
 const meta=await invoke('release_info',{check:false});
 const url=make('code','https://github.com/'+meta.repo+'/releases');
 text.before(make('p',vt('current')+'  '+meta.version));text.after(url);
 async function run(rollback,version){
 if(!confirm(vt('confirm')+'\n'+vt('tip')))return;
 try{await invoke('release_task',{rollback,zh:zh(),version});result.textContent=vt('started');actions.replaceChildren()}catch{result.textContent=vt('error')}
 }
 const check=btn('check',async()=>{
 result.textContent=vt('checking');check.disabled=true;
 try{
 let v=await invoke('release_info',{check:true});
 result.textContent=(v.newer?vt('latest'):vt('none'))+'  '+v.latest+(meta.windows&&v.bytes?' · '+(v.bytes/1048576).toFixed(1)+' MiB':'')+'\n'+v.notes;
 if(v.newer&&meta.windows&&v.bytes){actions.prepend(btn('open',()=>run(false,v.latest)));check.remove()}
 }catch{result.textContent=vt('error')}finally{check.disabled=false}
 });
 actions.append(check);
 if(meta.windows){result.before(make('p',vt('tip')));actions.append(btn('rollback',()=>run(true,'')))}
 }catch{result.textContent=vt('error')}
 }
})();
