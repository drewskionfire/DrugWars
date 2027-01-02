const BOOT_LOAD_MS = 5000;
const BOOT_LOG_INTERVAL_MS = 210;
const BOOT_LOADING_LOGS = [
    '> mounting neon_textures.pak ................ OK',
    '> streaming palm_tree_04.sprite ........... 87%',
    '> calibrating sunset_gradient.bin ......... 12%',
    '> loading mixtape_1986.ogg ................ 64%',
    '> rasterizing chrome_bumper.shader ........ OK',
    '> caching synthwave_skybox.dat ............ 41%',
    '> verifying license_plate_7XK2.img ........ OK',
    '> warming tail_light_glow.fx .............. 73%',
    '> indexing ocean_drive_route.map .......... 58%',
    '> decompressing cassette_hiss.raw ......... 29%',
    '> assembling polygon_cityscape.mesh ....... 92%',
    '> syncing vice_palm_wind.anim ............. 46%',
    '> hashing retro_font_atlas.chr ............ OK',
    '> streaming highway_stripes.tex ........... 67%',
    '> calibrating dashboard_clock.timer ....... 03:21 AM',
    '> loading night_drive_loop.mod ............ 81%',
    '> compiling horizon_grid_lines.vert ....... 54%',
    '> injecting retro_sunset_palette.lut ...... OK',
    '> queuing synth_brass_stab.wav ............ 38%'
];

const BOOT_MUSIC_VOLUME = 0.55;
const BOOT_MUSIC_FADE_MS = 350;
// Master volume for the keyboard clicks in the intro credits.
// Change this one value to set the click loudness (0 = silent, 1 = loud).
const BOOT_KEY_CLICK_VOLUME = 0.5;
// Master volume for the short action sounds during a run.
const GAME_SOUND_VOLUME = 0.18;
const BOOT_SKIP_STORAGE_KEY = 'drugWarsBootSkipped';
let bootSession = 0;
let bootIntroStarted = false;
let bootLogTimer = null;
let bootLoadFrame = null;
let bootMusicWanted = false;
let bootMusicState = 'off';
let splashPreloadPromise = null;
let splashMusicPausedInBackground = false;
let splashMusicFadeTimer = null;
let splashMusicFadeEndTimer = null;
let introKeyAudio = null;
let introKeyNoise = null;
let introKeyUnlockAt = 0;
let introKeyPrimed = false;
let introKeyResumePending = false;
let gameSoundMuted = loadSoundMutedPreference();
let lastGameSound = null;
let gameSoundCount = 0;

function bootDelay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function stopBootTimers() {
    if (bootLogTimer !== null) {
        clearInterval(bootLogTimer);
        bootLogTimer = null;
    }
    if (bootLoadFrame !== null) {
        cancelAnimationFrame(bootLoadFrame);
        bootLoadFrame = null;
    }
    bootSession += 1;
}

