// @ts-check
/// <reference path="../../../Visual-Novel-Editor-2.2.0-web/sdk/types/index.d.ts" />

/**
 * eden-feed: eden 式竖屏文字流 + 收音机横幅。
 * 监听 dialogue.line 事件，把每句台词追加进 hud 上的滚动列表，
 * 并隐藏引擎自带的底部对话框。
 * @param {import('../../../Visual-Novel-Editor-2.2.0-web/sdk/types').RuntimeApi} api
 */
export function activate(api) {
  api.systems.register({
    id: 'eden-feed',
    label: 'Eden 文字流',
    /** @param {import('../../../Visual-Novel-Editor-2.2.0-web/sdk/types').GameApi} game */
    create(game) {
      const stage = game.project.settings.resolution; // 720x1280 竖屏舞台坐标
      const W = stage.width, H = stage.height;

      // ---- 顶部收音机横幅 ----
      const banner = document.createElement('div');
      banner.style.cssText = [
        'position:absolute', 'left:0', 'top:0', `width:${W}px`, 'height:88px',
        'background:linear-gradient(180deg,rgba(6,8,16,.92),rgba(6,8,16,.78))',
        'border-bottom:1px solid rgba(232,181,126,.35)',
        'color:#e8b57e', 'font:600 30px/88px system-ui,"PingFang SC","Microsoft YaHei",sans-serif',
        'text-align:center', 'letter-spacing:.35em', 'pointer-events:none', 'z-index:5',
      ].join(';');
      banner.textContent = 'FM 93.3 · 舰内广播';

      // ---- 滚动文字流面板 ----
      const feed = document.createElement('div');
      feed.style.cssText = [
        'position:absolute', `left:0`, `top:110px`, `width:${W}px`, `height:${H - 110 - 150}px`,
        'overflow-y:auto', 'overscroll-behavior:contain',
        'padding:18px 26px', 'box-sizing:border-box',
        'background:linear-gradient(180deg,rgba(8,10,18,0),rgba(8,10,18,.55) 12%,rgba(8,10,18,.72))',
        'font:400 28px/1.55 system-ui,"PingFang SC","Microsoft YaHei",sans-serif',
        'color:#d8dce6', 'z-index:4', 'pointer-events:auto',
        '-webkit-overflow-scrolling:touch', 'scrollbar-width:none',
      ].join(';');

      game.hud.appendChild(banner);
      game.hud.appendChild(feed);

      /** @param {string} name @param {string} text @param {string|null} color */
      function pushLine(name, text, color) {
        const row = document.createElement('div');
        row.style.cssText = 'margin:0 0 18px 0;';
        if (name) {
          const sp = document.createElement('span');
          sp.style.cssText = `color:${color || '#e8b57e'};font-weight:600;margin-right:14px;`;
          sp.textContent = name;
          row.appendChild(sp);
        }
        const tx = document.createElement('span');
        tx.textContent = text;
        row.appendChild(tx);
        feed.appendChild(row);
        feed.scrollTop = feed.scrollHeight;
      }

      // 场景里按 lineId 找回台词（speakerName/文本都在 core.dialogue 层的 lines 里）
      /** @param {string} lineId */
      function findLine(lineId) {
        const sc = game.scene;
        if (!sc || !sc.layers) return null;
        for (const lyr of sc.layers) {
          const lines = lyr.props && lyr.props.lines;
          if (!Array.isArray(lines)) continue;
          const hit = lines.find(l => l.id === lineId);
          if (hit) return hit;
        }
        return null;
      }

      /** @param {string|null} speakerId */
      function speakerColor(speakerId) {
        if (!speakerId) return null;
        const cs = game.project.characters || [];
        const c = cs.find(x => x.id === speakerId);
        return c && c.color ? c.color : null;
      }

      let lastLineId = null;
      const off = game.events.on('dialogue.line', (/** @type {any} */ e) => {
        if (e.lineId === lastLineId) return; // 重进场景重播同一行时不重复堆
        lastLineId = e.lineId;
        const line = findLine(e.lineId);
        if (!line) return;
        pushLine(line.speakerName || '', String(line.text || ''), speakerColor(line.speakerId));
        // 藏掉引擎自带的底部对话框
        try { game.scene && game.scene.setTextboxVisible(false); } catch (err) {}
      });

      // 换场景时允许重播同 ID 行（不同场景 lineId 不重叠，保险起见不清）
      return {
        dispose() { off(); banner.remove(); feed.remove(); },
        save() { return { lines: feed.innerText }; },
        load(data) {
          feed.textContent = '';
          const txt = data && data.lines ? String(data.lines) : '';
          for (const p of txt.split('\n')) { if (p.trim()) pushLine('', p, null); }
        },
      };
    },
  });
}
