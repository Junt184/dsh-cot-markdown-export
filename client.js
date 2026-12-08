/**
 * Browser half of the chain-of-thought Markdown export.
 *
 * Contributes one action to the shared right-click menu of every Session row. The
 * action preflights the Host route with `HEAD`, then hands the `GET` to the
 * browser download manager, so the Markdown is never buffered in page memory.
 */

window.__ModuleLoader__.load({
  id: '@local/cot-markdown-export',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace owned by this bundle. */
    const NS = 'cot-markdown-export'
    /** Document-relative Host route; the page resolves it against its own base. */
    const ROUTE = 'api/session.cot-markdown'
    /** Icon key dispatched through the shared `contextMenu.icon` slot. */
    const ICON_KEY = 'cot-markdown-export.export'

    const zh = {
      'menu.export': '导出思维链',
      'notify.started': '正在下载 {file}',
      'notify.missing': '该会话不存在或已被删除，无法导出',
      'notify.forbidden': '没有导出该会话的权限',
      'notify.failed': '读取会话日志失败，请重试',
      'failure.export': '思维链导出失败，请重试',
    }

    const en = {
      'menu.export': 'Export chain of thought',
      'notify.started': 'Downloading {file}',
      'notify.missing': 'That Session no longer exists, so nothing was exported',
      'notify.forbidden': 'Not allowed to export that Session',
      'notify.failed': 'Could not read the session log; try again',
      'failure.export': 'Chain-of-thought export failed; try again',
    }

    /**
     * Document glyph with a downward arrow, drawn with `currentColor` so it
     * follows the menu's own foreground in light and dark themes.
     * @returns the icon element.
     */
    function ExportIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: false,
      },
      h('rect', { x: 2.2, y: 1.9, width: 7.6, height: 12.2, rx: 1.4 }),
      h('path', { d: 'M4.2 5.6h3.6' }),
      h('path', { d: 'M12.6 4.6v6.6' }),
      h('path', { d: 'M10.4 9l2.2 2.2 2.2-2.2' }))
    }

    /**
     * @param ctx - browser plugin context carrying the locale service.
     * @returns the Host rendering language for the active UI locale.
     */
    function renderLanguage(ctx) {
      const snapshot = ctx.locale.getSnapshot()
      const active = typeof snapshot?.active === 'string' ? snapshot.active : 'en'
      return active.toLowerCase().startsWith('zh') ? 'zh' : 'en'
    }

    /**
     * @param value - untrusted title or id.
     * @returns a download-file stem without separators or control characters.
     */
    function fileStem(value) {
      return String(value ?? '')
        .replace(/[\u0000-\u001f\u007f]/gu, ' ')
        .replace(/[\\/:*?"<>|]+/gu, ' ')
        .replace(/\s+/gu, '-')
        .replace(/^-+|-+$/gu, '')
        .slice(0, 60)
        .replace(/^-+|-+$/gu, '')
    }

    /**
     * @param sessionId - Session whose log is exported.
     * @returns its first eight identifier characters, matching the Host's fallback name.
     */
    function shortSessionId(sessionId) {
      const raw = String(sessionId ?? '').replace(/^session-/u, '').replace(/[^A-Za-z0-9]/gu, '')
      return raw.slice(0, 8) === '' ? 'session' : raw.slice(0, 8)
    }

    /**
     * @param title - Session title shown on the row.
     * @param sessionId - Session whose log is exported.
     * @returns the browser download filename.
     */
    function downloadFilename(title, sessionId) {
      const stem = fileStem(title)
      const id = shortSessionId(sessionId)
      return stem === '' ? `cot-${id}.md` : `cot-${stem}-${id}.md`
    }

    /**
     * Preflight the route, then let the browser save the Markdown it serves.
     * @param ctx - browser plugin context carrying the menu service.
     * @param t - translate function for this bundle's namespace.
     * @param sessionId - Session whose log is exported.
     * @param displayTitle - Session title shown on the row.
     * @returns after the browser save starts or the failure notice is shown.
     */
    async function startExport(ctx, t, sessionId, displayTitle) {
      const query = new URLSearchParams({ sessionId: String(sessionId), lang: renderLanguage(ctx) })
      const url = `${ROUTE}?${query.toString()}`
      const filename = downloadFilename(displayTitle, sessionId)
      let preflight
      try {
        preflight = await fetch(url, { method: 'HEAD', cache: 'no-store' })
      } catch {
        ctx.contextMenus.notify(t('notify.failed'), false)
        return
      }
      if (!preflight.ok) {
        ctx.contextMenus.notify(noticeFor(preflight.status, t), false)
        return
      }
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.rel = 'noopener'
      anchor.style.display = 'none'
      document.body.appendChild(anchor)
      try {
        anchor.click()
      } finally {
        anchor.remove()
      }
      ctx.contextMenus.notify(t('notify.started', { file: filename }), true)
    }

    /**
     * @param status - preflight status.
     * @param t - translate function for this bundle's namespace.
     * @returns a notice telling the user what actually went wrong.
     */
    function noticeFor(status, t) {
      if (status === 404) return t('notify.missing')
      if (status === 401 || status === 403) return t('notify.forbidden')
      return t('notify.failed')
    }

    return {
      inject: ['slots', 'locale', 'contextMenus'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'cot-markdown-export: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.effect(
          () => ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({ name: 'contextMenu.icon', key: ICON_KEY }, ExportIcon)),
          'cot-markdown-export: menu icon',
        )
        ctx.effect(() => ctx.contextMenus.register({
          id: 'cot-markdown-export.session',
          target: 'session',
          order: 500,
          observe: () => [ctx.locale],
          resolve: target => [{
            id: 'export',
            label: t('menu.export'),
            icon: { key: ICON_KEY },
            failureLabel: t('failure.export'),
            run: () => startExport(ctx, t, target.sessionId, target.displayTitle),
          }],
        }), 'cot-markdown-export: session menu')
      },
    }
  },
})