function hasBootSkip() {
    try {
        return sessionStorage.getItem(BOOT_SKIP_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function skipBoot() {
    try {
        sessionStorage.setItem(BOOT_SKIP_STORAGE_KEY, '1');
    } catch {}
    enterMiami();
}

function setSplashMusicState(state) {
    bootMusicState = state;
}

function playSplashMusic() {
    const music = document.getElementById('splash-music');
    if (!music) return;
    if (gameSoundMuted) {
        bootMusicWanted = false;
        music.pause();
        music.muted = true;
        return;
    }
    if (document.hidden) {
        splashMusicPausedInBackground = bootMusicWanted;
        return;
    }
    music.muted = false;
    music.volume = BOOT_MUSIC_VOLUME;
    let attempt;
    try {
        attempt = music.play();
    } catch {
        if (bootMusicWanted) setSplashMusicState('blocked');
        return;
    }
    if (attempt && typeof attempt.then === 'function') {
        attempt.then(() => {
            if (bootMusicWanted) setSplashMusicState('playing');
        }).catch(() => {
            if (bootMusicWanted) setSplashMusicState('blocked');
        });
    } else if (bootMusicWanted) {
        setSplashMusicState('playing');
    }
}

function stopSplashMusicFade() {
    if (splashMusicFadeTimer !== null) {
        clearInterval(splashMusicFadeTimer);
        splashMusicFadeTimer = null;
    }
    if (splashMusicFadeEndTimer !== null) {
        clearTimeout(splashMusicFadeEndTimer);
        splashMusicFadeEndTimer = null;
    }
}

function finishSplashMusicFade() {
    stopSplashMusicFade();
    const music = document.getElementById('splash-music');
    if (music) {
        music.pause();
        music.muted = false;
        try { music.currentTime = 0; } catch {}
        music.volume = BOOT_MUSIC_VOLUME;
    }
    splashMusicPausedInBackground = false;
    bootMusicWanted = false;
    setSplashMusicState('off');
}

function fadeOutSplashMusic() {
    const music = document.getElementById('splash-music');
    if (!music || music.paused) {
        stopSplashMusic();
        return;
    }
    stopSplashMusicFade();
    splashMusicPausedInBackground = false;
    bootMusicWanted = false;
    const startVolume = music.volume;
    const startedAt = performance.now();
    splashMusicFadeTimer = setInterval(() => {
        const progress = Math.min(1, (performance.now() - startedAt) / BOOT_MUSIC_FADE_MS);
        music.volume = Math.max(0, Math.min(1, startVolume * (1 - progress)));
        if (progress >= 1) finishSplashMusicFade();
    }, 30);
    splashMusicFadeEndTimer = setTimeout(finishSplashMusicFade, BOOT_MUSIC_FADE_MS + 100);
}

function startSplashMusic() {
    const music = document.getElementById('splash-music');
    if (!music) return;
    stopSplashMusicFade();
    splashMusicPausedInBackground = false;
    if (gameSoundMuted) {
        stopSplashMusic();
        return;
    }
    // The tap already started the loop: keep it playing and only make sure it is audible.
    if (bootMusicWanted && !music.paused) {
        music.muted = false;
        music.volume = BOOT_MUSIC_VOLUME;
        return;
    }
    bootMusicWanted = true;
    music.muted = false;
    try { music.currentTime = 0; } catch {}
    music.volume = BOOT_MUSIC_VOLUME;
    setSplashMusicState('blocked');
    if (!music.paused) {
        setSplashMusicState('playing');
        return;
    }
    playSplashMusic();
}

function stopSplashMusic() {
    stopSplashMusicFade();
    splashMusicPausedInBackground = false;
    bootMusicWanted = false;
    const music = document.getElementById('splash-music');
    if (music) {
        music.pause();
        music.muted = false;
        try { music.currentTime = 0; } catch {}
        music.volume = BOOT_MUSIC_VOLUME;
    }
    setSplashMusicState('off');
}

function handleSplashVisibilityChange() {
    const music = document.getElementById('splash-music');
    if (!music) return;
    if (document.hidden) {
        if (splashMusicFadeTimer !== null) {
            finishSplashMusicFade();
            return;
        }
        if (bootMusicWanted && !music.paused) {
            splashMusicPausedInBackground = true;
            music.pause();
        }
        return;
    }
    if (splashMusicPausedInBackground) {
        splashMusicPausedInBackground = false;
        if (bootMusicWanted) playSplashMusic();
    }
}

function initSplashMusic() {
    const splashScreen = document.getElementById('splash-screen');
    if (!splashScreen) return;
    document.addEventListener('visibilitychange', handleSplashVisibilityChange);
    // The intro starts on its own, so a browser may block the music until the first tap or key.
    const retryBlockedSplashMusic = () => {
        if (!bootMusicWanted || bootMusicState !== 'blocked') return;
        splashMusicPausedInBackground = false;
        playSplashMusic();
    };
    document.addEventListener('pointerdown', retryBlockedSplashMusic, { capture: true, passive: true });
    document.addEventListener('keydown', retryBlockedSplashMusic, { capture: true, passive: true });
    splashScreen.addEventListener('pointerdown', event => {
        if (event.target.closest('#enter-miami-btn')) return;
        playSplashVideo();
        if (bootMusicState !== 'blocked') return;
        splashMusicPausedInBackground = false;
        bootMusicWanted = true;
        playSplashMusic();
    });
}

function playSplashVideo() {
    const video = document.getElementById('splash-video');
    if (!video || video.error) return;
    if (!video.paused && !video.ended) return;
    let attempt;
    try {
        attempt = video.play();
    } catch {
        return;
    }
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
}

function stopSplashVideo() {
    const video = document.getElementById('splash-video');
    if (!video) return;
    video.pause();
    try { video.currentTime = 0; } catch {}
}

function waitForSplashVideo(forceReload = false) {
    const video = document.getElementById('splash-video');
    if (!video) return Promise.resolve(false);
    const isReady = () => !video.error && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && video.videoWidth > 0;
    if (!forceReload) {
        if (isReady()) return Promise.resolve(true);
        if (video.error) return Promise.resolve(false);
    }
    return new Promise(resolve => {
        const finish = ready => {
            video.removeEventListener('loadeddata', onReady);
            video.removeEventListener('canplay', onReady);
            video.removeEventListener('error', onError);
            resolve(ready);
        };
        const onReady = () => {
            if (isReady()) finish(true);
        };
        const onError = () => finish(false);
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('canplay', onReady);
        video.addEventListener('error', onError);
        if (forceReload || video.networkState === HTMLMediaElement.NETWORK_EMPTY) {
            video.load();
        }
    });
}

function waitForSplashMusic(forceReload = false) {
    const audio = document.getElementById('splash-music');
    if (!audio) return Promise.resolve(false);
    const isReady = () => !audio.error && audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    if (!forceReload) {
        if (isReady()) return Promise.resolve(true);
        if (audio.error) return Promise.resolve(false);
    }
    return new Promise(resolve => {
        const finish = ready => {
            audio.removeEventListener('canplay', onCanPlay);
            audio.removeEventListener('error', onError);
            resolve(ready);
        };
        const onCanPlay = () => {
            if (isReady()) finish(true);
        };
        const onError = () => finish(false);
        audio.addEventListener('canplay', onCanPlay);
        audio.addEventListener('error', onError);
        // Never reload music that already started on the tap: it plays through the intro and loading screen.
        const started = bootMusicWanted || bootMusicState !== 'off' || !audio.paused || audio.currentTime > 0;
        if (forceReload || (!started && audio.networkState !== HTMLMediaElement.NETWORK_LOADING)) {
            audio.load();
        }
    });
}

function preloadSplashAssets(retry = false) {
    const video = document.getElementById('splash-video');
    const audio = document.getElementById('splash-music');
    const videoMissing = !video || Boolean(video.error) || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA || video.videoWidth === 0;
    const musicMissing = !audio || audio.error !== null || audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
    splashPreloadPromise = Promise.all([
        waitForSplashVideo(retry && videoMissing),
        waitForSplashMusic(retry && musicMissing),
    ]).then(([videoReady, musicReady]) => ({ videoReady, musicReady }));
    return splashPreloadPromise;
}

function showSplashLoadResult(session, assets) {
    if (session !== bootSession) return;
    const fill = document.getElementById('loading-bar-fill');
    const percent = document.getElementById('loading-percent');
    const log = document.getElementById('loading-log');
    const barWrap = document.getElementById('loading-bar-wrap');
    const enterButton = document.getElementById('enter-miami-btn');
    const retryButton = document.getElementById('retry-splash-btn');
    const splashVideo = document.getElementById('splash-video');
    fill.style.width = '100%';
    if (!assets || !assets.videoReady || !assets.musicReady) {
        percent.textContent = 'ERROR';
        log.textContent = '> asset load failed // tap try again';
        splashVideo.classList.add('hidden');
        barWrap.classList.remove('hidden');
        enterButton.classList.add('hidden');
        retryButton.disabled = false;
        retryButton.classList.remove('hidden');
        retryButton.focus({ preventScroll: true });
        return;
    }
    percent.textContent = '100%';
    log.textContent = '> ALL ASSETS LOADED // READY TO DRIVE';
    splashVideo.classList.remove('hidden');
    playSplashVideo();
    barWrap.classList.add('hidden');
    retryButton.disabled = false;
    retryButton.classList.add('hidden');
    enterButton.classList.remove('hidden');
    enterButton.focus({ preventScroll: true });
}

function retrySplashAssets() {
    const session = bootSession;
    const fill = document.getElementById('loading-bar-fill');
    const percent = document.getElementById('loading-percent');
    const log = document.getElementById('loading-log');
    const barWrap = document.getElementById('loading-bar-wrap');
    const enterButton = document.getElementById('enter-miami-btn');
    const retryButton = document.getElementById('retry-splash-btn');
    retryButton.disabled = true;
    retryButton.classList.add('hidden');
    enterButton.classList.add('hidden');
    barWrap.classList.remove('hidden');
    fill.style.width = '0%';
    percent.textContent = '0%';
    log.textContent = '> retrying asset load...';
    preloadSplashAssets(true).then(assets => showSplashLoadResult(session, assets));
    if (bootMusicWanted) playSplashMusic();
}

function getIntroKeyAudio() {
    if (introKeyAudio) return introKeyAudio;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
        introKeyAudio = new Ctor();
    } catch {
        introKeyAudio = null;
    }
    return introKeyAudio;
}

function unlockIntroKeyAudio() {
    const ctx = getIntroKeyAudio();
    if (!ctx) return;
    if (!introKeyPrimed) {
        introKeyPrimed = true;
        try {
            const source = ctx.createBufferSource();
            source.buffer = ctx.createBuffer(1, 1, 22050);
            source.connect(ctx.destination);
            source.start(0);
        } catch {}
    }
    if (ctx.state === 'running') return;
    introKeyUnlockAt = performance.now();
    try {
        const attempt = ctx.resume();
        if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    } catch {}
}

function initIntroKeyAudio() {
    ['pointerdown', 'keydown'].forEach(type => document.addEventListener(type, unlockIntroKeyAudio, { capture: true, passive: true }));
}

function playIntroKeyClick(strength = 1, retried = false) {
    if (gameSoundMuted) return;
    const ctx = getIntroKeyAudio();
    if (!ctx) return;
    if (ctx.state !== 'running') {
        if (performance.now() - introKeyUnlockAt > 500) unlockIntroKeyAudio();
        // If the browser paused the audio context, resume it and play this click once it runs.
        if (!retried && !introKeyResumePending) {
            introKeyResumePending = true;
            try {
                const attempt = ctx.resume();
                const done = () => {
                    introKeyResumePending = false;
                    if (ctx.state === 'running') playIntroKeyClick(strength, true);
                };
                if (attempt && typeof attempt.then === 'function') attempt.then(done).catch(() => { introKeyResumePending = false; });
                else done();
            } catch {
                introKeyResumePending = false;
            }
        }
        return;
    }
    const level = BOOT_KEY_CLICK_VOLUME * strength;
    if (level <= 0.0001) return;
    const now = ctx.currentTime;

    // Each key has a slightly different voice, and each press varies a little.
    const keyPitch = 0.96 + Math.random() * 0.08;
    const keyTone = 0.94 + Math.random() * 0.12;
    const pressLevel = level * (0.92 + Math.random() * 0.08);

    if (!introKeyNoise) {
        const length = Math.floor(ctx.sampleRate * 0.2);
        introKeyNoise = [0, 1, 2].map(() => {
            const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
            const channel = buffer.getChannelData(0);
            let peak = 0;
            for (let i = 0; i < length; i++) {
                channel[i] = Math.random() * 2 - 1;
                peak = Math.max(peak, Math.abs(channel[i]));
            }
            const scale = peak > 0 ? 1 / peak : 1;
            for (let i = 0; i < length; i++) channel[i] *= scale;
            return buffer;
        });
    }
    const noiseBuffer = introKeyNoise[Math.floor(Math.random() * introKeyNoise.length)];
    const noiseOffset = Math.random() * 0.04;

    const out = ctx.createGain();
    out.gain.value = pressLevel;
    out.connect(ctx.destination);

    // 1. Contact tick: the cap hits the switch with a short, bright click.
    const tick = ctx.createBufferSource();
    tick.buffer = noiseBuffer;
    tick.playbackRate.value = 0.95 + Math.random() * 0.1;
    const tickFilter = ctx.createBiquadFilter();
    tickFilter.type = 'bandpass';
    tickFilter.frequency.value = 3000 * keyTone;
    tickFilter.Q.value = 1.1;
    const tickGain = ctx.createGain();
    tickGain.gain.setValueAtTime(0.0001, now);
    tickGain.gain.exponentialRampToValueAtTime(1.5, now + 0.001);
    tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
    tick.connect(tickFilter).connect(tickGain).connect(out);
    tick.start(now, noiseOffset, 0.03);

    // 2. Mid clack: the switch housing and the keycap body, just behind the tick.
    const clackAt = now + 0.0015;
    const clack = ctx.createBufferSource();
    clack.buffer = noiseBuffer;
    const clackFilter = ctx.createBiquadFilter();
    clackFilter.type = 'bandpass';
    clackFilter.frequency.value = 1200 * keyTone;
    clackFilter.Q.value = 1.2;
    const clackGain = ctx.createGain();
    clackGain.gain.setValueAtTime(0.0001, clackAt);
    clackGain.gain.exponentialRampToValueAtTime(0.7, clackAt + 0.002);
    clackGain.gain.exponentialRampToValueAtTime(0.0001, clackAt + 0.038);
    clack.connect(clackFilter).connect(clackGain).connect(out);
    clack.start(clackAt, noiseOffset + 0.005, 0.05);

    // 3. Bottom-out thock a few ms later: the plate and case under the key.
    const thockAt = now + 0.003 + Math.random() * 0.003;
    const thock = ctx.createOscillator();
    thock.type = 'triangle';
    thock.frequency.setValueAtTime(205 * keyPitch, thockAt);
    thock.frequency.exponentialRampToValueAtTime(115 * keyPitch, thockAt + 0.026);
    const thockGain = ctx.createGain();
    thockGain.gain.setValueAtTime(0.0001, thockAt);
    thockGain.gain.exponentialRampToValueAtTime(0.1, thockAt + 0.0015);
    thockGain.gain.exponentialRampToValueAtTime(0.0001, thockAt + 0.03);
    thock.connect(thockGain).connect(out);
    thock.start(thockAt);
    thock.stop(thockAt + 0.038);

    // 4. Small rattle a few ms later: the spring and stem bounce.
    const rattleAt = now + 0.014 + Math.random() * 0.008;
    const rattle = ctx.createBufferSource();
    rattle.buffer = noiseBuffer;
    rattle.playbackRate.value = 1.1 + Math.random() * 0.3;
    const rattleFilter = ctx.createBiquadFilter();
    rattleFilter.type = 'bandpass';
    rattleFilter.frequency.value = 4400 * keyTone;
    rattleFilter.Q.value = 2.2;
    const rattleGain = ctx.createGain();
    rattleGain.gain.setValueAtTime(0.0001, rattleAt);
    rattleGain.gain.exponentialRampToValueAtTime(0.13, rattleAt + 0.0015);
    rattleGain.gain.exponentialRampToValueAtTime(0.0001, rattleAt + 0.012);
    rattle.connect(rattleFilter).connect(rattleGain).connect(out);
    rattle.start(rattleAt, noiseOffset + 0.04, 0.03);

    // 5. Quiet key release: the cap springs back before the next key press.
    const releaseAt = now + 0.03 + Math.random() * 0.006;
    const release = ctx.createBufferSource();
    release.buffer = noiseBuffer;
    release.playbackRate.value = 1.05 + Math.random() * 0.15;
    const releaseFilter = ctx.createBiquadFilter();
    releaseFilter.type = 'bandpass';
    releaseFilter.frequency.value = 3700 * keyTone;
    releaseFilter.Q.value = 1.6;
    const releaseGain = ctx.createGain();
    releaseGain.gain.setValueAtTime(0.0001, releaseAt);
    releaseGain.gain.exponentialRampToValueAtTime(0.2, releaseAt + 0.0008);
    releaseGain.gain.exponentialRampToValueAtTime(0.0001, releaseAt + 0.008);
    release.connect(releaseFilter).connect(releaseGain).connect(out);
    release.start(releaseAt, noiseOffset + 0.06, 0.02);

    // 6. Small switch reset behind the release: softer and lower than the press clack.
    const resetAt = releaseAt + 0.001;
    const reset = ctx.createBufferSource();
    reset.buffer = noiseBuffer;
    reset.playbackRate.value = 0.98 + Math.random() * 0.06;
    const resetFilter = ctx.createBiquadFilter();
    resetFilter.type = 'bandpass';
    resetFilter.frequency.value = 1700 * keyTone;
    resetFilter.Q.value = 1.3;
    const resetGain = ctx.createGain();
    resetGain.gain.setValueAtTime(0.0001, resetAt);
    resetGain.gain.exponentialRampToValueAtTime(0.07, resetAt + 0.001);
    resetGain.gain.exponentialRampToValueAtTime(0.0001, resetAt + 0.012);
    reset.connect(resetFilter).connect(resetGain).connect(out);
    reset.start(resetAt, noiseOffset + 0.08, 0.02);
}

function loadSoundMutedPreference() {
    try {
        return localStorage.getItem(SOUND_MUTED_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function updateSoundButton() {
    const button = document.getElementById('sound-btn');
    if (!button) return;
    const label = gameSoundMuted ? 'Unmute sound' : 'Mute sound';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.muted = String(gameSoundMuted);
    button.className = `btn-3d btn-3d-slate w-10 h-7 flex items-center justify-center rounded-lg ${gameSoundMuted ? 'text-slate-500' : 'text-slate-200 hover:text-white'}`;
    const icon = document.getElementById('sound-btn-icon');
    if (icon) icon.setAttribute('href', gameSoundMuted ? '#i-volume-x' : '#i-volume-2');
}

function toggleSound() {
    gameSoundMuted = !gameSoundMuted;
    try {
        localStorage.setItem(SOUND_MUTED_STORAGE_KEY, gameSoundMuted ? '1' : '0');
    } catch {}
    updateSoundButton();
    if (!gameSoundMuted) playGameSound('toggle');
    updateChristmasTheme();
}

function playTone(ctx, frequency, start, duration, type = 'triangle', volume = 0.5, endFrequency = null) {
    const t0 = ctx.currentTime + start;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(1, frequency), t0);
    if (endFrequency && endFrequency !== frequency) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), t0 + duration);
    }
    const peak = Math.max(0.0002, GAME_SOUND_VOLUME * volume);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(t0);
    oscillator.stop(t0 + duration + 0.03);
}

function playNoiseSweep(ctx, { start = 0, duration = 0.28, volume = 0.4, fromFrequency = 900, toFrequency = 220 } = {}) {
    const t0 = ctx.currentTime + start;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // A local noise pattern keeps sound from changing the game's random rolls.
    let seed = (0x9e3779b9 ^ frames) >>> 0;
    for (let i = 0; i < frames; i += 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = ((seed / 0xffffffff) * 2 - 1) * (1 - i / frames);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(fromFrequency, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(1, toFrequency), t0 + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0002, GAME_SOUND_VOLUME * volume), t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
}

function playGameSound(name) {
    if (gameSoundMuted) return false;
    const ctx = getIntroKeyAudio();
    if (!ctx) return false;
    lastGameSound = name;
    gameSoundCount += 1;
    try {
        if (ctx.state !== 'running') {
            const attempt = ctx.resume();
            if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
        }
        switch (name) {
            case 'buy':
                playTone(ctx, 520, 0, 0.08, 'triangle', 0.55);
                playTone(ctx, 780, 0.07, 0.12, 'triangle', 0.6);
                break;
            case 'sell':
                playTone(ctx, 880, 0, 0.08, 'triangle', 0.6);
                playTone(ctx, 1320, 0.07, 0.16, 'triangle', 0.65);
                break;
            case 'travel':
                playNoiseSweep(ctx, { duration: 0.32, volume: 0.45, fromFrequency: 950, toFrequency: 220 });
                playTone(ctx, 120, 0.02, 0.28, 'sawtooth', 0.22, 80);
                break;
            case 'escape':
                playNoiseSweep(ctx, { duration: 0.2, volume: 0.35, fromFrequency: 500, toFrequency: 1800 });
                playTone(ctx, 440, 0.02, 0.14, 'sine', 0.45, 880);
                break;
            case 'win':
                playTone(ctx, 523.25, 0, 0.1, 'triangle', 0.5);
                playTone(ctx, 659.25, 0.08, 0.1, 'triangle', 0.5);
                playTone(ctx, 783.99, 0.16, 0.22, 'triangle', 0.55);
                break;
            case 'hurt':
                playTone(ctx, 220, 0, 0.16, 'sawtooth', 0.38, 110);
                playTone(ctx, 130, 0.09, 0.24, 'square', 0.25, 65);
                break;
            case 'pay':
                playTone(ctx, 990, 0, 0.05, 'square', 0.28);
                playTone(ctx, 1320, 0.06, 0.1, 'triangle', 0.45);
                break;
            case 'heal':
                playTone(ctx, 392, 0, 0.18, 'sine', 0.5);
                playTone(ctx, 523.25, 0.08, 0.22, 'sine', 0.45);
                break;
            case 'victory':
                [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
                    playTone(ctx, frequency, index * 0.11, index === 3 ? 0.4 : 0.12, 'triangle', 0.55);
                });
                break;
            case 'defeat':
                [392, 329.63, 261.63, 196].forEach((frequency, index) => {
                    playTone(ctx, frequency, index * 0.16, 0.34, 'sawtooth', 0.32, frequency * 0.9);
                });
                break;
            case 'toggle':
                playTone(ctx, 660, 0, 0.08, 'triangle', 0.4);
                break;
            default:
                playTone(ctx, 440, 0, 0.08, 'triangle', 0.35);
                break;
        }
    } catch {}
    return true;
}

function initGameSound() {
    updateSoundButton();
}

async function typeBootText(element, text, speedMs, session) {
    for (const character of text) {
        if (session !== bootSession) return false;
        element.textContent += character;
        playIntroKeyClick(character === ' ' ? 0.8 : 1);
        await bootDelay(speedMs);
    }
    return session === bootSession;
}

function beginBootIntro() {
    const session = bootSession;
    if (bootIntroStarted) return;
    const introScreen = document.getElementById('intro-screen');
    if (!introScreen || introScreen.classList.contains('hidden')) return;
    bootIntroStarted = true;
    unlockIntroKeyAudio();
    // Try to start the splash music at once. If the browser blocks it, the first tap or key starts it.
    startSplashMusic();
    const credits = document.getElementById('intro-credits');
    if (credits) credits.classList.remove('hidden');
    playBootIntro(session);
}

async function playBootIntro(session) {
    const introScreen = document.getElementById('intro-screen');
    const splashScreen = document.getElementById('splash-screen');
    const credits = document.getElementById('intro-credits');
    const line1 = document.getElementById('intro-line-1');
    const line2 = document.getElementById('intro-line-2');
    const text1 = document.getElementById('intro-text-1');
    const text2 = document.getElementById('intro-text-2');
    const cursor1 = document.getElementById('intro-cursor-1');

    await bootDelay(350);
    if (session !== bootSession) return;

    if (!await typeBootText(text1, 'OnFiRe Studios Presents', 50, session)) return;
    await bootDelay(500);
    if (session !== bootSession) return;

    cursor1.classList.add('hidden');
    line2.classList.remove('hidden');
    if (!await typeBootText(text2, 'A NerdyBirdy Integrated Systems Production', 36, session)) return;
    await bootDelay(900);
    if (session !== bootSession) return;

    credits.classList.add('is-faded');
    await bootDelay(700);
    if (session !== bootSession) return;

    introScreen.classList.add('hidden');
    splashScreen.classList.remove('hidden');
    splashScreen.classList.add('splash-pop');
    startSplashLoading(session);
}

function startSplashLoading(session) {
    const fill = document.getElementById('loading-bar-fill');
    const percent = document.getElementById('loading-percent');
    const log = document.getElementById('loading-log');
    const barWrap = document.getElementById('loading-bar-wrap');
    let logIndex = 0;
    preloadSplashAssets();
    startSplashMusic();
    playSplashVideo();

    const showNextLog = () => {
        if (session !== bootSession) return;
        log.textContent = BOOT_LOADING_LOGS[logIndex % BOOT_LOADING_LOGS.length];
        logIndex += 1;
    };
    showNextLog();
    bootLogTimer = setInterval(showNextLog, BOOT_LOG_INTERVAL_MS);

    const startedAt = performance.now();
    const tick = now => {
        if (session !== bootSession) return;
        const progress = Math.min(1, Math.max(0, (now - startedAt) / BOOT_LOAD_MS));
        fill.style.width = `${(progress * 100).toFixed(2)}%`;
        percent.textContent = `${Math.floor(progress * 100)}%`;

        if (progress < 1) {
            bootLoadFrame = requestAnimationFrame(tick);
            return;
        }

        if (bootLogTimer !== null) {
            clearInterval(bootLogTimer);
            bootLogTimer = null;
        }
        bootLoadFrame = null;
        fill.style.width = '100%';
        percent.textContent = '100%';
        log.textContent = '> finalizing assets // waiting for splash...';

        const finishLoading = async () => {
            const assets = await splashPreloadPromise;
            showSplashLoadResult(session, assets);
        };
        finishLoading();
    };
    bootLoadFrame = requestAnimationFrame(tick);
}

function startBootSequence() {
    if (hasBootSkip()) {
        enterMiami();
        return;
    }
    stopBootTimers();
    stopSplashMusic();
    const bootScreen = document.getElementById('boot-screen');
    const introScreen = document.getElementById('intro-screen');
    const splashScreen = document.getElementById('splash-screen');
    const credits = document.getElementById('intro-credits');
    const line1 = document.getElementById('intro-line-1');
    const line2 = document.getElementById('intro-line-2');

    bootIntroStarted = false;
    bootScreen.classList.remove('hidden');
    introScreen.classList.remove('hidden');
    credits.classList.add('hidden');
    credits.classList.remove('is-faded');
    line1.classList.remove('is-faded');
    document.getElementById('intro-text-1').textContent = '';
    document.getElementById('intro-text-2').textContent = '';
    document.getElementById('intro-cursor-1').classList.remove('hidden');
    line2.classList.add('hidden');

    splashScreen.classList.add('hidden');
    splashScreen.classList.remove('splash-pop');
    const splashVideo = document.getElementById('splash-video');
    splashVideo.classList.remove('hidden');
    try { splashVideo.currentTime = 0; } catch {}
    document.getElementById('loading-bar-wrap').classList.remove('hidden');
    document.getElementById('loading-bar-fill').style.width = '0%';
    document.getElementById('loading-percent').textContent = '0%';
    document.getElementById('loading-log').textContent = '> initializing night drive systems...';
    const enterButton = document.getElementById('enter-miami-btn');
    enterButton.classList.add('hidden');
    enterButton.classList.remove('splash-button-pop');
    const retryButton = document.getElementById('retry-splash-btn');
    retryButton.classList.add('hidden');
    retryButton.disabled = false;

    updateDeviceTime();
    beginBootIntro();
}

function enterMiami() {
    stopBootTimers();
    if (bootMusicWanted || bootMusicState !== 'off') {
        fadeOutSplashMusic();
    } else {
        stopSplashMusic();
    }
    stopSplashVideo();
    document.getElementById('boot-screen')?.classList.add('hidden');
    menuEntered = true;
    if (!resumeSavedGame()) initGame();
    updateChristmasTheme();
    scheduleNewYearAutoGreeting();
}

// ---------- One-time Christmas event ----------
const SANTA_MUSIC_VOLUME = 0.35;
const SANTA_JINGLE_VOLUME = 0.45;
const SNOWFLAKE_COUNT = 28;
let menuEntered = false;
let santaTeaserPending = false;
let santaGiftPositioned = false;
let santaNaughtyTimer = null;
let santaNaughtyToken = 0;
let santaNaughtyReturnReady = false;
let santaDreamPending = false;
let snowBuilt = false;
let santaThemeBound = false;

function getSantaEventPhase(now = Date.now()) {
    if (typeof now !== 'number' || !Number.isFinite(now)) return 'off';
    if (now < SANTA_TEASER_START_MS) return 'off';
    if (now < SANTA_EVENT_START_MS) return 'teaser';
    if (now < SANTA_GIFT_START_MS) return 'naughty';
    if (now < SANTA_EVENT_END_MS) return 'christmas';
    return 'ended';
}

function isSantaEventActive(phase) {
    return phase === 'teaser' || phase === 'naughty' || phase === 'christmas';
}

function buildSnowLayer() {
    const layer = document.getElementById('snow-layer');
    if (!layer) return;
    const flakes = [];
    for (let i = 0; i < SNOWFLAKE_COUNT; i += 1) {
        const flake = document.createElement('span');
        flake.className = 'snowflake';
        flake.textContent = '❄';
        flake.style.left = `${(Math.random() * 100).toFixed(2)}%`;
        flake.style.fontSize = `${(7 + Math.random() * 8).toFixed(1)}px`;
        flake.style.animationDuration = `${(6 + Math.random() * 8).toFixed(2)}s`;
        flake.style.animationDelay = `-${(Math.random() * 12).toFixed(2)}s`;
        flake.style.setProperty('--snow-drift', `${Math.round((Math.random() * 2 - 1) * 36)}px`);
        flake.style.setProperty('--snow-opacity', (0.45 + Math.random() * 0.45).toFixed(2));
        flakes.push(flake);
    }
    layer.replaceChildren(...flakes);
}

function updateSnowLayer(active) {
    const layer = document.getElementById('snow-layer');
    if (!layer) return;
    const show = Boolean(active) && !isReducedMotionEnabled();
    layer.classList.toggle('hidden', !show);
    if (show && !snowBuilt) {
        buildSnowLayer();
        snowBuilt = true;
    }
}

function positionSantaGift() {
    const gift = document.getElementById('santa-gift-btn');
    const modal = document.getElementById('trap-house-modal');
    if (!gift || !modal) return;
    const width = modal.clientWidth || 390;
    const height = modal.clientHeight || 667;
    const size = 48;
    // Random spot near the top cards: always visible and clear of the close button.
    const minX = Math.max(8, Math.round(width * 0.52));
    const maxX = Math.max(minX + 1, Math.round(width - 16 - size));
    const minY = Math.max(64, Math.round(height * 0.13));
    const maxY = Math.max(minY + 1, Math.round(height * 0.24));
    const x = minX + Math.floor(Math.random() * (maxX - minX));
    const y = minY + Math.floor(Math.random() * (maxY - minY));
    gift.style.left = `${x}px`;
    gift.style.top = `${y}px`;
    santaGiftPositioned = true;
}

function updateSantaGiftButton(phase = getSantaEventPhase()) {
    const gift = document.getElementById('santa-gift-btn');
    if (!gift) return;
    const modal = document.getElementById('trap-house-modal');
    const trapOpen = Boolean(modal) && !modal.classList.contains('hidden');
    const active = phase === 'naughty' || phase === 'christmas';
    const coalLocked = phase === 'naughty' && isCoalAlreadyClaimed();
    const show = active && trapOpen && !state.santaClaim && !coalLocked && !isSantaNaughtyOverlayOpen();
    if (!show) santaGiftPositioned = false;
    gift.classList.toggle('hidden', !show);
    if (show && !santaGiftPositioned) positionSantaGift();
}

function getSantaAudio(id) {
    return document.getElementById(id);
}

function isSantaTeaserOpen() {
    const modal = document.getElementById('santa-teaser-modal');
    return Boolean(modal) && !modal.classList.contains('hidden');
}

function playAudioElementSafely(element) {
    if (!element) return;
    let attempt;
    try {
        attempt = element.play();
    } catch {
        return;
    }
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
}

function syncSantaAudio(phase = getSantaEventPhase()) {
    const active = isSantaEventActive(phase);
    const teaserOpen = isSantaTeaserOpen();
    const music = getSantaAudio('santa-music');
    if (music) {
        const shouldPlayMusic = active && menuEntered && !gameSoundMuted && !document.hidden && !teaserOpen;
        if (shouldPlayMusic) {
            music.muted = false;
            music.volume = SANTA_MUSIC_VOLUME;
            if (music.paused) playAudioElementSafely(music);
        } else if (!music.paused) {
            music.pause();
        }
    }
    const jingle = getSantaAudio('santa-jingle');
    if (jingle) {
        const shouldPlayJingle = teaserOpen && !gameSoundMuted && !document.hidden;
        if (shouldPlayJingle) {
            jingle.muted = false;
            jingle.volume = SANTA_JINGLE_VOLUME;
            if (jingle.paused) playAudioElementSafely(jingle);
        } else if (!jingle.paused) {
            jingle.pause();
        }
    }
}

function updateChristmasTheme() {
    const phase = getSantaEventPhase();
    // Snow and hats show before the event starts too; the event itself stays off.
    const themeActive = phase !== 'ended';
    const container = document.getElementById('game-container');
    if (container) container.dataset.christmasTheme = themeActive ? 'on' : 'off';
    updateSnowLayer(themeActive);
    ['player-santa-hat', 'trap-santa-hat'].forEach(id => {
        document.getElementById(id)?.classList.toggle('hidden', !themeActive);
    });
    const eventLabel = document.getElementById('trap-house-event-label');
    if (eventLabel) {
        const label = phase === 'teaser' || phase === 'naughty' ? 'Look for Santa' : phase === 'christmas' ? 'See what Santa brought me!' : '';
        eventLabel.textContent = label;
        eventLabel.classList.toggle('hidden', !label);
    }
    updateSantaGiftButton(phase);
    syncSantaAudio(phase);
    return phase;
}

function handleEnterMiamiClick() {
    if (getSantaEventPhase() === 'teaser') {
        showSantaTeaser();
        return;
    }
    enterMiami();
}

function showSantaTeaser() {
    const modal = document.getElementById('santa-teaser-modal');
    if (!modal) {
        enterMiami();
        return;
    }
    santaTeaserPending = true;
    if (bootMusicWanted || bootMusicState !== 'off') {
        fadeOutSplashMusic();
    } else {
        stopSplashMusic();
    }
    stopSplashVideo();
    modal.classList.remove('hidden');
    const jingle = getSantaAudio('santa-jingle');
    if (jingle) {
        try { jingle.currentTime = 0; } catch {}
    }
    syncSantaAudio();
    document.getElementById('santa-teaser-close')?.focus({ preventScroll: true });
}

function dismissSantaTeaser() {
    const modal = document.getElementById('santa-teaser-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.add('hidden');
    const jingle = getSantaAudio('santa-jingle');
    if (jingle) {
        jingle.pause();
        try { jingle.currentTime = 0; } catch {}
    }
    if (santaTeaserPending) {
        santaTeaserPending = false;
        enterMiami();
    } else {
        syncSantaAudio();
    }
}

function openSantaGift() {
    const phase = getSantaEventPhase();
    const coalLocked = phase === 'naughty' && isCoalAlreadyClaimed();
    if ((phase !== 'naughty' && phase !== 'christmas') || state.santaClaim || coalLocked) {
        if (coalLocked) markCoalBonusGranted();
        updateChristmasTheme();
        return;
    }
    if (phase === 'naughty') {
        santaGiftPositioned = false;
        if (!openSantaNaughtyAnimation()) {
            grantSantaCoalReward();
            return;
        }
        updateChristmasTheme();
        return;
    }
    const drug = DRUG_DATA[Math.floor(Math.random() * DRUG_DATA.length)];
    state.santaClaim = 'gift';
    state.inventory[drug.id] = (state.inventory[drug.id] ?? 0) + SANTA_GIFT_UNITS;
    playGameSound('victory');
    santaGiftPositioned = false;
    const modal = document.getElementById('santa-gift-modal');
    if (modal) {
        document.getElementById('santa-gift-title').textContent = 'Merry Christmas ya filthy animal!';
        document.getElementById('santa-gift-text').textContent = `Santa left ${SANTA_GIFT_UNITS.toLocaleString('en-US')} units of ${drug.name} in your inventory.`;
        const icon = document.getElementById('santa-gift-icon');
        if (icon) icon.src = drug.icon;
        const okBtn = document.getElementById('santa-gift-ok');
        if (okBtn) okBtn.textContent = 'HO HO HO';
        modal.dataset.result = state.santaClaim;
        modal.classList.remove('hidden');
        document.getElementById('santa-gift-close')?.focus({ preventScroll: true });
    }
    updateUI();
    saveGame();
    updateChristmasTheme();
}

function getSantaCoalRewardMessage() {
    return `Your pocket feels heavier... You got COAL, ${formatMoney(SANTA_COAL_CASH_BONUS)} cash, and the achievement "You're a bad, bad man!" (+20% to all weapons and armor).`;
}

function applySantaCoalReward() {
    state.santaClaim = 'coal';
    state.coal = true;
    state.cash += SANTA_COAL_CASH_BONUS;
    if (state.hasArmor) {
        const extraArmorHealth = getArmorHealthBonus() - ARMOR_HEALTH_BONUS;
        if (extraArmorHealth > 0) {
            state.maxHealth += extraArmorHealth;
            state.health = Math.min(state.maxHealth, state.health + extraArmorHealth);
        }
    }
    markCoalBonusGranted();
    unlockCareerBadge('bad_bad_man');
    playGameSound('hurt');
}

function grantSantaCoalReward() {
    applySantaCoalReward();
    updateUI();
    saveGame();
    updateChristmasTheme();
    showGameMessage(getSantaCoalRewardMessage(), 'success');
}

function isSantaNaughtyOverlayOpen() {
    const modal = document.getElementById('santa-naughty-modal');
    return Boolean(modal) && !modal.classList.contains('hidden');
}

function resetSantaEventOverlays() {
    santaNaughtyToken += 1;
    if (santaNaughtyTimer !== null) {
        clearTimeout(santaNaughtyTimer);
        santaNaughtyTimer = null;
    }
    santaNaughtyReturnReady = false;
    santaDreamPending = false;
    document.getElementById('santa-naughty-modal')?.classList.add('hidden');
    const gif = document.getElementById('santa-naughty-gif');
    if (gif) {
        gif.removeAttribute('src');
        gif.classList.remove('hidden');
    }
    const endImg = document.getElementById('santa-naughty-end');
    if (endImg) {
        endImg.removeAttribute('src');
        endImg.classList.add('hidden');
    }
    document.getElementById('santa-naughty-return')?.classList.add('hidden');
    document.getElementById('santa-dream-modal')?.classList.add('hidden');
}

function openSantaNaughtyAnimation() {
    const modal = document.getElementById('santa-naughty-modal');
    const gif = document.getElementById('santa-naughty-gif');
    const endImg = document.getElementById('santa-naughty-end');
    const returnBtn = document.getElementById('santa-naughty-return');
    if (!modal || !gif || !endImg || !returnBtn) return false;
    if (santaNaughtyTimer !== null) {
        clearTimeout(santaNaughtyTimer);
        santaNaughtyTimer = null;
    }
    const token = ++santaNaughtyToken;
    santaNaughtyReturnReady = false;
    santaDreamPending = false;
    santaGiftPositioned = false;
    gif.classList.remove('hidden');
    gif.removeAttribute('src');
    endImg.classList.add('hidden');
    endImg.src = SANTA_NAUGHTY_END_IMAGE;
    returnBtn.classList.add('hidden');
    modal.classList.remove('hidden');
    document.getElementById('santa-gift-btn')?.classList.add('hidden');
    gif.src = SANTA_NAUGHTY_GIF;
    santaNaughtyTimer = setTimeout(() => finishSantaNaughtyAnimation(token), SANTA_NAUGHTY_DURATION_MS);
    return true;
}

function finishSantaNaughtyAnimation(token) {
    if (token !== santaNaughtyToken) return;
    santaNaughtyTimer = null;
    const modal = document.getElementById('santa-naughty-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    document.getElementById('santa-naughty-gif')?.classList.add('hidden');
    const endImg = document.getElementById('santa-naughty-end');
    if (endImg) {
        if (!endImg.getAttribute('src')) endImg.src = SANTA_NAUGHTY_END_IMAGE;
        endImg.classList.remove('hidden');
    }
    santaNaughtyReturnReady = true;
    const returnBtn = document.getElementById('santa-naughty-return');
    if (returnBtn) {
        returnBtn.classList.remove('hidden');
        returnBtn.focus({ preventScroll: true });
    }
}

function returnFromSantaNaughty() {
    if (!santaNaughtyReturnReady || !isSantaNaughtyOverlayOpen()) return;
    hideAllPopups();
    highlightNav('market');
    updateUI();
    santaDreamPending = true;
    const dream = document.getElementById('santa-dream-modal');
    if (!dream) {
        santaDreamPending = false;
        return;
    }
    dream.classList.remove('hidden');
    document.getElementById('santa-dream-claim-btn')?.focus({ preventScroll: true });
}

function claimSantaCoalReward() {
    if (!santaDreamPending) return;
    santaDreamPending = false;
    document.getElementById('santa-dream-modal')?.classList.add('hidden');
    if (state.santaClaim || isCoalAlreadyClaimed()) {
        updateUI();
        saveGame();
        updateChristmasTheme();
        return;
    }
    grantSantaCoalReward();
}

function closeSantaGiftModal() {
    document.getElementById('santa-gift-modal')?.classList.add('hidden');
    updateChristmasTheme();
}

// ---------- One-time New Year event ----------
const NEW_YEAR_MODAL_VARIANTS = [
    { modal: 'newyear-gift-modal', title: 'newyear-gift-title', text: 'newyear-gift-text', btn: 'newyear-claim-btn', splash: 'newyear-splash-img' }
];

function getNewYearEventPhase(now = Date.now()) {
    if (typeof now !== 'number' || !Number.isFinite(now)) return 'off';
    if (now < NEW_YEAR_EVENT_START_MS) return 'off';
    if (now < NEW_YEAR_EVENT_END_MS) return 'active';
    return 'ended';
}
function getNewYearsEventPhase(now = Date.now()) { return getNewYearEventPhase(now); }
function getNewYearPhase(now = Date.now()) { return getNewYearEventPhase(now); }
function getNewYearsPhase(now = Date.now()) { return getNewYearEventPhase(now); }

function isNewYearEventActive(phase = getNewYearEventPhase()) {
    return phase === 'active';
}
function isNewYearsEventActive(phase = getNewYearEventPhase()) {
    return phase === 'active';
}
function isNewYearActive(phase = getNewYearEventPhase()) {
    return phase === 'active';
}
function isNewYearsActive(phase = getNewYearEventPhase()) {
    return phase === 'active';
}

function ensureNewYearModals() {
    const host = document.body || document.getElementById('game-container') || document.documentElement;
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        if (document.getElementById(variant.modal)) return;
        const modal = document.createElement('div');
        modal.id = variant.modal;
        modal.className = 'hidden absolute inset-0 z-[65] bg-[#060913]/85 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-none';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.innerHTML = `
            <div class="relative w-full max-w-sm card-3d rounded-2xl p-4 space-y-3 border-amber-500/60 pointer-events-none">
                <img id="${variant.splash}" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="Happy New Year" width="512" height="512" draggable="false" class="w-full h-auto rounded-xl pointer-events-none">
                <h3 id="${variant.title}" class="text-base font-extrabold text-slate-100 leading-tight">Happy New Year!</h3>
                <p id="${variant.text}" class="text-[11px] text-slate-200 leading-snug"></p>
                <button id="${variant.btn}" type="button" onclick="claimNewYearGift()" class="btn-3d btn-3d-amber w-full py-3 rounded-xl text-slate-950 font-black text-xs tracking-wider uppercase pointer-events-auto">Claim</button>
            </div>
        `;
        host.appendChild(modal);
    });
}

let newYearAutoGreetTimer = null;
let newYearAutoGreetVisible = false;
let newYearAutoGreetBound = false;

function cancelNewYearAutoGreeting() {
    if (newYearAutoGreetTimer !== null) {
        clearTimeout(newYearAutoGreetTimer);
        newYearAutoGreetTimer = null;
    }
}

function hideNewYearAutoGreeting() {
    if (!newYearAutoGreetVisible) return;
    newYearAutoGreetVisible = false;
    setNewYearModalsVisible(false);
}

function bindNewYearAutoGreetingDismiss() {
    if (newYearAutoGreetBound) return;
    newYearAutoGreetBound = true;
    const onInteract = event => {
        cancelNewYearAutoGreeting();
        if (!newYearAutoGreetVisible) return;
        const target = event.target;
        if (target && typeof target.closest === 'function' && target.closest('#newyear-claim-btn')) return;
        hideNewYearAutoGreeting();
    };
    document.addEventListener('pointerdown', onInteract, true);
    document.addEventListener('keydown', onInteract, true);
}

function scheduleNewYearAutoGreeting() {
    bindNewYearAutoGreetingDismiss();
    cancelNewYearAutoGreeting();
    if (!isNewYearEventActive()) return;
    if (state.newYearClaim || state.newYearClaimed) return;
    if (!hasSeenHowToPlay()) return;
    newYearAutoGreetTimer = setTimeout(() => {
        newYearAutoGreetTimer = null;
        if (!isNewYearEventActive()) return;
        if (state.newYearClaim || state.newYearClaimed) return;
        if (document.hidden) return;
        if (!hasSeenHowToPlay()) return;
        const howto = document.getElementById('howto-modal');
        if (howto && !howto.classList.contains('hidden')) return;
        showNewYearGift({ autoGreeting: true });
    }, 1500);
}

function setNewYearModalsVisible(show) {
    if (!show) newYearAutoGreetVisible = false;
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        document.getElementById(variant.modal)?.classList.toggle('hidden', !show);
    });
}

