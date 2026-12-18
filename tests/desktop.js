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
  window.__TAURI__ = {
    core: {
      invoke: async (cmd, { op }) => {
        if (fail) throw 'network';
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
      for (const x of [zh ? 'en' : 'zh-CN', language]) {
        el('lang').value = x;
        el('lang').dispatchEvent(new Event('change'));
        check(
          document.documentElement.lang === x && localStorage.getItem('language') === x,
          'lang',
        );
      }
      fail = true;
      document.querySelector('[data-key=list]').click();
      await wait();
      check(el('notice').classList.contains('error'), 'error');
      fail = false;
      document.querySelector('[data-key=list]').click();
      await wait();
      if (detail && document.title === 'ProjectHub') el('item1').click();
      if (detail || document.title === 'ProjectHub') {
        document.querySelector('[data-key=test]').click();
        await wait();
        check(el('view').textContent.includes('40.3'), 'result');
      }
      check(
        !document.body.innerText.includes('undefined') && document.body.scrollWidth <= innerWidth,
        'layout',
      );
      document.body.dataset.qa = 'pass';
    } catch (e) {
      document.body.dataset.qa = e.message;
    }
  });
})();
