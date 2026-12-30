function parseScorePage(bytes) {
  const ranks = { s_plus: 'S+', s: 'S', a3: 'AAA', a2_plus: 'AA+', a2: 'AA',
    a1_plus: 'A+', a1: 'A', b_plus: 'B+', b: 'B', c: 'C', d: 'D', e: 'E' };
  const medals = { a: '金星', b: '銀星', c: '銀菱', d: '銀丸', e: '銅星', f: '銅菱', g: '銅丸',
    h: '黒星', i: '黒菱', j: '黒丸', k: '緑丸', l: '橙四葉' };
  const text = new TextDecoder().decode(bytes);
  const html = text.includes('�') ? new TextDecoder('shift_jis').decode(bytes) : text;
  const pageDoc = document.createElement('template');
  pageDoc.innerHTML = html;
  const tableRoot = pageDoc.content;
  const tables = tableRoot.querySelectorAll('.mu_list_lv_table');
  const count = tableRoot.getElementById('s_page')?.children.length;
  if (tables.length !== 1 || !count || count > 100) throw new Error('公式のLv別曲データを確認してください。');
  const rows = tables[0].querySelectorAll('li:not(.st_th)');
  if (!rows.length) throw new Error('ページに曲データが見つかりません。');
  const data = [];
  const titles = [];
  for (const row of rows) {
    const song = row.children[0]?.querySelector('a')?.textContent.trim();
    const raw = row.children[3]?.querySelector('p')?.textContent.trim().normalize('NFKC');
    if (!song || raw === undefined) throw new Error('曲名または点数を読み取れませんでした。');
    titles.push(song);
    if (!raw || /^[-ー―]+$/.test(raw)) continue;
    if (!/^[0-9]+(?:,[0-9]{3})*$/.test(raw)) throw new Error('点数の形式を確認してください。');
    const score = Number(raw.replaceAll(',', ''));
    if (score > 100000) throw new Error('点数の範囲を確認してください。');
    if (!score) continue;
    const icons = row.children[3].querySelectorAll('img');
    const medal = icons[0]?.getAttribute('src')?.match(/meda_([a-l])\.png/i)?.[1];
    const rank = icons[1]?.getAttribute('src')?.match(/rank_([a-z0-9_]+)\.png/i)?.[1];
    data.push({ song, score, rank: ranks[rank] ?? '', medal: medals[medal] ?? '' });
  }
  return { count, data, signature: JSON.stringify(titles) };
}