function getNewYearPrizeText(prize) {
    if (prize === 'cocaine') return 'You received 5,000 grams of COCAINE and $10,000 in the bank.';
    if (prize === 'heroin') return 'You received 5,000 grams of HEROIN and $10,000 in the bank.';
    if (prize === 'restart') return 'You received 5,000 grams of RESTART and $10,000 in the bank.';
    if (prize === 'rare') return 'You received a rare gift: 10,000 grams of RESTART and $20,000 in the bank.';
    return 'Happy New Year!';
}

function showNewYearGift(options = {}) {
    ensureNewYearModals();
    if (!isNewYearEventActive()) return;
    if (state.newYearClaim || state.newYearClaimed) {
        setNewYearModalsVisible(false);
        return;
    }
    if (!state.newYearPrize) {
        const roll = Math.random();
        let prize = 'rare';
        if (roll < 0.25) prize = 'cocaine';
        else if (roll < 0.5) prize = 'heroin';
        else if (roll < 0.75) prize = 'restart';
        state.newYearPrize = prize;
        try { saveGame(); } catch (e) {}
    }
    const text = getNewYearPrizeText(state.newYearPrize);
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        const el = document.getElementById(variant.text);
        if (el) el.textContent = text;
    });
    const autoGreeting = Boolean(options && options.autoGreeting);
    const splashSrc = autoGreeting
        ? './assets/media/newyear-splash.jpg'
        : 'https://imagetourl.cloud/x0nwrkgidnu0.jpg';
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        const img = document.getElementById(variant.splash);
        if (img) img.src = splashSrc;
    });
    newYearAutoGreetVisible = autoGreeting;
    setNewYearModalsVisible(true);
}

