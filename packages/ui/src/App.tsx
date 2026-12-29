/**
 * 面板外壳：悬浮按钮、标签栏、可调高度的面板体。
 *
 * 移动端布局的几处硬性约束（踩过才知道）：
 *  - 高度用 `dvh` 而不是 `vh`。iOS 上 `100vh` 把可折叠的地址栏算了进去，
 *    用 `vh` 会让面板底部的操作栏被地址栏永久遮住，怎么都点不到。
 *  - 所有边缘都要加 `env(safe-area-inset-*)`，否则刘海屏和底部横条会吃掉内容。
 *  - 悬浮按钮拖拽结束后要吸附并限制在视口内，转屏之后也要重新夹回来，
 *    否则按钮会跑到屏幕外再也拿不回来。
 */

import { createSignal, createMemo, createEffect, onCleanup, For, Show, type JSX } from 'solid-js';
import type { OptikKernel } from 'optik-core';
import { BUILTIN_TABS, TAB_LABELS, type Store, type TabId } from './store';
import { makeDraggable } from './platform/gesture';
import { createCopyController, Toast, CopySheet } from './components/Copy';
import { ConsolePanel } from './components/ConsolePanel';
import { NetworkPanel } from './components/NetworkPanel';
import { ElementPanel } from './components/ElementPanel';
import { StoragePanel } from './components/StoragePanel';
import { SystemPanel } from './components/SystemPanel';
import { PluginRegistry, safely, type OptikPlugin, type PluginContext } from './plugin';
import { createLayout, LayoutProvider } from './layout';
import { Icon } from './components/Icon';
import type { IconName } from './icons';
import { scheduleFrame } from './platform/frame';

export type ThemeMode = 'light' | 'dark';

export interface AppProps {
  kernel: OptikKernel;
  store: Store;
  plugins: PluginRegistry;
  host: HTMLElement;
  theme: ThemeMode;
  defaultOpen?: boolean;
  onDispose?: (dispose: () => void) => void;
}

/**
 * 悬浮球尺寸，必须与它 class 上写死的 48px 一致——拖拽夹取靠它算边界，
 * 对不上按钮就会贴不准边。
 *
 * 这个尺寸刻意不参与 uno.config.ts 里的 SCALE 全局缩放：面板内部要紧凑，
 * 是因为你已经进来了；进来之前那一下不该变难点。
 */
const LAUNCHER_SIZE = 48;
const POSITION_KEY = 'optik:launcher-position';
const HEIGHT_KEY = 'optik:panel-height';
const MIN_PANEL_HEIGHT = 0.25;
const MAX_PANEL_HEIGHT = 0.92;
const PANEL_HEIGHT_KEYBOARD_STEP = 0.05;

function readStored(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export interface LauncherPosition {
  x: number;
  y: number;
}

/** 持久化内容属于不可信输入：旧版本、用户脚本或扩展都可能改写它。 */
export function readLauncherPosition(): LauncherPosition {
  const value = readStored(POSITION_KEY);
  if (!value || typeof value !== 'object') return { x: -1, y: -1 };
  const { x, y } = value as Partial<LauncherPosition>;
  return typeof x === 'number' &&
    Number.isFinite(x) &&
    typeof y === 'number' &&
    Number.isFinite(y)
    ? { x, y }
    : { x: -1, y: -1 };
}

export function readPanelHeight(): number {
  const value = readStored(HEIGHT_KEY);
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0.6;
  return clampPanelHeight(value);
}

function clampPanelHeight(value: number): number {
  return Math.min(MAX_PANEL_HEIGHT, Math.max(MIN_PANEL_HEIGHT, value));
}

function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式下写入会抛 QuotaExceededError，位置记不住而已，不影响使用。
  }
}

