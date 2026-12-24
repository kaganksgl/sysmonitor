// Runs inside the widget's frame before its own code. It stands in for the Rust side (settings,
// window size, measurements) with made-up sample data, and gives the page a clock the recorder drives.
(() => {
  const demo = (window.demo = { size: { width: 260, height: 260 }, onResize: () => {} });

  // Clock
  const START = Date.UTC(2026, 0, 1);
  let now = 0;
  let nextTimer = 1;
  const timers = new Map();
  Date.now = () => START + now;
  window.setTimeout = (run, delay = 0, ...args) => {
    timers.set(nextTimer, { at: now + delay, run: () => run(...args) });
    return nextTimer++;
  };
  window.clearTimeout = (id) => timers.delete(id);
  demo.advance = (ms) => {
    const second = Math.floor(now / 1000);
    now += ms;
    for (const [id, timer] of [...timers]) {
      if (timer.at > now) continue;
      timers.delete(id);
      timer.run();
    }
    if (Math.floor(now / 1000) > second) emit("system-stats", (latest = measure(now / 1000)));
  };
  /** Fills the graphs before the recording starts */
  demo.warmUp = () => {
    for (let i = 0; i < 60; i++) demo.advance(1000);
  };

  // Sample measurements: a few sines give smooth, repeatable values
  const GB = 1024 ** 3;
  const MB = 1024 ** 2;
  const wave = (t, seed) =>
    0.5 +
    0.22 * Math.sin(t / 5.3 + seed) +
    0.17 * Math.sin(t / 2.1 + seed * 2.7) +
    0.11 * Math.sin(t * 1.9 + seed * 5);
  const burst = (t, seed) => Math.max(0, wave(t, seed) - 0.45) ** 1.5;
  const PROGRAMS = [
    ["chrome.exe", 18, 6.4, 2.1],
    ["Code.exe", 9, 4.2, 1.4],
    ["Spotify.exe", 5, 1.6, 0.4],
    ["explorer.exe", 1, 0.9, 0.2],
    ["Discord.exe", 6, 0.7, 0.6],
  ];

  function measure(t) {
    const cpu = 14 + 58 * wave(t, 1);
    const cores = Array.from({ length: 16 }, (_, i) => ({
      index: i + 1,
      usage: Math.min(100, cpu * (0.5 + wave(t, i + 3))),
      frequency: Math.round((2400 + 2200 * wave(t, i + 9)) / 10) * 10,
    }));
    const ram = 52 + 14 * wave(t / 4, 2);
    const total = 32 * GB;
    const programs = PROGRAMS.map(([name, count, share, memory], i) => ({
      name,
      count,
      cpu: share * (0.6 + 0.8 * wave(t, i + 20)),
      memory: memory * GB,
    }));
    return {
      cpu_info: {
        brand: "AMD Ryzen 7 7840U",
        vendor_id: "AuthenticAMD",
        architecture: "x86_64",
        core_count: 16,
      },
      cpu: { global_usage: cpu, average_frequency: 2900 + 900 * wave(t, 4), cores },
      memory: {
        total_ram: total,
        used_ram: (total * ram) / 100,
        available_ram: (total * (100 - ram)) / 100,
        ram_usage: ram,
        total_swap: 8 * GB,
        used_swap: 0.6 * GB,
        free_swap: 7.4 * GB,
        swap_usage: 7.5,
      },
      disks: [
        {
          name: "",
          mount_point: "C:\\",
          is_system: true,
          file_system: "NTFS",
          total_space: 953 * GB,
          used_space: 410 * GB,
          available_space: 543 * GB,
          usage: 43,
          read_speed: 160 * MB * burst(t, 5),
          write_speed: 90 * MB * burst(t, 6),
        },
      ],
      networks: [
        {
          name: "Wi-Fi",
          interface_type: "Wireless",
          is_default: true,
          download_speed: (1.2 + 2 * wave(t, 12) + 60 * burst(t, 7)) * MB,
          upload_speed: (0.2 + 0.4 * wave(t, 13) + 9 * burst(t, 8)) * MB,
          total_received: 18.4 * GB + t * 3 * MB,
          total_transmitted: 2.7 * GB + t * 0.4 * MB,
        },
      ],
      gpus: [
        {
          name: "AMD Radeon 780M",
          usage: 8 + 60 * wave(t / 1.4, 11),
          dedicated_used: 1.3 * GB,
          dedicated_total: 4 * GB,
          shared_used: 0.8 * GB,
          shared_total: 14 * GB,
        },
      ],
      battery: { percent: 86, charging: true, plugged_in: true, remaining_secs: null },
      uptime_secs: 11520 + Math.round(t),
      processes: {
        by_cpu: [...programs].sort((a, b) => b.cpu - a.cpu),
        by_memory: [...programs].sort((a, b) => b.memory - a.memory),
      },
    };
  }

  // Tauri
  const locale = new URLSearchParams(parent.location.search).get("lang") ?? "en";
  let settings = {
    theme: "night",
    customColors: null,
    transparency: 14,
    blur: "strong",
    refreshInterval: 1000,
    positionLocked: false,
    alwaysOnTop: false,
    language: locale,
    cards: ["cpu", "memory", "disk", "network", "gpu", "battery"],
    alerts: false,
    checkUpdates: true,
    size: 100,
    mini: false,
  };
  let latest = null;
  let nextId = 1;
  const callbacks = new Map();
  const listeners = new Map();
  const emit = (event, payload) => {
    for (const [id, listener] of listeners) {
      if (listener.event === event) callbacks.get(listener.handler)?.({ event, id, payload });
    }
  };
  const commands = {
    "plugin:event|listen": ({ event, handler }) => {
      listeners.set(nextId, { event, handler });
      return nextId++;
    },
    "plugin:event|unlisten": ({ eventId }) => void listeners.delete(eventId),
    get_settings: () => ({ settings, locale }),
    save_settings: ({ settings: next }) => ({ settings: (settings = next), locale }),
    get_system_stats: () => latest,
    get_autostart: () => true,
    get_shortcut: () => ({ shortcut: "Ctrl+Alt+M", active: true }),
    get_version: () => demo.version,
    get_update: () => null,
    fit_window: ({ width, height }) => {
      demo.size = { width, height };
      demo.onResize();
    },
  };
  window.__TAURI_INTERNALS__ = {
    invoke: async (command, args = {}) => commands[command]?.(args) ?? null,
    transformCallback: (callback) => {
      callbacks.set(nextId, callback);
      return nextId++;
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: (_event, id) => listeners.delete(id) };
})();