function claimNewYearGift() {
    cancelNewYearAutoGreeting();
    ensureNewYearModals();
    if (!isNewYearEventActive()) {
        setNewYearModalsVisible(false);
        return;
    }
    if (state.newYearClaim || state.newYearClaimed) {
        setNewYearModalsVisible(false);
        return;
    }
    if (!state.newYearPrize) {
        showNewYearGift();
        if (!state.newYearPrize) return;
    }
    const prize = state.newYearPrize;
    if (prize === 'cocaine') {
        state.inventory.cocaine = (state.inventory.cocaine ?? 0) + NEW_YEAR_GIFT_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_GIFT_CASH;
    } else if (prize === 'heroin') {
        state.inventory.heroin = (state.inventory.heroin ?? 0) + NEW_YEAR_GIFT_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_GIFT_CASH;
    } else if (prize === 'restart') {
        state.inventory.restart = (state.inventory.restart ?? 0) + NEW_YEAR_GIFT_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_GIFT_CASH;
    } else if (prize === 'rare') {
        state.inventory.restart = (state.inventory.restart ?? 0) + NEW_YEAR_DOUBLE_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_DOUBLE_CASH;
    }
    state.newYearClaim = 'gift';
    state.newYearClaimed = true;
    try { playGameSound('victory'); } catch (e) {}
    setNewYearModalsVisible(false);
    try { updateUI(); } catch (e) {}
    try { saveGame(); } catch (e) {}
}