export function App(props: AppProps): JSX.Element {
  const [open, setOpen] = createSignal(props.defaultOpen ?? false);
  const [themeMode, setThemeMode] = createSignal<ThemeMode>(props.theme);
  // 量的是面板自身的宽度，不是视口——见 layout.ts 的说明。
  const layout = createLayout();
  const [pluginVersion, setPluginVersion] = createSignal(0);
  const copier = createCopyController();

  // The panel DOM is removed while closed; release ResizeObserver's strong reference
  // immediately rather than retaining that detached subtree until a later reopen.
  createEffect(() => {
    if (!open()) layout.disconnect();
  });

  // 对外的 show()/hide() 通过宿主元素上的自定义事件驱动，
  // 这样命令式 API 不需要拿到组件内部的 setter。
  const onOpen = () => setOpen(true);
  const onClose = () => setOpen(false);
  props.host.addEventListener('optik:open', onOpen);
  props.host.addEventListener('optik:close', onClose);
  onCleanup(() => {
    props.host.removeEventListener('optik:open', onOpen);
    props.host.removeEventListener('optik:close', onClose);
  });

  // ---- 主题 --------------------------------------------------------------

  /**
   * 只有浅色和深色两档，不跟随系统。
   *
   * 跟随系统在这个场景里是负收益：调试面板经常要和宿主页面对着看，
   * 而宿主页面绝大多数是写死浅色的；系统一到晚上自动切深色，面板就跟着翻脸，
   * 截图发出去还得解释一句「我这边是深色」。默认浅色、手动切换、切了就不动。
   */
  const resolvedTheme = createMemo<'light' | 'dark'>(() => themeMode());

  // 主题落在宿主元素的属性上，CSS 变量与 uno 的 dark: 变体都以它为准。
  createEffect(() => props.host.setAttribute('data-theme', resolvedTheme()));

  // ---- 插件 --------------------------------------------------------------

  const pluginContext: PluginContext = {
    kernel: props.kernel,
    copy: copier.copy,
    reveal: copier.reveal,
    log: (level, ...args) => props.kernel.log.ingest({ level, origin: 'user', args }),
    theme: resolvedTheme,
  };

  const pluginList = createMemo(() => {
    pluginVersion();
    return props.plugins.list();
  });

  const tabs = createMemo(() => [
    ...BUILTIN_TABS.map((id) => ({ id: id as TabId, label: TAB_LABELS[id] })),
    ...pluginList().map((plugin) => ({ id: `plugin:${plugin.id}` as TabId, label: plugin.label })),
  ]);

  const activePluginId = createMemo(() => {
    const tab = props.store.activeTab();
    return tab.startsWith('plugin:') ? tab.slice(7) : null;
  });

  const onTabKeyDown = (event: KeyboardEvent, id: TabId) => {
    const list = tabs();
    const index = list.findIndex((tab) => tab.id === id);
    if (index < 0 || !['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 :
      (index + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
    props.store.setActiveTab(list[nextIndex].id);
    const button = event.currentTarget as HTMLButtonElement;
    button.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  };

  /** 插件视图渲染一次即缓存，切走再切回不会丢状态。 */
  const pluginNodes = new Map<string, Node>();

  const renderPlugin = (id: string): Node | null => {
    const plugin = props.plugins.get(id);
    if (!plugin) return null;
    let node = pluginNodes.get(id);
    if (!node) {
      node = safely('渲染', () => {
        const produced = plugin.render(pluginContext);
        return typeof produced === 'function' ? produced() : produced;
      });
      if (!node) return null;
      pluginNodes.set(id, node);
    }
    return node;
  };

  let shownPlugin: OptikPlugin | undefined;

  const hideShownPlugin = () => {
    if (!shownPlugin) return;
    safely('隐藏', () => shownPlugin?.onHide?.(pluginContext));
    shownPlugin = undefined;
  };

  const disposeRetired = () => {
    for (const plugin of props.plugins.takeRetired()) {
      if (shownPlugin === plugin) hideShownPlugin();
      pluginNodes.delete(plugin.id);
      safely('销毁', () => plugin.onDispose?.(pluginContext));
    }
  };

  const unsubscribePlugins = props.plugins.subscribe(() => {
    disposeRetired();
    setPluginVersion((n) => n + 1);
    const active = props.store.activeTab();
    if (active.startsWith('plugin:') && !props.plugins.get(active.slice(7))) {
      props.store.setActiveTab('console');
    }
  });
  // Initial plugin arrays can contain duplicate ids before App subscribes.
  disposeRetired();

  createEffect(() => {
    pluginVersion();
    const id = open() ? activePluginId() : null;
    const next = id ? props.plugins.get(id) : undefined;
    if (next === shownPlugin) return;
    hideShownPlugin();
    if (!next || !renderPlugin(next.id)) return;
    shownPlugin = next;
    safely('显示', () => next.onShow?.(pluginContext));
  });

  onCleanup(() => {
    unsubscribePlugins();
    hideShownPlugin();
    disposeRetired();
    props.plugins.disposeAll(pluginContext);
  });

  // ---- 悬浮按钮 ----------------------------------------------------------

  const initial = readLauncherPosition();
  const [position, setPosition] = createSignal(initial);

  /** 把按钮夹回视口内。转屏、键盘收起、窗口缩放后都要重新夹一次。 */
  const clamp = (x: number, y: number) => {
    const maxX = Math.max(0, innerWidth - LAUNCHER_SIZE - 8);
    const maxY = Math.max(0, innerHeight - LAUNCHER_SIZE - 8);
    return { x: Math.min(Math.max(8, x), maxX), y: Math.min(Math.max(8, y), maxY) };
  };

  const resolvedPosition = createMemo(() => {
    const { x, y } = position();
    // -1 表示"还没被拖过"，默认落在右下角靠上一点的位置。
    if (x < 0 || y < 0) {
      return clamp(innerWidth - LAUNCHER_SIZE - 16, innerHeight - LAUNCHER_SIZE - 96);
    }
    return clamp(x, y);
  });

  const [desktop, setDesktop] = createSignal(innerWidth >= 900);
  const [collapsed, setCollapsed] = createSignal(readStored('optik:sidebar-collapsed') === true);
  const [maximized, setMaximized] = createSignal(false);
  const onViewportChange = () => {
    setDesktop(innerWidth >= 900);
    setPosition((p) => p.x < 0 || p.y < 0 ? { ...p } : clamp(p.x, p.y));
  };
  addEventListener('resize', onViewportChange);
  addEventListener('orientationchange', onViewportChange);
  onCleanup(() => {
    removeEventListener('resize', onViewportChange);
    removeEventListener('orientationchange', onViewportChange);
  });

  /**
   * 拖拽结束后短暂置位，用来吞掉紧随其后的那次 click。
   * 开关面板本身交给原生 click 处理，而不是在 onEnd 里直接 setOpen——
   * 否则键盘回车／空格激活按钮、以及测试里的程序化 click 都不会有反应。
   */
  let suppressClick = false;
  let cancelSuppressReset: (() => void) | undefined;
  onCleanup(() => cancelSuppressReset?.());

  const attachLauncher = (element: HTMLElement) => {
    const dispose = makeDraggable(element, {
      onMove: ({ dx, dy }) => {
        const base = resolvedPosition();
        setPosition(clamp(base.x + dx, base.y + dy));
      },
      onEnd: (_state, wasDrag) => {
        if (!wasDrag) return;
        writeStored(POSITION_KEY, position());
        suppressClick = true;
        // 一次拖拽只吞一次 click；下一帧恢复，避免误伤后续的正常点击。
        cancelSuppressReset?.();
        // A zero-delay fallback task still runs after the synthetic click following pointerup.
        cancelSuppressReset = scheduleFrame(() => {
          suppressClick = false;
          cancelSuppressReset = undefined;
        }, 0);
      },
    });
    onCleanup(dispose);
  };

  // ---- 面板高度 ----------------------------------------------------------

  const [height, setHeight] = createSignal(readPanelHeight());

  const attachResizer = (element: HTMLElement) => {
    const dispose = makeDraggable(element, {
      threshold: 2,
      onMove: ({ dy }) => {
        // 向上拖是变高，所以取负；上下都留出余量，避免拖成完全不可用的高度。
        setHeight((previous) => clampPanelHeight(previous - dy / innerHeight));
      },
      onEnd: () => writeStored(HEIGHT_KEY, height()),
    });
    onCleanup(dispose);
  };

  const onResizerKeyDown = (event: KeyboardEvent) => {
    let next: number | undefined;
    const step = event.shiftKey ? PANEL_HEIGHT_KEYBOARD_STEP * 2 : PANEL_HEIGHT_KEYBOARD_STEP;
    if (event.key === 'ArrowUp') next = height() + step;
    else if (event.key === 'ArrowDown') next = height() - step;
    else if (event.key === 'Home') next = MIN_PANEL_HEIGHT;
    else if (event.key === 'End') next = MAX_PANEL_HEIGHT;
    if (next === undefined) return;

    event.preventDefault();
    const value = clampPanelHeight(next);
    setHeight(value);
    writeStored(HEIGHT_KEY, value);
  };

  const activeTitle = () => tabs().find(({ id }) => id === props.store.activeTab())?.label;
  const toggleSidebar = () => writeStored('optik:sidebar-collapsed', setCollapsed(!collapsed()));
  let nav: HTMLDivElement | undefined;
  createEffect(() => {
    const active = props.store.activeTab();
    if (!open()) return;
    desktop();
    const cancel = scheduleFrame(() => {
      nav?.querySelectorAll<HTMLElement>('[role="tab"]').forEach((tab) => {
        if (tab.dataset.tabId === active) tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      });
    });
    onCleanup(cancel);
  });

  return (
    <>
      {/*
        悬浮按钮。面板展开时隐藏：它是固定定位的，会压在面板内容和滚动条上，
        而此时标签栏右侧已经有关闭按钮，留着它只剩遮挡。
      */}
      <Show when={!open()}>
        <button
          type="button"
          ref={attachLauncher}
          aria-label="打开调试面板"
          onClick={() => {
            if (suppressClick) return;
            setOpen(true);
          }}
          class="fixed w-[48px] h-[48px] rounded-full row-center justify-center not-selectable
 bg-accent text-accent-fg font-600
 [box-shadow:0_4px_16px_rgba(0,0,0,0.25)] [touch-action:none]"
          style={{
            left: `${resolvedPosition().x}px`,
            top: `${resolvedPosition().y}px`,
            'z-index': 'calc(var(--optik-z) + 1)',
          }}
        >
          <Icon name="logo" size={29} />
          {/* 错误数角标：面板关着的时候也能第一时间知道出事了。 */}
          <Show when={props.store.errorCount() > 0}>
            {/* 同理，角标要装得下「99+」，尺寸跟着悬浮球一起钉死 */}
            <span
              class="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full row-center justify-center
 bg-danger text-bg"
            >
              {props.store.errorCount() > 99 ? '99+' : props.store.errorCount()}
            </span>
          </Show>
        </button>
      </Show>

      <Show when={open()}>
        <div lang="zh-CN" inert={copier.sheet() !== null} class="optik-shell"
          data-desktop={desktop()} data-collapsed={collapsed()} data-maximized={maximized()}
          style={{ '--panel-height': String(maximized() ? 1 : height()) }}>
          <Show when={!maximized()}>
            <div ref={attachResizer} class="optik-handle" aria-label="拖动调整面板高度"
              role="separator" tabIndex={0} aria-orientation="horizontal"
              aria-valuemin={MIN_PANEL_HEIGHT * 100} aria-valuemax={MAX_PANEL_HEIGHT * 100}
              aria-valuenow={Math.round(height() * 100)} onKeyDown={onResizerKeyDown} />
          </Show>
          <div class="optik-sidebar">
            <Show when={desktop()}>
              <div class="optik-brand">
                <Show when={!collapsed()}><Icon name="logo" size={26} />Optik Sol</Show>
                <button type="button" class="optik-tool" aria-label={collapsed() ? '展开侧栏' : '收起侧栏'}
                  title={collapsed() ? '展开侧栏' : '收起侧栏'} aria-expanded={!collapsed()} onClick={toggleSidebar}>
                  <Icon name="sidebar" />
                </button>
              </div>
            </Show>
            <div ref={nav} class="optik-nav no-scrollbar" role="tablist" aria-label="调试面板标签"
              aria-orientation={desktop() ? 'vertical' : 'horizontal'}>
              <For each={tabs()}>
                {(tab, index) => (
                  <button type="button" class="optik-tab" aria-label={tab.label} title={tab.label}
                    aria-selected={props.store.activeTab() === tab.id} data-tab-id={tab.id}
                    id={`optik-tab-${index()}`} aria-controls="optik-active-panel"
                    tabIndex={props.store.activeTab() === tab.id ? 0 : -1} role="tab"
                    onKeyDown={(event) => onTabKeyDown(event, tab.id)}
                    onClick={() => props.store.setActiveTab(tab.id)}>
                    <Show when={desktop()}>
                      <Icon name={tab.id.startsWith('plugin:') ? 'plugin' : tab.id as IconName} />
                    </Show>
                    <Show when={!desktop() || !collapsed()}><span class="truncate">{tab.label}</span></Show>
                    <Show when={tab.id === 'console' && props.store.errorCount() > 0}>
                      <span class="optik-badge">{props.store.errorCount() > 99 ? '99+' : props.store.errorCount()}</span>
                    </Show>
                  </button>
                )}
              </For>
            </div>
          </div>
          <div class="optik-header">
            <Show when={desktop()}>
              <strong class="truncate">{activeTitle()}</strong>
            </Show>
            <button type="button" class="optik-tool" aria-label={themeMode() === 'dark' ? '切换浅色' : '切换深色'}
              title={themeMode() === 'dark' ? '切换浅色' : '切换深色'}
              onClick={() => setThemeMode(themeMode() === 'dark' ? 'light' : 'dark')}>
              <Icon name={themeMode() === 'dark' ? 'sun' : 'moon'} />
            </button>
            <button type="button" class="optik-tool" aria-label={maximized() ? '还原面板' : '最大化面板'}
              title={maximized() ? '还原面板' : '最大化面板'} onClick={() => setMaximized(!maximized())}>
              <Icon name={maximized() ? 'restore' : 'expand'} />
            </button>
            <button type="button" class="optik-tool" aria-label="关闭面板" title="关闭面板" onClick={() => setOpen(false)}>
              <Icon name="close" />
            </button>
          </div>

          {/* 内容区 */}
          <LayoutProvider value={layout}>
            <div ref={layout.observe} class="min-w-0 min-h-0" id="optik-active-panel" role="tabpanel" tabIndex={0} aria-labelledby={`optik-tab-${tabs().findIndex((tab) => tab.id === props.store.activeTab())}`}>
              <Show when={props.store.activeTab() === 'console'}>
                <ConsolePanel preferInput={desktop()} store={props.store} kernel={props.kernel} copier={copier} />
              </Show>
              <Show when={props.store.activeTab() === 'network'}>
                <NetworkPanel store={props.store} kernel={props.kernel} copier={copier} />
              </Show>
              <Show when={props.store.activeTab() === 'element'}>
                <ElementPanel copier={copier} />
              </Show>
              <Show when={props.store.activeTab() === 'storage'}>
                <StoragePanel kernel={props.kernel} copier={copier} />
              </Show>
              <Show when={props.store.activeTab() === 'system'}>
                <SystemPanel
                  kernel={props.kernel}
                  copier={copier}
                  theme={themeMode()}
                  onThemeChange={setThemeMode}
                />
              </Show>
              <Show when={activePluginId()}>
                {(id) => (
                  <div class="h-full overflow-auto [overscroll-behavior:contain]">
                    {renderPlugin(id()) ?? (
                      <div class="p-8 text-center text-fg-tertiary text-base">插件渲染失败</div>
                    )}
                  </div>
                )}
              </Show>
            </div>
          </LayoutProvider>
        </div>
      </Show>

      <Toast message={copier.toast()} />
      <CopySheet data={copier.sheet()} onClose={copier.closeSheet} />
    </>
  );
}
