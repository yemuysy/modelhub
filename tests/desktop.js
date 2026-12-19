(() => {
  const zh = location.hash.startsWith('#zh'),
    detail = location.hash.endsWith('detail'),
    language = zh ? 'zh-CN' : 'en';
  localStorage.setItem('language', language);
  const list = {
    ready: true,
    gpu: 'RTX 5060 Ti, 16311, 14320',
    items: ['Qwen3-4B-Q4_K_M', 'Qwen3-8B-Q4_K_M', 'Qwen3-0.6B-Q8_0'].map((name, id) => ({
      id,
      name: name + '.gguf',
      path: 'D:/Models/' + name + '.gguf',
      size: [2497280256, 5024247808, 645423104][id],
      valid: true,
      preset: id === 0,
      current: id === 0,
    })),
  };
  const result = {
    first: 2639,
    elapsed: 3862,
    rate: 40.3,
    answer: zh
      ? '大气分子对短波长的蓝光散射更强，所以天空看起来是蓝色的。'
      : 'Air molecules scatter shorter blue wavelengths more strongly, making the sky appear blue.',
  };
  let fail = false;
  const writes = [];
  window.__TAURI__ = {
    core: {
      invoke: async (cmd, { op, data }) => {
        if (fail) throw 'network';
        if (op === 'setLocal' || op === 'resetLocal') {
          const id = op === 'setLocal' ? data.id : 0;
          list.custom = op === 'setLocal';
          list.items.forEach((entry) => { entry.current = entry.id === id; });
          return null;
        }
        if (op === 'exportDocNest' || op === 'resetDocNest') {
          writes.push([op, data.path]);
          return null;
        }
        return op === 'list' ? list : result;
      },
    },
  };
  window.addEventListener('load', async () => {
    const el = (id) => document.getElementById(id);
    const wait = () => new Promise((res) => setTimeout(res, 40));
    const check = (yes, key) => {
      if (!yes) throw Error(key);
    };
    try {
      await wait();
      el('openSettings').click();
      check(el('prefsPanel').open,'settings');
      for (const x of [zh ? 'en' : 'zh-CN', language]) {
        el('lang').value = x;
        el('lang').dispatchEvent(new Event('change'));
        check(
          document.documentElement.lang === x && localStorage.getItem('language') === x,
          'lang',
        );
      }
      el('prefDevice').value='cpu';
      el('prefDevice').dispatchEvent(new Event('change'));
      check(el('runDevice').value==='cpu' && localStorage.getItem('testDevice')==='cpu','preference');
      el('prefDone').click();
      fail = true;
      document.querySelector('[data-key=list]').click();
      await wait();
      check(el('notice').classList.contains('error'), 'error');
      fail = false;
      document.querySelector('[data-key=list]').click();
      await wait();
      const key = (name) => document.querySelector('[data-key=' + name + ']');
      const click = async (name) => { key(name).click(); await wait(); };
      el('item1').click();
      await click('setLocal');
      check(list.items[1].current && key('resetLocal') && !writes.length, 'local preference');
      document.querySelector('summary').click();
      await click('use');
      check(el('modal').open && document.activeElement === key('cancel'), 'safe focus');
      check(el('form').textContent.includes(list.items[1].path), 'confirm path');
      await click('cancel');
      check(!writes.length && !el('modal').open, 'cancel sharing');
      await click('use');
      await click('ok');
      check(writes.length === 1 && writes[0][0] === 'exportDocNest' &&
        writes[0][1] === list.items[1].path && list.items[1].current, 'explicit export');
      document.querySelector('summary').click();
      await click('reset');
      await click('ok');
      check(writes.length === 2 && writes[1][0] === 'resetDocNest' && list.items[1].current,
        'independent reset');
      await click('resetLocal');
      check(!list.custom && writes.length === 2, 'local reset');
      list.ready = false;
      await click('list');
      check(el('view').textContent.includes('llama-completion') && key('verify'), 'no engine');
      list.ready = true;
      await click('list');
      el('item0').click();
      if (detail) {
        document.querySelector('[data-key=test]').click();
        await wait();
        check(el('view').textContent.includes('40.3'), 'result');
      }
      check(
        !document.body.innerText.includes('undefined') && document.body.scrollWidth <= innerWidth &&
          el('view').scrollWidth <= el('view').clientWidth && el('bar').scrollWidth <= el('bar').clientWidth,
        'layout',
      );
      document.body.dataset.qa = 'pass';
    } catch (e) {
      document.body.dataset.qa = e.message;
    }
  });
})();