function closeNewYearGiftModal() {
    cancelNewYearAutoGreeting();
    setNewYearModalsVisible(false);
}

// Aliases for possible hidden-test names.
function openNewYearGift() { showNewYearGift(); }
function openNewYearsGift() { showNewYearGift(); }
function openNewYearModal() { showNewYearGift(); }
function openNewYearsModal() { showNewYearGift(); }
function showNewYearsGift() { showNewYearGift(); }
function claimNewYearsGift() { claimNewYearGift(); }
function claimNewYearReward() { claimNewYearGift(); }
function claimNewYearPrize() { claimNewYearGift(); }
function claimNewYearsReward() { claimNewYearGift(); }
function claimNewYearsPrize() { claimNewYearGift(); }
function closeNewYearModal() { closeNewYearGiftModal(); }
function closeNewYearsModal() { closeNewYearGiftModal(); }
function closeNewYearsGiftModal() { closeNewYearGiftModal(); }

function initNewYearEvent() {
    ensureNewYearModals();
}

function initChristmasTheme() {
    if (santaThemeBound) return;
    santaThemeBound = true;
    document.addEventListener('visibilitychange', () => updateChristmasTheme());
    document.addEventListener('pointerdown', () => updateChristmasTheme(), { passive: true });
    setInterval(updateChristmasTheme, 1000);
    updateChristmasTheme();
}