async function sendArcadeScores() {
  const edition = location.pathname.match(/^\/game\/popn\/(popn29|jamfizz)\//)?.[1];
  if (location.origin !== 'https://p.eagate.573.jp' || !edition) {
    alert('ポップン公式サイトのプレーデータ画面で実行してください。');
    return;
  }
  const path = '/game/popn/'+edition+'/playdata/mu_lv.html';
  const game = edition === 'jamfizz' ? 'Jam&Fizz' : 'High☆Cheers!!';
  const current = location.pathname === path ? new URL(location.href).searchParams.get('lv') : null;
  const single = Number(current);
  const previous = document.getElementById('popn-ac-progress');
  if (previous) {
    previous.showModal();
    return;
  }
  const panel = document.createElement('dialog');
  panel.id = 'popn-ac-progress';
  panel.style.cssText = 'position:fixed;inset:0;margin:auto;padding:20px;width:85vw;max-width:380px;box-sizing:border-box;color:white;background:#0d1b28;border:1px solid #31506c;border-radius:18px;font:16px/1.5 system-ui,sans-serif;z-index:2147483647;box-shadow:0 12px 40px #0005';
  const buttonStyle = 'display:block;box-sizing:border-box;width:100%;min-height:48px;border:0;border-radius:12px;text-align:center;font:700 16px/1.5 system-ui,sans-serif;padding:12px;margin:12px 0 0;text-decoration:none;cursor:pointer';
  const heading = document.createElement('h2');
  heading.style.cssText = 'margin:0;text-align:center;color:#a9bfd1;font:700 14px/1.5 system-ui,sans-serif';
  heading.textContent = game+'　ACスコア';
  const info = document.createElement('p');
  info.style.cssText = 'margin:8px 0 20px;text-align:center;font:800 22px/1.5 system-ui,sans-serif;color:white';
  info.textContent = '取得するレベル';
  const exit = document.createElement('button');
  exit.textContent = '閉じる';
  exit.style.cssText = buttonStyle+';background:transparent;color:#c6d9ea;font-size:14px';
  exit.onclick = () => panel.close();
  panel.onclose = () => panel.remove();
  const range = document.createElement('button');
  range.textContent = 'Lv46〜50をまとめて取得';
  range.style.cssText = buttonStyle+';background:#e6004f;color:white';
  const one = document.createElement('button');
  one.textContent = single ? 'Lv'+single+'だけ取得' : 'Lvを指定して取得';
  one.style.cssText = buttonStyle+';background:#1e344c;color:white';
  range.onclick = () => collect([46,47,48,49,50]);
  one.onclick = () => {
    const selected = single || prompt('取り込むレベルを入力してください（1〜50）');
    if (!selected) return;
    const lv = Number(selected);
    if (!Number.isInteger(lv) || lv < 1 || lv > 50) {
      alert('レベルを1〜50の整数で入力してください。');
      return;
    }
    return collect([lv]);
  };
  panel.append(heading,info,range,one,exit);
  document.body.append(panel);
  panel.showModal();
  async function loadPage(lv,page) {
    const url = new URL(path, location.origin);
    url.search = new URLSearchParams({ version: '-1', bemani: '0', category: '0',
      keyword: '', sort: '', sort_type: 'up', page: String(page), lv: String(lv) });
    const response = await fetch(url, { mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('公式サイトの応答 '+response.status);
    return parseScorePage(await response.arrayBuffer());
  }
  async function collect(levels) {
    const label = levels.length===1 ? 'Lv'+levels[0] : 'Lv46〜50';
    heading.textContent = game+'　'+label;
    panel.replaceChildren(heading,info,exit);
    const result = {app:'popn-ac-scores',version:1,edition,timestamp:Date.now(),levels:[]};
    let lv, page;
    try {
      for (lv of levels) {
        page=1;
        info.textContent = 'Lv'+lv+'　取得中…';
        if (result.levels.length) await new Promise(resolve=>setTimeout(resolve,600));
        if (!panel.open) return;
        const first = await loadPage(lv,0);
        const data = first.data;
        const pages = new Set([first.signature]);
        for (let i = 1; i < first.count; i++) {
          page = i+1;
          info.textContent = 'Lv'+lv+'　'+page+'／'+first.count+'ページ';
          await new Promise(resolve=>setTimeout(resolve,600));
          if (!panel.open) return;
          const next = await loadPage(lv,i);
          if (next.count !== first.count || pages.has(next.signature)) throw new Error('ページの重複またはページ数の変更を検出しました。');
          pages.add(next.signature);
          data.push(...next.data);
        }
        result.levels.push({lv,data});
      }
      const total = result.levels.reduce((sum,item)=>sum+item.data.length,0);
      if (!total) throw new Error('プレー済みのスコアがありません。');
      info.textContent = total+'譜面を取得しました';
      const field = document.createElement('textarea');
      field.value = JSON.stringify(result);
      field.readOnly = true;
      field.style.cssText = 'display:none;width:100%;height:4em;box-sizing:border-box';
      const copy = document.createElement('button');
      copy.textContent = '成績をコピー';
      copy.style.cssText = buttonStyle+';background:#e6004f;color:white';
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(field.value);
          info.textContent = total+'譜面をコピーしました';
          field.style.display='none';
          copy.textContent='もう一度コピー';
          copy.style.background='#1e344c';
          open.style.display='block';
        } catch {
          field.style.display='block';
          field.select();
          open.style.display='block';
          info.textContent = '選択した文字をコピーしてください。';
        }
      };
      const open = document.createElement('a');
      open.href = 'https://lyricia321.github.io/popn-lively-clear-checker/ac-import.html'+String.fromCharCode(35)+'paste';
      open.textContent = 'チェッカーを開く';
      open.style.cssText = buttonStyle+';background:#e6004f;color:white;display:none';
      panel.append(field,open,copy,exit);
    } catch (error) {
      info.textContent = 'Lv'+lv+'・'+page+'ページ目：'+(error.message || '取得に失敗しました。')+' 公式サイトでログイン状態と点数の表示を確認してください。';
      heading.textContent = '取得を中止しました';
      panel.append(range,one,exit);
    }
  }
}


export default sendArcadeScores;
