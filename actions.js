/**
 * Per-command action player: distinct video clip + exclusive FX per TTS command.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ActionPlayer = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const MANIFEST = {
    GREET: {
      clip_id: "act_greet",
      src: "assets/actions/video/act_greet/output_0.mp4",
      effect: "fx-greet",
      label: "挥手打招呼",
      badge: "打招呼",
      color: "#6ecbff",
    },
    TURN_ON_HEAT: {
      clip_id: "act_heat_on",
      src: "assets/actions/video/act_heat_on/output_0.mp4",
      effect: "fx-heat-on",
      label: "拧开关点火",
      badge: "开火",
      color: "#ff7a18",
    },
    ADD_OIL: {
      clip_id: "act_add_oil",
      src: "assets/actions/video/act_add_oil/output_0.mp4",
      effect: "fx-oil",
      label: "倒油入锅",
      badge: "倒油",
      color: "#c4a35a",
    },
    ADD_EGG: {
      clip_id: "act_add_egg",
      src: "assets/actions/video/act_add_egg/output_0.mp4",
      effect: "fx-egg",
      label: "倒入蛋液",
      badge: "打蛋",
      color: "#d4b56a",
    },
    SCRAMBLE_EGG: {
      clip_id: "act_scramble_egg",
      src: "assets/actions/video/act_scramble_egg/output_0.mp4",
      effect: "fx-scramble",
      label: "铲炒散蛋",
      badge: "炒散",
      color: "#c9a227",
    },
    ADD_RICE: {
      clip_id: "act_add_rice",
      src: "assets/actions/video/act_add_rice/output_0.mp4",
      effect: "fx-rice",
      label: "倒入米饭",
      badge: "下饭",
      color: "#fff8e7",
    },
    STIR_FRY: {
      clip_id: "act_stir_fry",
      src: "assets/actions/video/act_stir_fry/output_0.mp4",
      effect: "fx-stir",
      label: "大火颠锅翻炒",
      badge: "翻炒",
      color: "#ff922b",
    },
    ADD_SALT: {
      clip_id: "act_add_salt",
      src: "assets/actions/video/act_add_salt/output_0.mp4",
      effect: "fx-salt",
      label: "撒盐",
      badge: "加盐",
      color: "#e9ecef",
    },
    ADD_SOY_SAUCE: {
      clip_id: "act_add_soy",
      src: "assets/actions/video/act_add_soy/output_0.mp4",
      effect: "fx-soy",
      label: "淋酱油",
      badge: "淋酱油",
      color: "#5c3d2e",
    },
    ADD_SCALLION: {
      clip_id: "act_add_scallion",
      src: "assets/actions/video/act_add_scallion/output_0.mp4",
      effect: "fx-scallion",
      label: "撒葱花",
      badge: "撒葱花",
      color: "#51cf66",
    },
    TURN_OFF_HEAT: {
      clip_id: "act_heat_off",
      src: "assets/actions/video/act_heat_off/output_0.mp4",
      effect: "fx-heat-off",
      label: "关火",
      badge: "关火",
      color: "#748ffc",
    },
    PLATE_DISH: {
      clip_id: "act_plate_dish",
      src: "assets/actions/video/act_plate_dish/output_0.mp4",
      effect: "fx-plate",
      label: "出锅装盘",
      badge: "装盘",
      color: "#ffa94d",
      // 冻装盘末帧；勿立刻切 serve（倒饭姿）——观感像「装盘没播」
    },
    SHOW_DISH: {
      clip_id: "act_show_dish",
      src: "assets/actions/video/act_show_dish/output_0.mp4",
      effect: "fx-show",
      label: "举盘展示",
      badge: "展示成品",
      color: "#ffd43b",
      // Keep frozen showcase frame — do NOT bounce to serve.mp4 (pouring pose)
    },
    RESET_SCENE: {
      clip_id: null,
      effect: "fx-reset",
      label: "重新开炒",
      badge: "重新开炒",
      color: "#adb5bd",
    },
  };

  const ALT_SRC = [
    (id) => `assets/actions/video/${id}/output_0.mp4`,
    (id) => `assets/actions/video/${id}.mp4`,
    (id) => `assets/actions/video/${id}/output_0.image`,
  ];

  class Player {
    constructor(opts) {
      this.stage = opts.stage;
      this.vidA = opts.vidA;
      this.vidB = opts.vidB;
      this.img = opts.img;
      this.fx = opts.fx;
      this.badge = opts.badge;
      this.actionLabel = opts.actionLabel;
      this.onLog = opts.onLog || (() => {});
      this.front = "A";
      this.queue = [];
      this.busy = false;
      this.currentCommand = null;
      this.readyMap = {};
      this.manifest = MANIFEST;
      this.idleCook = "assets/video/cook_loop.mp4";
      this.idleServe = "assets/video/serve.mp4";
      this.mode = "cook"; // cook | serve
    }

    async init() {
      this.vidA.classList.add("video-a");
      this.vidB.classList.add("video-b");
      this.vidA.muted = true;
      this.vidB.muted = true;
      this.vidA.playsInline = true;
      this.vidB.playsInline = true;
      this.vidA.preload = "auto";
      this.vidB.preload = "auto";
      this.stage.dataset.active = "a";
      this.front = "A";
      // Both layers stay opacity:1; only z-index via data-active switches (anti black-flash)
      this.vidA.style.opacity = "1";
      this.vidB.style.opacity = "1";
      this.img.style.opacity = "0";
      await this._ensureSrc(this.vidA, this.idleCook, true);
      this.vidA.loop = true;
      try {
        await this.vidA.play();
      } catch (_) {}
      // probe action clips
      for (const [cmd, meta] of Object.entries(MANIFEST)) {
        if (!meta.clip_id) continue;
        for (const make of ALT_SRC) {
          const url = make(meta.clip_id);
          if (await this._headOk(url)) {
            meta.src = url;
            this.readyMap[cmd] = url;
            break;
          }
        }
      }
      // warm first few clips into browser cache
      ["GREET", "TURN_ON_HEAT", "ADD_OIL"].forEach((c) => {
        const u = this.readyMap[c];
        if (u) fetch(u).catch(() => {});
      });
      this.onLog({
        type: "probe",
        ready: Object.keys(this.readyMap),
        missing: Object.keys(MANIFEST).filter((c) => MANIFEST[c].clip_id && !this.readyMap[c]),
      });
      return this.readyMap;
    }

    _headOk(url) {
      // python http.server often 501s HEAD — probe with ranged GET
      return fetch(url, { method: "GET", headers: { Range: "bytes=0-0" } })
        .then((r) => r.ok || r.status === 206)
        .catch(() =>
          fetch(url, { method: "GET" })
            .then((r) => {
              try { r.body && r.body.cancel && r.body.cancel(); } catch (_) {}
              return r.ok;
            })
            .catch(() => false)
        );
    }

    async _ensureSrc(video, url, loop) {
      if (!url) return false;
      if (video.dataset.src === url && video.readyState >= 2) return true;
      video.loop = !!loop;
      video.src = url;
      video.dataset.src = url;
      video.load();
      return await new Promise((resolve) => {
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          resolve(ok);
        };
        const t = setTimeout(() => finish(video.readyState >= 2), 900);
        video.oncanplay = () => {
          clearTimeout(t);
          finish(true);
        };
        video.onerror = () => {
          clearTimeout(t);
          finish(false);
        };
      });
    }

    playCommand(command, opts = {}) {
      clearTimeout(this._idleT);
      const meta = MANIFEST[command];
      if (!meta) return Promise.resolve({ played: false, reason: "no-meta" });
      if (command === "RESET_SCENE") {
        this.queue = [];
        this.busy = false;
        return this._toIdle("cook").then(() => {
          this._showFx(meta, 1200);
          return { played: true, mode: "reset" };
        });
      }
      return new Promise((resolve) => {
        this.queue.push({ command, meta, opts, resolve });
        this._drain();
      });
    }

    async _drain() {
      if (this.busy) return;
      const job = this.queue.shift();
      if (!job) return;
      this.busy = true;
      this.currentCommand = job.command;
      try {
        const result = await this._playOne(job.command, job.meta, job.opts);
        job.resolve(result);
      } catch (e) {
        job.resolve({ played: false, error: String(e) });
      }
      this.busy = false;
      this.currentCommand = null;
      this._drain();
    }

    _raf() {
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }

    /** Wait until N decoded frames have been presented (anti black first-frame). */
    async _waitFirstFrames(video, n = 2, timeoutMs = 1600) {
      if (!video) return false;
      const need = Math.max(1, n | 0);
      if (typeof video.requestVideoFrameCallback === "function") {
        return await new Promise((resolve) => {
          let done = false;
          let count = 0;
          const finish = (ok) => {
            if (done) return;
            done = true;
            resolve(ok);
          };
          const t = setTimeout(() => {
            finish(video.readyState >= 2 && video.videoWidth > 0 && video.currentTime > 0);
          }, timeoutMs);
          const tick = () => {
            if (done) return;
            count += 1;
            if (count >= need && video.readyState >= 2 && video.videoWidth > 0) {
              clearTimeout(t);
              finish(true);
              return;
            }
            try {
              video.requestVideoFrameCallback(tick);
            } catch (_) {
              clearTimeout(t);
              finish(video.readyState >= 2);
            }
          };
          try {
            video.requestVideoFrameCallback(tick);
          } catch (_) {
            clearTimeout(t);
            finish(video.readyState >= 2);
          }
        });
      }
      const start = video.currentTime;
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        if (video.readyState >= 2 && video.videoWidth > 0 && video.currentTime > start + 0.03) return true;
        await this._wait(24);
      }
      return video.readyState >= 2 && video.videoWidth > 0;
    }

    /**
     * Overlap cut: keep current layer covering stage; warm next underneath at opacity 1;
     * only flip stage[data-active] after 2 presented frames. Never blank both layers.
     */
    async _crossfadeTo(back, front, { fadeMs = 0 } = {}) {
      const backIsA = back === this.vidA;
      const nextActive = backIsA ? "a" : "b";
      // Keep BOTH visible; z-index from data-active decides who covers
      back.style.opacity = "1";
      front.style.opacity = "1";
      back.style.visibility = "visible";
      front.style.visibility = "visible";
      try {
        await back.play();
      } catch (_) {}
      const painted = await this._waitFirstFrames(back, 2, 1600);
      if (!painted) {
        this.onLog({ type: "frame-wait-timeout", keep: "front" });
        // Do NOT promote unready layer — avoid black flash
        try { back.pause(); } catch (_) {}
        return false;
      }
      await this._raf();
      // Single atomic swap of stacking order
      this.stage.dataset.active = nextActive;
      this.front = backIsA ? "A" : "B";
      await this._raf();
      try {
        front.pause();
      } catch (_) {}
      this.img.style.opacity = "0";
      return true;
    }

    async _playOne(command, meta, opts) {
      clearTimeout(this._idleT);
      this._showFx(meta, opts.fxMs || 900);
      const src = this.readyMap[command] || meta.src;
      const hasVideo = await this._headOk(src);
      if (!hasVideo) {
        this.onLog({ type: "fallback", command, clip_id: meta.clip_id });
        await this._wait(Math.min(opts.durationMs || 1800, 2200));
        if (meta.idleAfter === "serve") await this._toIdle("serve");
        return { played: true, mode: "fallback-fx", command, clip_id: meta.clip_id, effect: meta.effect };
      }

      const back = this.front === "A" ? this.vidB : this.vidA;
      const front = this.front === "A" ? this.vidA : this.vidB;
      // Prefetch while still covered by front
      const ok = await this._ensureSrc(back, src, false);
      if (!ok) {
        this.onLog({ type: "load-fail", command, src });
        await this._wait(1600);
        return { played: true, mode: "fallback-fx", command };
      }
      try {
        back.currentTime = 0;
      } catch (_) {}
      const swapped = await this._crossfadeTo(back, front, { fadeMs: 0 });
      if (!swapped) {
        this.onLog({ type: "swap-aborted", command });
        // stay on front; still count as soft play for demo continuity
        await this._wait(1200);
        return { played: true, mode: "hold-front", command, clip_id: meta.clip_id, effect: meta.effect };
      }
      this.onLog({ type: "clip_play", command, clip_id: meta.clip_id, src });

      // Prefetch next queued clip onto the now-idle front layer
      this._prefetchNext(front);

      await new Promise((resolve) => {
        const done = () => {
          back.onended = null;
          resolve();
        };
        back.onended = done;
        setTimeout(done, (opts.durationMs || 4500) + 200);
      });

      // Freeze near end — avoid seek-to-end black flash when already ended
      try {
        back.pause();
        const dur = back.duration;
        if (dur && isFinite(dur) && dur > 0.25) {
          const endT = Math.max(0, dur - 0.05);
          if (back.currentTime < endT - 0.12 && !back.ended) {
            await new Promise((resolve) => {
              const done = () => {
                back.onseeked = null;
                resolve();
              };
              back.onseeked = done;
              try {
                back.currentTime = endT;
              } catch (_) {
                resolve();
              }
              setTimeout(done, 180);
            });
          }
        }
      } catch (_) {}

      if (meta.idleAfter === "serve") {
        await this._toIdle("serve");
      } else if (this.queue.length === 0) {
        clearTimeout(this._idleT);
        this._idleT = setTimeout(() => {
          if (this.busy || this.queue.length) return;
          if (this.mode === "cook") this._resumeIdleCook();
        }, 2800);
      }
      return { played: true, mode: "video", command, clip_id: meta.clip_id, effect: meta.effect };
    }

    _prefetchNext(idleVideo) {
      const next = this.queue[0];
      if (!next || !idleVideo) return;
      const src = this.readyMap[next.command] || (next.meta && next.meta.src);
      if (!src) return;
      if (idleVideo.dataset.src === src && idleVideo.readyState >= 2) return;
      // Warm decoder under the cover of the active layer (do not play yet)
      idleVideo.loop = false;
      idleVideo.preload = "auto";
      idleVideo.src = src;
      idleVideo.dataset.src = src;
      try {
        idleVideo.load();
      } catch (_) {}
    }

    async _resumeIdleCook() {
      const front = this.front === "A" ? this.vidA : this.vidB;
      const back = this.front === "A" ? this.vidB : this.vidA;
      await this._ensureSrc(back, this.idleCook, true);
      try {
        back.currentTime = 0;
      } catch (_) {}
      await this._crossfadeTo(back, front, { fadeMs: 0 });
      this.mode = "cook";
    }

    async _toIdle(kind) {
      this.mode = kind;
      const url = kind === "serve" ? this.idleServe : this.idleCook;
      const front = this.front === "A" ? this.vidA : this.vidB;
      const back = this.front === "A" ? this.vidB : this.vidA;
      const ok = await this._ensureSrc(back, url, kind !== "serve");
      if (!ok) {
        this.img.src = kind === "serve" ? "assets/img/serve.png" : "assets/img/cook_front.png";
        this.img.style.opacity = "1";
        // keep videos covering if possible — do not blank both
        return;
      }
      try {
        back.currentTime = 0;
      } catch (_) {}
      await this._crossfadeTo(back, front, { fadeMs: 0 });
    }

    _showFx(meta, ms) {
      if (!this.fx) return;
      clearTimeout(this._fxT);
      clearTimeout(this._fxClearT);
      this.fx.className = "fx-layer is-on " + (meta.effect || "");
      this.fx.dataset.cmd = meta.clip_id || meta.label;
      this.fx.dataset.effect = meta.effect || "";
      if (this.badge) {
        this.badge.textContent = meta.badge || meta.label;
        this.badge.style.background = meta.color || "#ff8a3d";
        this.badge.classList.add("show");
      }
      if (this.actionLabel) {
        this.actionLabel.textContent = "动作: " + (meta.label || "");
        this.actionLabel.classList.add("show");
      }
      // Clear visual glow quickly; keep dataset.effect for QA / continuity until next command.
      this._fxClearT = setTimeout(() => {
        this.fx.className = "fx-layer";
        // do NOT clear dataset.effect here — last command identity stays until next _showFx
      }, Math.min(ms, 1000));
      this._fxT = setTimeout(() => {
        if (this.badge) this.badge.classList.remove("show");
        if (this.actionLabel) this.actionLabel.classList.remove("show");
      }, Math.max(ms, 1600));
    }

    _wait(ms) {
      return new Promise((r) => setTimeout(r, ms));
    }

    readiness() {
      const all = Object.keys(MANIFEST).filter((k) => MANIFEST[k].clip_id);
      return {
        total: all.length,
        ready: all.filter((k) => this.readyMap[k]).length,
        missing: all.filter((k) => !this.readyMap[k]),
        readyMap: { ...this.readyMap },
      };
    }
  }

  return { Player, MANIFEST };
});