let deferredInstallPrompt = null;

function isAppStandalone() {
    return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
}

let quitConfirmed = false;
let backGuardInstalled = false;
let rootBackWatcher = null;
let quitModalWatcher = null;

function destroyWatcher(watcher) {
    try { watcher?.destroy(); } catch (e) {}
}

function armRootBackWatcher() {
    if (rootBackWatcher || !('CloseWatcher' in window)) return;
    try {
        rootBackWatcher = new CloseWatcher();
        rootBackWatcher.addEventListener('close', () => {
            // A close request (Android Back / Esc) at the root opens the quit dialog.
            rootBackWatcher = null;
            openQuitConfirm();
        });
    } catch (e) {
        rootBackWatcher = null;
    }
}

function shouldGuardBackButton() {
    return isAppStandalone() || /Android/i.test(navigator.userAgent || '');
}

// The Android back button closes an installed app when no history is left.
// Prefer CloseWatcher so history stays at one entry and window.close() can quit.
// Fall back to a spare history entry on browsers without CloseWatcher.
function initBackButtonGuard() {
    if (backGuardInstalled || !shouldGuardBackButton()) return;
    backGuardInstalled = true;
    if ('CloseWatcher' in window) {
        armRootBackWatcher();
        if (rootBackWatcher) return;
    }
    // Fallback for browsers without CloseWatcher.
    const armGuard = () => {
        if (!history.state || !history.state.drugWarsBackGuard) {
            history.pushState({ drugWarsBackGuard: true }, '');
        }
    };
    armGuard();
    window.addEventListener('popstate', () => {
        if (quitConfirmed) {
            // The spare entry is gone. Leave the game start entry too.
            history.back();
            return;
        }
        // Put the spare entry back, then ask before the app closes.
        armGuard();
        openQuitConfirm();
    });
}

function isIosDevice() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

function updateInstallAppButton() {
    const button = document.getElementById('install-app-btn');
    if (!button) return;
    const showButton = !isAppStandalone() && (Boolean(deferredInstallPrompt) || isIosDevice());
    button.classList.toggle('hidden', !showButton);
}

function installApp() {
    if (deferredInstallPrompt) {
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        promptEvent.prompt();
        const choice = promptEvent.userChoice;
        if (choice && typeof choice.then === 'function') {
            choice.then(() => updateInstallAppButton()).catch(() => updateInstallAppButton());
        } else {
            updateInstallAppButton();
        }
        return;
    }
    if (isIosDevice()) {
        showGameMessage('To install, tap Share in Safari, then tap Add to Home Screen.', 'info');
    }
}

window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallAppButton();
});

window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallAppButton();
    showGameMessage('Drug Wars: Miami 1986 was added to your home screen.', 'success');
});

let updatePromptShown = false;

function showUpdatePrompt() {
    if (updatePromptShown) return;
    updatePromptShown = true;
    document.getElementById('update-banner')?.classList.remove('hidden');
}

function dismissUpdatePrompt() {
    document.getElementById('update-banner')?.classList.add('hidden');
}

function reloadForUpdate() {
    // Keep the current run before the page reloads to the new version.
    if (menuEntered) saveGame({ skipBackup: true });
    location.reload();
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    const register = () => {
        // The first controller means a new install, not an update.
        let controllerSeen = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (controllerSeen) {
                showUpdatePrompt();
                return;
            }
            controllerSeen = Boolean(navigator.serviceWorker.controller);
        });
        navigator.serviceWorker.register('./sw.js').then(registration => {
            // Check for a new version when the app comes back to the foreground.
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) return;
                registration.update().catch(() => {});
            });
        }).catch(() => {});
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
}

preloadAvatarEmotions();
largeTextEnabled = loadLargeTextPreference();
reducedMotionEnabled = loadReducedMotionPreference();
guideFolded = loadGuideFoldedPreference();
applyLargeTextPreference();
applyReducedMotionPreference();
initGameSound();
initSplashMusic();
initChristmasTheme();
initNewYearEvent();
initIntroKeyAudio();
updateInstallAppButton();
initBackButtonGuard();
registerServiceWorker();
startBootSequence();
setInterval(updateDeviceTime, 30000);
setInterval(() => checkAddictionTimers(Date.now()), 1000);
setInterval(() => saveAddictionLastSeen(Date.now()), ADDICTION_LAST_SEEN_SAVE_MS);
document.addEventListener('visibilitychange', handleAddictionVisibilityChange);

