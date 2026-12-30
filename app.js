import { FilesetResolver, ImageSegmenter } from './lib/mediapipe/vision_bundle.mjs';

let OUT_W = 1080;
let OUT_H = 1920;

const $ = (id) => document.getElementById(id);

// Elements
const outputCanvas = $('outputCanvas');
const outCtx = outputCanvas.getContext('2d');
const sourceVideo = $('sourceVideo');
const bgVideo = $('bgVideo');
const bgmAudio = $('bgmAudio');
const canvasFrame = $('canvasFrame');

// Fast low-res offscreen buffer for zero-lag blurred video backgrounds
const bgBlurMini = document.createElement('canvas');
bgBlurMini.width = 180;
bgBlurMini.height = 320;
const bgBlurMiniCtx = bgBlurMini.getContext('2d');

// Offscreen canvases for fast compositing
const bgCanvas = document.createElement('canvas');
bgCanvas.width = OUT_W;
bgCanvas.height = OUT_H;
const bgCtx = bgCanvas.getContext('2d');

const bgRawCanvas = document.createElement('canvas');
bgRawCanvas.width = OUT_W;
bgRawCanvas.height = OUT_H;
const bgRawCtx = bgRawCanvas.getContext('2d');

const fgCanvas = document.createElement('canvas');
const fgCtx = fgCanvas.getContext('2d');

const maskCanvas = document.createElement('canvas');
const maskCtx = maskCanvas.getContext('2d');

const maskSoftCanvas = document.createElement('canvas');
const maskSoftCtx = maskSoftCanvas.getContext('2d');

// Background Gallery Presets: 6 MO Constantine + 6 CS Constantine + 6 Real Madrid + 4 Home Sports + 5 Non-Studio Pro Scenes + 6 Broadcast Studios (33 total)
const STUDIO_GALLERY = [
  // MO Constantine (MOC - البيضاء والزرقاء) Exclusive Backgrounds (6)
  { id: 'moc_bridges', label: 'جسور الموك', cat: 'moc', src: './assets/moc_bridges_studio.jpg' },
  { id: 'moc_studio', label: 'استوديو الموك', cat: 'moc', src: './assets/moc_studio_royal.jpg' },
  { id: 'moc_tunnel', label: 'نفق بن عبد المالك', cat: 'moc', src: './assets/moc_tunnel_blue.jpg' },
  { id: 'moc_press', label: 'صالة مؤتمر MOC', cat: 'moc', src: './assets/moc_press_vip.jpg' },
  { id: 'moc_home', label: 'غرفة أنصار الموك', cat: 'moc', src: './assets/moc_home_creator.jpg' },
  { id: 'moc_locker', label: 'ملابس الموك', cat: 'moc', src: './assets/moc_locker_room.jpg' },
  // CS Constantine (CSC - الخضورة والكهلاء) Exclusive Backgrounds (6)
  { id: 'csc_bridges', label: 'جسور قسنطينة', cat: 'csc', src: './assets/csc_bridges_studio.jpg' },
  { id: 'csc_tunnel', label: 'نفق حملاوي', cat: 'csc', src: './assets/csc_tunnel_green.jpg' },
  { id: 'csc_studio', label: 'استوديو الخضورة', cat: 'csc', src: './assets/csc_studio_sanafir.jpg' },
  { id: 'csc_press', label: 'مؤتمر CSC', cat: 'csc', src: './assets/csc_press_wall.jpg' },
  { id: 'csc_locker', label: 'ملابس السنافر', cat: 'csc', src: './assets/csc_locker_room.jpg' },
  { id: 'csc_home', label: 'ركن أنصار CSC', cat: 'csc', src: './assets/csc_home_creator.jpg' },
  // Real Madrid Exclusive Backgrounds (6)
  { id: 'rm_bernabeu', label: 'برنابيو ليلاً', cat: 'madrid', src: './assets/rm_bernabeu_night.jpg' },
  { id: 'rm_studio', label: 'استوديو ملكي', cat: 'madrid', src: './assets/rm_studio_royal.jpg' },
  { id: 'rm_trophies', label: 'قاعة الكؤوس', cat: 'madrid', src: './assets/rm_trophy_room.jpg' },
  { id: 'rm_home', label: 'غرفة مدريديستا', cat: 'madrid', src: './assets/rm_home_madridista.jpg' },
  { id: 'rm_tunnel', label: 'نفق البرنابيو', cat: 'madrid', src: './assets/rm_locker_tunnel.jpg' },
  { id: 'rm_vip', label: 'منصة VIP ملكية', cat: 'madrid', src: './assets/rm_press_vip.jpg' },
  // Home Sports Creator Rooms
  { id: 'home_living', label: 'معيشة رياضية', cat: 'home', src: './assets/cirta_home_living.jpg' },
  { id: 'home_creator', label: 'ركن يوتيوبر', cat: 'home', src: './assets/cirta_home_creator.jpg' },
  { id: 'home_lounge', label: 'صالة المباريات', cat: 'home', src: './assets/cirta_home_lounge.jpg' },
  { id: 'home_analyst', label: 'مكتب المحلل', cat: 'home', src: './assets/cirta_home_analyst.jpg' },
  // Non-studio advanced sports scenes
  { id: 'tunnel', label: 'نفق اللاعبين', cat: 'arena', src: './assets/cirta_players_tunnel.jpg' },
  { id: 'sideline', label: 'أرضية الملعب', cat: 'arena', src: './assets/cirta_sideline_night.jpg' },
  { id: 'arena', label: 'ساحة الأضواء', cat: 'arena', src: './assets/cirta_arena_crimson_blue.jpg' },
  { id: 'press', label: 'مؤتمر صحفي', cat: 'arena', src: './assets/cirta_press_wall.jpg' },
  { id: 'locker', label: 'غرفة الملابس', cat: 'arena', src: './assets/cirta_locker_room.jpg' },
  // TV Broadcast Studios
  { id: 'wide_studio', label: 'استوديو يوتيوب 16:9', cat: 'studio', src: './assets/sports_studio_wide.jpg' },
  { id: 'crimson', label: 'سيرتا الأحمر', cat: 'studio', src: './assets/cirta_studio_crimson_pro.jpg' },
  { id: 'pro', label: 'الفاخر أزرق', cat: 'studio', src: './assets/sports_studio_pro.jpg' },
  { id: 'gold', label: 'ليالي ذهبية', cat: 'studio', src: './assets/cirta_studio_gold.jpg' },
  { id: 'emerald', label: 'الملاعب أخضر', cat: 'studio', src: './assets/cirta_studio_emerald.jpg' },
  { id: 'classic', label: 'كلاسيكي', cat: 'studio', src: './assets/sports_studio_classic_9x16.jpg' },
  { id: 'tactical', label: 'لوحة تكتيكية', cat: 'studio', src: './assets/cirta_tactical_studio.jpg' }
];

// App State
const state = {
  aspectRatio: '9:16',   // '9:16' (1080x1920) | '16:9' (1920x1080)
  sourceMode: 'cam',     // 'cam' | 'file'
  bgMode: 'gallery',     // 'gallery' | 'video' | 'studio' | 'image'
  bgCatFilter: 'all',    // 'all' | 'madrid' | 'home' | 'arena' | 'studio'
  selectedBgId: 'home_living',
  galleryImages: {},
  proBgImage: null,
  bgImage: null,
  bgVideoUrl: null,
  bgVideoReady: false,
  bgVideoFit: 'cinema',  // 'cinema' | 'top_screen' | 'cover'
  bgVideoY: 28,          // % from top for cinema/top_screen
  bgVideoDim: 0.12,      // 0..0.65
  bgVideoLoop: true,
  bgVideoSync: true,
  bgVideoMixAudio: false,
  bgVideoVolume: 0.25,
  bgVideoSpeed: 1.0,
  bgAudioSource: null,
  bgAudioGain: null,
  recordMixDest: null,
  showLogo: true,
  logoStyle: 'badge',    // 'badge' | 'wordmark'
  logoPos: 'tr',         // 'tr' | 'tl' | 'br' | 'bl'
  logoSize: 165,
  logoAlpha: 0.95,
  logoBadgeImg: null,
  logoWordImg: null,
  lightColor: '#38bdf8',
  glow: 1.0,
  blur: 2,
  tint: 0.16,
  scale: 1.0,
  posX: 0,
  posY: 0,
  mirror: true,
  useMic: true,
  modelType: 'multiclass', // 'multiclass' | 'fast'
  threshold: 0.42,
  feather: 3.5,
  smooth: 0.65,
  keepObjects: true,
  denoise: true,
  enhanceVoice: true,
  denoiseStrength: 75,
  voiceBoost: 115,
  camStream: null,
  fileObjectUrl: null,
  audioCtx: null,
  camAudioSource: null,
  camAudioDest: null,
  dspNodes: null,
  analyser: null,
  meterRafId: 0,
  fileAudioSource: null,
  fileAudioDest: null,
  segmenter: null,
  segmenterLabels: [],
  bgLabelIndex: 0,
  personLabelIndex: -1,
  othersLabelIndex: -1,
  prevMask: null,
  maskW: 0,
  maskH: 0,
  maskImgData: null,
  lastVideoTime: -1,
  lastSegTs: 0,
  bgImageUrl: null,
  running: false,
  bgDirty: true,
  ffmpegAvailable: false,
  recorder: null,
  recordedChunks: [],
  recordedMime: '',
  recStartMs: 0,
  recTimerId: null,
  exportUrl: null,
  autoExportActive: false,
  autoExportCancel: false,
  autoExportEndedHandler: null,
  frameCount: 0,
  fpsLastMs: performance.now(),
  dragging: false,
  dragStartX: 0,
  dragStartY: 0,
  dragOrigX: 0,
  dragOrigY: 0,
  // Live Speech-to-Text Captions State
  captionMode: 'off',       // 'off' | 'video' | 'preview'
  captionLang: 'ar-DZ',
  captionFont: 'amiri',     // 'amiri' | 'modern'
  captionStyle: 'amiri_royal', // 'amiri_royal' | 'reels' | 'broadcast' | 'box' | 'clean'
  captionSize: 56,
  captionY: 75,             // % from top
  captionColor: '#facc15',
  captionHoldSec: 3.5,
  captionText: '',
  captionUpdatedAt: 0,
  captionWordPopAt: 0,
  captionManualLock: false,
  lastFinalPhrase: '',
  lastFinalAt: 0,
  speechListening: false,
  speechWantListening: false,
  speechRec: null,
  speechRestartTimer: 0,
  uploadedFile: null,
  videoCues: [],
  sttAvailable: false,
  // Viral Sports Hooks State
  hookMode: 'off',          // 'off' | 'auto' | 'pinned'
  hookCatFilter: 'all',
  selectedHookId: 'gen_1',
  hookBadge: '🚨 عاجل • CIRTA SPORT',
  hookText: '🚨 خبر عاجل يهزّ عالم كرة القدم اليوم!',
  hookFont: 'amiri',        // 'amiri' | 'modern'
  hookStyle: 'amiri_royal', // 'amiri_royal' | 'breaking' | 'viral_pop' | 'club_banner' | 'question'
  hookSfx: 'boom',          // 'boom' | 'breaking' | 'whistle' | 'whoosh' | 'none'
  hookDuration: 4.0,
  hookY: 21,                // % from top
  hookSize: 54,
  hookColor: '#e11d48',
  hookTriggeredAt: 0,
  hookActiveUntil: 0,
  // Pro Video Effects & Color Grading State
  fxGrade: 'none',          // 'none' | 'cinema_hdr' | 'ucl_night' | 'golden_hour' | 'emerald_pro' | 'teal_orange' | 'vivid_reels' | 'dramatic_bw'
  fxIntensity: 0.75,        // 0.15..1.0
  fxVignette: 0.25,         // 0..0.85
  fxParticles: false,
  fxLightLeaks: false,
  fxLiveBadge: false,
  fxLiveText: 'LIVE • بث مباشر',
  fxSpeedLines: false,
  fxCinemaBars: false,
  fxFocus: false,
  fxSlowZoom: false,
  fxSlowZoomStart: 0,
  fxPunchAt: 0,
  fxShakeAt: 0,
  fxFlashAt: 0,
  // Smart Teleprompter State (Preview-Only, Never Recorded!)
  tpMode: 'off',            // 'off' | 'auto' | 'voice'
  tpRunning: false,
  tpScrollY: 0,
  tpLastFrameMs: 0,
  tpSpeed: 36,              // px/sec
  tpFontSize: 22,
  tpOpacity: 0.68,
  tpHeight: 44,             // % of canvas-frame height
  tpSyncRec: true,
  tpMirror: false,
  tpVoiceLastActiveMs: 0,
  liveAudioPeak: 0,
  // Sports Broadcast Graphics State (Scoreboard + News Ticker + Lower Third)
  gfxScoreEnabled: false,
  gfxTeamA: 'شباب قسنطينة',
  gfxColorA: '#10b981',
  gfxScoreA: '2',
  gfxTeamB: 'مولودية قسنطينة',
  gfxColorB: '#38bdf8',
  gfxScoreB: '1',
  gfxMatchTime: 'ديربي قسنطينة • نهاية المباراة',
  gfxScoreY: 12,
  gfxTickerEnabled: false,
  gfxTickerTag: 'عاجل • سيرتا سبور',
  gfxTickerColor: '#e11d48',
  gfxTickerText: 'تغطية خاصة وتحليل شامل على سيرتا سبور • آخر أخبار ريال مدريد في دوري الأبطال • متابعة حصرية لتحضيرات شباب قسنطينة ومولودية قسنطينة • شاركونا توقعاتكم في التعليقات',
  gfxTickerSpeed: 115,
  gfxTickerY: 92,
  gfxTickerOffset: 0,
  gfxTickerLastMs: 0,
  gfxL3Enabled: false,
  gfxL3Title: 'زروقي عبد الرزاق',
  gfxL3Sub: 'محلل رياضي • CIRTA SPORT',
  gfxL3Color: '#e11d48',
  gfxL3Y: 81,
  gfxL3PopAt: 0,
  gfxL3PopUntil: 0,
  // Smart Background Music (Auto-Ducking) & Soundboard State
  bgmSource: 'tension',     // 'tension' | 'hype' | 'epic' | 'upload'
  bgmPlaying: false,
  bgmStartedByRec: false,
  bgmFileUrl: null,
  bgmVolume: 0.22,
  bgmDuckEnabled: true,
  bgmDuckStrength: 0.65,
  bgmSyncRec: true,
  bgmCurrentGain: 0,
  bgmLastVoiceMs: 0,
  bgmAudioSource: null,
  bgmMasterGain: null,
  bgmSynthTimer: 0,
  bgmSynthStep: 0,
  sfxVolume: 0.60
};

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2500);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

// ---- Check Local Server / FFmpeg Health ----
const IS_ANDROID_APP = Boolean(window.CirtaAndroid);

async function checkServerHealth() {
  const badge = $('ffmpegBadge');
  if (IS_ANDROID_APP) {
    state.ffmpegAvailable = false;
    badge.textContent = '📱 تطبيق أندرويد (معالجة محلية على الهاتف)';
    badge.className = 'badge local';
    return;
  }
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    if (r.ok) {
      const data = await r.json();
      state.ffmpegAvailable = Boolean(data.ffmpeg);
      state.sttAvailable = Boolean(data.stt);
      if (state.ffmpegAvailable) {
        badge.textContent = '✅ تحويل MP4 محلي جاهز (FFmpeg)';
        badge.className = 'badge local';
        return;
      }
    }
  } catch { /* opened without local server */ }
  state.ffmpegAvailable = false;
  badge.textContent = '⚠️ بدون خادم FFmpeg (تسجيل المتصفح)';
  badge.className = 'badge';
}

// ---- Initialize Local MediaPipe Image Segmenter ----
async function initSegmenter(type = state.modelType) {
  const badge = $('modelBadge');
  badge.textContent = type === 'multiclass'
    ? '⏳ جاري تحميل نموذج الدقة العالية...'
    : '⏳ جاري تحميل النموذج السريع...';
  badge.className = 'badge loading';

  if (state.segmenter) {
    try { state.segmenter.close(); } catch {}
    state.segmenter = null;
  }
  state.prevMask = null;

  const modelPath = type === 'multiclass'
    ? './lib/mediapipe/models/selfie_multiclass_256x256.tflite'
    : './lib/mediapipe/models/selfie_segmenter.tflite';

  try {
    const vision = await FilesetResolver.forVisionTasks('./lib/mediapipe/wasm');
    let seg;
    try {
      seg = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true
      });
    } catch {
      // Fallback cleanly to CPU delegate if WebGL GPU fails
      seg = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true
      });
    }

    state.segmenter = seg;
    state.modelType = type;

    // Inspect real model labels dynamically to avoid any inverted mask assumptions
    const labels = typeof seg.getLabels === 'function' ? seg.getLabels() : [];
    state.segmenterLabels = labels;
    const lower = labels.map((l) => String(l).toLowerCase());
    state.bgLabelIndex = lower.findIndex((l) => l.includes('background'));
    state.personLabelIndex = lower.findIndex((l) => l.includes('person') || l.includes('selfie'));
    state.othersLabelIndex = lower.findIndex((l) => l.includes('other') || l.includes('accessor'));

    badge.textContent = type === 'multiclass'
      ? '✅ MediaPipe جاهز (دقة عالية للحية واليدين والمايك)'
      : '✅ MediaPipe جاهز (وضع سريع)';
    badge.className = 'badge local';
  } catch (err) {
    console.error('MediaPipe init error:', err);
    badge.textContent = '❌ تعذّر تحميل MediaPipe';
    badge.className = 'badge error';
    showToast('تأكد من تشغيل التطبيق عبر start_app.bat (localhost)');
  }
}

// ---- Procedural Modern Sports Broadcast TV Studio Background (1080x1920 / 1920x1080) ----
function drawProceduralStudio(ctx) {
  ctx.save();
  if (OUT_W !== 1080 || OUT_H !== 1920) {
    ctx.scale(OUT_W / 1080, OUT_H / 1920);
  }
  const W = 1080;
  const H = 1920;
  const { r, g, b } = hexToRgb(state.lightColor);
  const glow = state.glow;
  const isWarm = r > b + 40;
  const ar = isWarm ? 56 : 249;
  const ag = isWarm ? 189 : 115;
  const ab = isWarm ? 248 : 22;

  const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
  wallGrad.addColorStop(0, '#040812');
  wallGrad.addColorStop(0.28, '#0a1426');
  wallGrad.addColorStop(0.62, '#0d192e');
  wallGrad.addColorStop(1, '#04070d');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle acoustic panel grid on side walls
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let y = 360; y < 1300; y += 140) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();

  // 2) Overhead Broadcast Lighting Truss & Volumetric Spotlights
  ctx.save();
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, W, 410);
  // Steel truss crossbars
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 140); ctx.lineTo(W, 140);
  ctx.moveTo(0, 260); ctx.lineTo(W, 260);
  ctx.moveTo(0, 340); ctx.lineTo(W, 340);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let x = 30; x < W; x += 110) {
    ctx.beginPath();
    ctx.moveTo(x, 140); ctx.lineTo(x + 55, 260); ctx.lineTo(x + 110, 140);
    ctx.stroke();
  }
  // Soft volumetric light beams from overhead studio lamps
  if (glow > 0) {
    for (const [lx, col] of [[220, [r, g, b]], [540, [226, 232, 240]], [860, [ar, ag, ab]]]) {
      const [cr, cg, cb] = col;
      const beam = ctx.createLinearGradient(lx, 320, lx, 1180);
      beam.addColorStop(0, `rgba(${cr},${cg},${cb},${Math.min(0.45, 0.24 * glow)})`);
      beam.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(lx - 26, 320);
      ctx.lineTo(lx - 200, 1180);
      ctx.lineTo(lx + 200, 1180);
      ctx.lineTo(lx + 26, 320);
      ctx.closePath();
      ctx.fill();

      // Lamp lens flare
      const lens = ctx.createRadialGradient(lx, 320, 4, lx, 320, 56);
      lens.addColorStop(0, `rgba(255,255,255,${Math.min(0.95, 0.85 * glow)})`);
      lens.addColorStop(0.4, `rgba(${cr},${cg},${cb},${Math.min(0.55, 0.35 * glow)})`);
      lens.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lens;
      ctx.fillRect(lx - 65, 255, 130, 130);
    }
  }
  ctx.restore();

  // 3) Large Curved Central LED Video Wall showing blurred night football stadium
  const sx = 95, sy = 500, sw = 890, sh = 610;
  ctx.save();
  // Dark metallic outer frame
  ctx.fillStyle = '#090f1d';
  ctx.beginPath();
  ctx.roundRect(sx - 18, sy - 20, sw + 36, sh + 40, 22);
  ctx.fill();

  // Clip LED screen interior
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 12);
  ctx.clip();

  // Stadium night sky
  const sky = ctx.createLinearGradient(sx, sy, sx, sy + sh * 0.72);
  sky.addColorStop(0, '#071833');
  sky.addColorStop(0.55, '#0e2d56');
  sky.addColorStop(1, '#1c4166');
  ctx.fillStyle = sky;
  ctx.fillRect(sx, sy, sw, sh);

  // Soft stadium bowl tiers (curved bokeh silhouettes)
  ctx.fillStyle = 'rgba(8, 17, 34, 0.8)';
  ctx.beginPath();
  ctx.ellipse(W / 2, sy + sh * 0.86, sw * 0.72, sh * 0.42, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(22, 42, 68, 0.55)';
  ctx.beginPath();
  ctx.ellipse(W / 2, sy + sh * 0.88, sw * 0.65, sh * 0.30, 0, Math.PI, 0);
  ctx.fill();

  // Glowing emerald-green football pitch
  const pitch = ctx.createLinearGradient(sx, sy + sh * 0.70, sx, sy + sh);
  pitch.addColorStop(0, '#105c38');
  pitch.addColorStop(0.5, '#198754');
  pitch.addColorStop(1, '#0d472b');
  ctx.fillStyle = pitch;
  ctx.fillRect(sx, sy + sh * 0.71, sw, sh * 0.29);

  // Subtle center pitch line & circle glow
  ctx.strokeStyle = 'rgba(235, 255, 244, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W / 2, sy + sh * 0.72);
  ctx.lineTo(W / 2, sy + sh);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(W / 2, sy + sh * 0.85, 92, 24, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Stadium floodlight tower halos (soft dreamy bokeh)
  const lights = [
    [sx + 135, sy + 125, 130], [sx + 320, sy + 190, 95],
    [sx + sw - 320, sy + 190, 95], [sx + sw - 135, sy + 125, 130]
  ];
  for (const [fx, fy, fr] of lights) {
    const fg = ctx.createRadialGradient(fx, fy, 6, fx, fy, fr);
    fg.addColorStop(0, 'rgba(255,255,255,0.92)');
    fg.addColorStop(0.25, 'rgba(186,230,253,0.52)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }
  // Soft crowd bokeh lights
  for (let i = 0; i < 42; i++) {
    const bx = sx + ((i * 73) % sw);
    const by = sy + sh * 0.56 + ((i * 29) % (sh * 0.14));
    ctx.fillStyle = i % 3 === 0 ? `rgba(${ar},${ag},${ab},0.28)` : 'rgba(226,232,240,0.22)';
    ctx.beginPath();
    ctx.arc(bx, by, 4 + (i % 5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 4) Brushed Gunmetal Columns & Glowing Blue/Orange Broadcast Accent Strips
  function drawLedBar(x1, y1, x2, y2, cr, cg, cb, w = 8) {
    ctx.save();
    ctx.lineCap = 'round';
    if (glow > 0) {
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${Math.min(0.65, 0.40 * glow)})`;
      ctx.lineWidth = w * 3.6;
      ctx.shadowColor = `rgb(${cr},${cg},${cb})`;
      ctx.shadowBlur = Math.min(72, 34 * glow);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.95)`;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(2, w * 0.42);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  // Left & Right brushed metallic architectural pillars
  for (const px of [12, 998]) {
    const pg = ctx.createLinearGradient(px, 0, px + 70, 0);
    pg.addColorStop(0, '#0f172a');
    pg.addColorStop(0.5, '#334155');
    pg.addColorStop(1, '#090e1a');
    ctx.fillStyle = pg;
    ctx.fillRect(px, 420, 70, 810);
  }
  // Dual-color vertical accent bars
  drawLedBar(82, 460, 82, 1180, r, g, b, 7);
  drawLedBar(998, 460, 998, 1180, ar, ag, ab, 7);
  // Top & bottom curved-style LED screen trim
  drawLedBar(sx - 12, sy - 22, sx + sw + 12, sy - 22, r, g, b, 6);
  drawLedBar(sx - 12, sy + sh + 22, sx + sw + 12, sy + sh + 22, ar, ag, ab, 6);

  // 5) Sleek High-Gloss Dark Broadcast Stage Floor (y: 1210..1920)
  const floorGrad = ctx.createLinearGradient(0, 1210, 0, H);
  floorGrad.addColorStop(0, '#101828');
  floorGrad.addColorStop(0.28, '#090f1b');
  floorGrad.addColorStop(1, '#03050a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 1210, W, H - 1210);

  // Soft floor reflections of green stadium & blue/orange lights
  ctx.save();
  const refGreen = ctx.createRadialGradient(W / 2, 1300, 30, W / 2, 1360, 460);
  refGreen.addColorStop(0, 'rgba(25, 135, 84, 0.25)');
  refGreen.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = refGreen;
  ctx.fillRect(0, 1210, W, 420);

  if (glow > 0) {
    const refLeft = ctx.createLinearGradient(82, 1210, 82, 1780);
    refLeft.addColorStop(0, `rgba(${r},${g},${b},${Math.min(0.45, 0.28 * glow)})`);
    refLeft.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = refLeft;
    ctx.fillRect(35, 1210, 100, 560);

    const refRight = ctx.createLinearGradient(998, 1210, 998, 1780);
    refRight.addColorStop(0, `rgba(${ar},${ag},${ab},${Math.min(0.42, 0.25 * glow)})`);
    refRight.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = refRight;
    ctx.fillRect(945, 1210, 100, 560);
  }
  ctx.restore();

  // Floor edge illuminated trim line
  drawLedBar(0, 1212, W * 0.52, 1212, r, g, b, 5);
  drawLedBar(W * 0.52, 1212, W, 1212, ar, ag, ab, 5);

  // 6) Sleek Anchor Desk tucked cleanly to the right side
  ctx.save();
  const dx = 670, dy = 1090;
  // Desk shadow reflection
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(dx + 220, dy + 220, 260, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  // Desk body
  const dGrad = ctx.createLinearGradient(dx, dy, dx + 420, dy + 210);
  dGrad.addColorStop(0, '#334155');
  dGrad.addColorStop(0.5, '#0f172a');
  dGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = dGrad;
  ctx.beginPath();
  ctx.moveTo(dx + 18, dy + 28);
  ctx.lineTo(W + 20, dy + 10);
  ctx.lineTo(W + 20, dy + 210);
  ctx.lineTo(dx + 72, dy + 200);
  ctx.closePath();
  ctx.fill();
  // Smoked glass top
  ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.beginPath();
  ctx.roundRect(dx, dy + 12, W - dx + 20, 18, 8);
  ctx.fill();
  // Desk LED accent strips
  drawLedBar(dx + 24, dy + 38, W, dy + 24, r, g, b, 4);
  drawLedBar(dx + 70, dy + 190, W, dy + 198, ar, ag, ab, 4);
  ctx.restore();

  // 7) Subtle cinematic edge vignette
  const vig = ctx.createRadialGradient(540, 960, 1080 * 0.34, 540, 960, 1920 * 0.74);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2, 6, 14, 0.56)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.restore();
}

function drawCoverMedia(ctx, media, mw, mh, w, h) {
  if (!mw || !mh) return;
  const ir = mw / mh;
  const cr = w / h;
  let dw, dh, dx, dy;
  if (ir > cr) {
    dh = h;
    dw = h * ir;
    dx = (w - dw) / 2;
    dy = 0;
  } else {
    dw = w;
    dh = w / ir;
    dx = 0;
    dy = (h - dh) / 2;
  }
  ctx.drawImage(media, dx, dy, dw, dh);
}

function drawCoverImage(ctx, img, w, h) {
  drawCoverMedia(ctx, img, img.naturalWidth, img.naturalHeight, w, h);
}

function drawVideoBackground(ctx) {
  const vw = bgVideo.videoWidth;
  const vh = bgVideo.videoHeight;
  if (!vw || !vh || bgVideo.readyState < 2) {
    ctx.drawImage(bgCanvas, 0, 0);
    return;
  }

  // Update background match scrubber smoothly
  if (bgVideo.duration > 0) {
    const seekEl = $('bgVidSeekSlider');
    if (seekEl && document.activeElement !== seekEl) {
      seekEl.value = Math.round((bgVideo.currentTime / bgVideo.duration) * 1000);
    }
    const lbl = $('bgVidTimeLabel');
    if (lbl) lbl.textContent = `${formatTime(bgVideo.currentTime)} / ${formatTime(bgVideo.duration)}`;
  }

  const { r, g, b } = hexToRgb(state.lightColor);

  const isWide = OUT_W > OUT_H;
  if (state.bgVideoFit === 'cinema') {
    // 1) Ultra-fast ambient blurred fill via small offscreen canvas (smooth 60 FPS!)
    const miniW = isWide ? 320 : 180;
    const miniH = isWide ? 180 : 320;
    if (bgBlurMini.width !== miniW || bgBlurMini.height !== miniH) {
      bgBlurMini.width = miniW;
      bgBlurMini.height = miniH;
    }
    bgBlurMiniCtx.clearRect(0, 0, bgBlurMini.width, bgBlurMini.height);
    drawCoverMedia(bgBlurMiniCtx, bgVideo, vw, vh, bgBlurMini.width, bgBlurMini.height);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bgBlurMini, -36, -64, OUT_W + 72, OUT_H + 128);
    ctx.fillStyle = 'rgba(4, 9, 20, 0.62)';
    ctx.fillRect(0, 0, OUT_W, OUT_H);

    // 2) Sharp uncropped match frame positioned cleanly above/behind the presenter
    const aspect = vw / vh;
    let fw = OUT_W - (isWide ? 96 : 44);
    let fh = Math.round(fw / aspect);
    const maxH = Math.round(OUT_H * (isWide ? 0.78 : 0.54));
    if (fh > maxH) {
      fh = maxH;
      fw = Math.round(fh * aspect);
    }
    const fx = Math.round((OUT_W - fw) / 2);
    const centerY = Math.round((state.bgVideoY / 100) * OUT_H);
    const fy = Math.max(84, Math.min(OUT_H - fh - 80, Math.round(centerY - fh / 2)));

    // Subtle broadcast shadow & neon frame accent
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#050912';
    ctx.beginPath();
    ctx.roundRect(fx - 4, fy - 4, fw + 8, fh + 8, 24);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Draw sharp video clipped inside rounded frame
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, fh, 20);
    ctx.clip();
    ctx.drawImage(bgVideo, fx, fy, fw, fh);
    ctx.restore();

    // Sleek broadcast border highlight
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.58)`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, fh, 20);
    ctx.stroke();
    ctx.restore();
  } else if (state.bgVideoFit === 'top_screen') {
    // Luxury dark broadcast studio backdrop + framed top match screen
    const wallGrad = ctx.createLinearGradient(0, 0, 0, OUT_H);
    wallGrad.addColorStop(0, '#040915');
    wallGrad.addColorStop(0.5, '#0b162c');
    wallGrad.addColorStop(1, '#04070e');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, OUT_W, OUT_H);

    // Ambient studio glow matching chosen lighting color
    const glowGrad = ctx.createRadialGradient(OUT_W / 2, OUT_H * 0.28, 40, OUT_W / 2, OUT_H * 0.28, 620);
    glowGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${Math.min(0.42, 0.24 * state.glow)})`);
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, OUT_W, OUT_H);

    const aspect = vw / vh;
    let fw = OUT_W - (isWide ? 140 : 64);
    let fh = Math.round(fw / aspect);
    const maxH = Math.round(OUT_H * (isWide ? 0.70 : 0.48));
    if (fh > maxH) {
      fh = maxH;
      fw = Math.round(fh * aspect);
    }
    const fx = Math.round((OUT_W - fw) / 2);
    const centerY = Math.round((state.bgVideoY / 100) * OUT_H);
    const fy = Math.max(96, Math.min(OUT_H - fh - 120, Math.round(centerY - fh / 2)));

    // Metallic TV monitor bezel
    ctx.save();
    ctx.fillStyle = '#090f1d';
    ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.35)`;
    ctx.shadowBlur = 42;
    ctx.beginPath();
    ctx.roundRect(fx - 12, fy - 12, fw + 24, fh + 24, 24);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, fh, 16);
    ctx.clip();
    ctx.drawImage(bgVideo, fx, fy, fw, fh);
    ctx.restore();

    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.8)`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(fx - 10, fy - 10, fw + 20, fh + 20, 22);
    ctx.stroke();

    // Subtle glossy studio floor line below
    const floorGrad = ctx.createLinearGradient(0, OUT_H * 0.65, 0, OUT_H);
    floorGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    floorGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.55)');
    floorGrad.addColorStop(1, 'rgba(2, 6, 14, 0.92)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, OUT_H * 0.65, OUT_W, OUT_H * 0.35);
    ctx.restore();
  } else {
    // 'cover' mode: full 9:16 edge-to-edge match video
    if (state.blur > 0) {
      const scaleDiv = Math.max(2, Math.min(10, Math.round(1 + state.blur * 0.45)));
      const bw = Math.max(90, Math.round(OUT_W / scaleDiv));
      const bh = Math.max(160, Math.round(OUT_H / scaleDiv));
      if (bgBlurMini.width !== bw || bgBlurMini.height !== bh) {
        bgBlurMini.width = bw;
        bgBlurMini.height = bh;
      }
      bgBlurMiniCtx.clearRect(0, 0, bw, bh);
      drawCoverMedia(bgBlurMiniCtx, bgVideo, vw, vh, bw, bh);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bgBlurMini, -16, -28, OUT_W + 32, OUT_H + 56);
      ctx.restore();
    } else {
      drawCoverMedia(ctx, bgVideo, vw, vh, OUT_W, OUT_H);
    }
  }

  // Optional dimming veil so presenter pops cleanly over bright grass/lights
  if (state.bgVideoDim > 0) {
    ctx.fillStyle = `rgba(3, 7, 16, ${state.bgVideoDim})`;
    ctx.fillRect(0, 0, OUT_W, OUT_H);
  }
}

function rebuildBackground() {
  bgRawCtx.clearRect(0, 0, OUT_W, OUT_H);
  const gImg = state.galleryImages[state.selectedBgId];
  if (state.bgMode === 'gallery' && gImg) {
    drawCoverImage(bgRawCtx, gImg, OUT_W, OUT_H);
    if (state.glow > 1.05) {
      const { r, g, b } = hexToRgb(state.lightColor);
      bgRawCtx.fillStyle = `rgba(${r},${g},${b},${Math.min(0.18, (state.glow - 1) * 0.14)})`;
      bgRawCtx.fillRect(0, 0, OUT_W, OUT_H);
    }
  } else if (state.bgMode === 'image' && state.bgImage) {
    drawCoverImage(bgRawCtx, state.bgImage, OUT_W, OUT_H);
  } else {
    drawProceduralStudio(bgRawCtx);
  }

  bgCtx.clearRect(0, 0, OUT_W, OUT_H);
  if (state.blur > 0) {
    // Expand slightly to prevent dark transparent edge halo from CSS blur filter
    bgCtx.save();
    bgCtx.filter = `blur(${state.blur}px)`;
    const pad = state.blur * 2.5;
    bgCtx.drawImage(bgRawCanvas, -pad, -pad, OUT_W + pad * 2, OUT_H + pad * 2);
    bgCtx.restore();
  } else {
    bgCtx.drawImage(bgRawCanvas, 0, 0);
  }
  state.bgDirty = false;
}

// ---- Smoothstep Helper ----
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-5)));
  return t * t * (3 - 2 * t);
}

// ---- Process MediaPipe Confidence Masks with Temporal Anti-Flicker ----
function updateMaskBuffer(result) {
  const masks = result && result.confidenceMasks;
  if (!masks || !masks.length) return false;

  const first = masks[0];
  const mw = first.width;
  const mh = first.height;
  const len = mw * mh;

  if (state.maskW !== mw || state.maskH !== mh || !state.prevMask) {
    state.maskW = mw;
    state.maskH = mh;
    state.prevMask = new Float32Array(len);
    maskCanvas.width = mw;
    maskCanvas.height = mh;
    maskSoftCanvas.width = mw;
    maskSoftCanvas.height = mh;
    state.maskImgData = maskCtx.createImageData(mw, mh);
  }

  const arrays = masks.map((m) => m.getAsFloat32Array());
  const prev = state.prevMask;
  const outPixels = state.maskImgData.data;

  const thr = state.threshold;
  const lo = Math.max(0.02, thr - 0.16);
  const hi = Math.min(0.98, thr + 0.16);
  const baseSmooth = state.smooth; // 0..0.92

  const isMulticlass = arrays.length > 2;
  const bgIdx = state.bgLabelIndex >= 0 ? state.bgLabelIndex : 0;
  const pIdx = state.personLabelIndex >= 0 ? state.personLabelIndex : 0;
  const othersIdx = state.othersLabelIndex >= 0 ? state.othersLabelIndex : 5;

  for (let i = 0; i < len; i++) {
    let rawFg;
    if (isMulticlass) {
      // Multiclass: background is index 0; foreground = hair/hijab + body-skin + face + clothes + optional objects/others
      const bgProb = arrays[bgIdx][i];
      if (state.keepObjects) {
        rawFg = 1.0 - bgProb;
      } else {
        const othProb = arrays[othersIdx] ? arrays[othersIdx][i] : 0;
        rawFg = Math.max(0, 1.0 - bgProb - othProb);
      }
    } else if (arrays.length === 2 && state.bgLabelIndex === 0) {
      rawFg = arrays[1][i];
    } else {
      // Single-mask selfie_segmenter outputs foreground probability directly
      rawFg = arrays[pIdx][i];
    }

    // Soft curve around threshold to protect delicate hijab & finger edges
    let alpha = smoothstep(lo, hi, rawFg);

    // Adaptive motion-gated temporal smoothing (anti-flicker without hand ghosting!)
    const old = prev[i];
    const diff = Math.abs(alpha - old);
    // If edge is steady (diff small), smooth heavily; if fast hand/object motion (diff large), respond immediately
    const motionGate = Math.max(0, 1.0 - diff * 3.2);
    const wPrev = baseSmooth * motionGate;
    alpha = alpha * (1.0 - wPrev) + old * wPrev;
    prev[i] = alpha;

    const u = (alpha * 255) | 0;
    const p = i * 4;
    outPixels[p] = 255;
    outPixels[p + 1] = 255;
    outPixels[p + 2] = 255;
    outPixels[p + 3] = u;
  }

  maskCtx.putImageData(state.maskImgData, 0, 0);

  // Release WASM mask handles promptly to avoid memory leaks
  for (const m of masks) {
    if (typeof m.close === 'function') m.close();
  }
  return true;
}

// ---- Render Loop ----
function renderFrame(nowMs) {
  if (!state.running) return;

  if (state.bgDirty) rebuildBackground();

  // Compute live camera motion FX (Punch Zoom, Slow Zoom, Camera Shake)
  const cam = computeCameraMotion(nowMs);
  const gradeFilter = getGradeFilterString();

  outCtx.clearRect(0, 0, OUT_W, OUT_H);
  outCtx.save();

  // Apply dynamic camera transform to background + presenter (UI/logo/hook/captions stay crisp & steady!)
  if (cam.scale !== 1 || cam.tx !== 0 || cam.ty !== 0) {
    outCtx.translate(OUT_W / 2 + cam.tx, OUT_H / 2 + cam.ty);
    outCtx.scale(cam.scale, cam.scale);
    outCtx.translate(-OUT_W / 2, -OUT_H / 2);
  }

  if (gradeFilter) {
    outCtx.filter = gradeFilter;
  }

  // Draw live video background OR static studio/uploaded background at 1080x1920
  if (state.bgMode === 'video' && state.bgVideoReady && bgVideo.readyState >= 2) {
    drawVideoBackground(outCtx);
  } else {
    outCtx.drawImage(bgCanvas, 0, 0);
  }

  // Dramatic Focus mode dims the background slightly behind the presenter
  if (state.fxFocus) {
    outCtx.save();
    outCtx.filter = 'none';
    outCtx.fillStyle = 'rgba(3, 7, 16, 0.44)';
    outCtx.fillRect(0, 0, OUT_W, OUT_H);
    outCtx.restore();
  }

  const vw = sourceVideo.videoWidth;
  const vh = sourceVideo.videoHeight;

  if (vw > 0 && vh > 0 && !sourceVideo.ended) {
    // Update video playback scrubber for uploaded files
    if (state.sourceMode === 'file' && sourceVideo.duration > 0) {
      const ratio = Math.max(0, Math.min(1, sourceVideo.currentTime / sourceVideo.duration));
      $('seekSlider').value = Math.round(ratio * 1000);
      $('vidTimeLabel').textContent = `${formatTime(sourceVideo.currentTime)} / ${formatTime(sourceVideo.duration)}`;
      if (state.autoExportActive) {
        const pct = Math.min(100, Math.round(ratio * 100));
        $('autoExportBar').style.width = `${pct}%`;
        $('autoExportLabel').textContent = `⏳ جاري التصدير التلقائي... ${pct}% (${formatTime(sourceVideo.currentTime)} / ${formatTime(sourceVideo.duration)})`;
      }
    }

    // Run MediaPipe segmentation only when a fresh video frame arrives
    if (state.segmenter && sourceVideo.currentTime !== state.lastVideoTime && sourceVideo.readyState >= 2) {
      state.lastVideoTime = sourceVideo.currentTime;
      const segTs = Math.max(nowMs, state.lastSegTs + 1);
      state.lastSegTs = segTs;
      try {
        const res = state.segmenter.segmentForVideo(sourceVideo, segTs);
        updateMaskBuffer(res);
      } catch (e) {
        // Keep previous mask smoothly on transient frame error
      }
    }

    // Calculate cover-fit placement + user scale & X/Y offset
    const vr = vw / vh;
    const cr = OUT_W / OUT_H;
    let baseW, baseH;
    if (vr > cr) {
      baseH = OUT_H;
      baseW = OUT_H * vr;
    } else {
      baseW = OUT_W;
      baseH = OUT_W / vr;
    }
    const dw = Math.round(baseW * state.scale);
    const dh = Math.round(baseH * state.scale);
    const dx = Math.round((OUT_W - dw) / 2 + state.posX);
    const dy = Math.round(OUT_H - dh + state.posY);

    // Prepare foreground canvas at exact placement size
    if (fgCanvas.width !== dw || fgCanvas.height !== dh) {
      fgCanvas.width = dw;
      fgCanvas.height = dh;
    }

    fgCtx.save();
    fgCtx.clearRect(0, 0, dw, dh);
    fgCtx.globalCompositeOperation = 'source-over';
    fgCtx.filter = 'none';

    if (state.sourceMode === 'cam' && state.mirror) {
      fgCtx.translate(dw, 0);
      fgCtx.scale(-1, 1);
      fgCtx.drawImage(sourceVideo, 0, 0, dw, dh);
      fgCtx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      fgCtx.drawImage(sourceVideo, 0, 0, dw, dh);
    }

    // Apply feathered MediaPipe alpha mask
    if (state.prevMask) {
      fgCtx.globalCompositeOperation = 'destination-in';
      if (state.feather > 0) {
        fgCtx.filter = `blur(${state.feather}px)`;
      }
      if (state.sourceMode === 'cam' && state.mirror) {
        fgCtx.save();
        fgCtx.translate(dw, 0);
        fgCtx.scale(-1, 1);
        fgCtx.drawImage(maskCanvas, 0, 0, dw, dh);
        fgCtx.restore();
      } else {
        fgCtx.drawImage(maskCanvas, 0, 0, dw, dh);
      }
      fgCtx.filter = 'none';
    }

    // Subtle sports broadcast color balance & side rim lighting on the presenter
    if (state.tint > 0) {
      const { r, g, b } = hexToRgb(state.lightColor);
      fgCtx.globalCompositeOperation = 'source-atop';

      // Delicate cool studio atmosphere balance
      fgCtx.fillStyle = `rgba(14, 165, 233, ${state.tint * 0.28})`;
      fgCtx.fillRect(0, 0, dw, dh);

      // Left-side key rim kiss matching the blue/neon studio light
      const rimL = fgCtx.createLinearGradient(0, 0, dw * 0.45, 0);
      rimL.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${state.tint * 0.65})`);
      rimL.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${state.tint * 0.10})`);
      rimL.addColorStop(1, 'rgba(0,0,0,0)');
      fgCtx.fillStyle = rimL;
      fgCtx.fillRect(0, 0, dw, dh);

      // Subtle warm amber rim kiss on the right side matching the broadcast studio accents
      const rimR = fgCtx.createLinearGradient(dw, 0, dw * 0.62, 0);
      rimR.addColorStop(0, `rgba(249, 115, 22, ${state.tint * 0.40})`);
      rimR.addColorStop(1, 'rgba(0,0,0,0)');
      fgCtx.fillStyle = rimR;
      fgCtx.fillRect(0, 0, dw, dh);
    }
    fgCtx.restore();

    // Composite person over background
    outCtx.drawImage(fgCanvas, dx, dy);
  }

  // Finish camera transform & base color filter, then apply split-tone grade + animated FX overlays
  outCtx.filter = 'none';
  outCtx.restore();
  drawColorGradeWash(outCtx);
  drawVideoFxOverlays(outCtx, nowMs);

  // Always draw CIRTA SPORT broadcast logo bug on top (appears in preview, snapshots & exported MP4!)
  drawLogoOverlay(outCtx);

  // Optional TV Broadcast Graphics (Scoreboard, Lower Third & Scrolling News Ticker)
  drawBroadcastGraphics(outCtx, nowMs);

  // Optional Animated Viral Sports Hook Banner (burned into preview, snapshots & exported MP4 when active)
  drawHookOverlay(outCtx, nowMs);

  // Optional Speech-to-Text Captions (drawn on canvas ONLY when captionMode === 'video')
  renderCaptionState(outCtx, nowMs);

  // Smart Teleprompter smooth scroll update (HTML overlay only — NEVER drawn on canvas!)
  updateTeleprompter(nowMs);

  // Smart Background Music Auto-Ducking update
  updateBgmDucking(nowMs);

  // Update FPS badge every 0.8s
  state.frameCount++;
  const elapsed = nowMs - state.fpsLastMs;
  if (elapsed >= 800) {
    const fps = Math.round((state.frameCount * 1000) / elapsed);
    $('fpsBadge').textContent = vw > 0 ? `${fps} FPS` : 'معاينة الخلفية';
    state.frameCount = 0;
    state.fpsLastMs = nowMs;
  }

  requestAnimationFrame(renderFrame);
}

// ---- Source Controls: Camera & Uploaded Video ----
async function startCamera() {
  stopUploadedVideo();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: OUT_W },
        height: { ideal: OUT_H }
      },
      audio: state.useMic ? {
        noiseSuppression: state.denoise,
        echoCancellation: true,
        autoGainControl: state.enhanceVoice
      } : false
    });
    state.camStream = stream;
    if (state.useMic && stream.getAudioTracks().length) {
      setupCamAudioDSP(stream);
    }
    sourceVideo.srcObject = stream;
    sourceVideo.muted = true; // prevent echo during live preview
    await sourceVideo.play();
    state.lastVideoTime = -1;
    state.prevMask = null;
    $('emptyHint').classList.add('hidden');
    $('startCamBtn').disabled = true;
    $('stopCamBtn').disabled = false;
    $('recordBtn').disabled = false;
    $('videoScrubber').classList.remove('show');
    showToast('تم تشغيل الكاميرا بنجاح 🎥');
  } catch (err) {
    console.error('Camera error:', err);
    showToast('تعذّر الوصول إلى الكاميرا — تأكد من منح الإذن للمتصفح');
  }
}

function stopCamera() {
  if (state.camAudioSource) {
    try { state.camAudioSource.disconnect(); } catch {}
    state.camAudioSource = null;
  }
  if (state.camStream) {
    state.camStream.getTracks().forEach((t) => t.stop());
    state.camStream = null;
  }
  stopAudioMeter();
  sourceVideo.srcObject = null;
  $('startCamBtn').disabled = false;
  $('stopCamBtn').disabled = true;
  if (state.sourceMode === 'cam') {
    $('recordBtn').disabled = true;
    $('emptyHint').classList.remove('hidden');
  }
}

function stopUploadedVideo() {
  if (state.fileObjectUrl) {
    sourceVideo.pause();
    sourceVideo.removeAttribute('src');
    sourceVideo.load();
    URL.revokeObjectURL(state.fileObjectUrl);
    state.fileObjectUrl = null;
  }
}

function ensureAudioCtx() {
  if (!state.audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    state.audioCtx = new AC();
  }
  if (state.audioCtx.state === 'suspended') {
    state.audioCtx.resume().catch(() => {});
  }
  if (!state.recordMixDest) {
    state.recordMixDest = state.audioCtx.createMediaStreamDestination();
  }
  return state.audioCtx;
}

function buildDspChain(ctx) {
  if (state.dspNodes) return state.dspNodes;
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 85;
  highpass.Q.value = 0.7;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 12000;

  const warmth = ctx.createBiquadFilter();
  warmth.type = 'peaking';
  warmth.frequency.value = 160;
  warmth.Q.value = 1.2;
  warmth.gain.value = 2.5;

  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3000;
  presence.Q.value = 1.3;
  presence.gain.value = 3.5;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -22;
  comp.knee.value = 18;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.015;
  comp.release.value = 0.18;

  const gain = ctx.createGain();
  gain.gain.value = state.voiceBoost / 100;

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;

  highpass.connect(lowpass);
  lowpass.connect(warmth);
  warmth.connect(presence);
  presence.connect(comp);
  comp.connect(gain);
  gain.connect(analyser);

  state.dspNodes = { highpass, lowpass, warmth, presence, comp, gain, analyser };
  state.analyser = analyser;
  applyDspParams();
  return state.dspNodes;
}

function applyDspParams() {
  if (!state.dspNodes) return;
  const { highpass, lowpass, warmth, presence, comp, gain } = state.dspNodes;
  const s = state.denoise ? state.denoiseStrength / 100 : 0;
  highpass.frequency.value = state.denoise ? Math.round(60 + s * 60) : 20;
  lowpass.frequency.value = state.denoise ? Math.round(18000 - s * 7500) : 20000;
  warmth.gain.value = state.enhanceVoice ? 2.5 : 0;
  presence.gain.value = state.enhanceVoice ? 3.5 : 0;
  comp.ratio.value = state.enhanceVoice ? 3.5 : 1;
  gain.gain.value = state.voiceBoost / 100;
}

function startAudioMeter() {
  if (!state.analyser) return;
  cancelAnimationFrame(state.meterRafId);
  const data = new Uint8Array(state.analyser.frequencyBinCount);
  const bar = $('audioMeterBar');
  const lbl = $('audioPeakLabel');
  function tick() {
    if (!state.analyser) return;
    state.analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs(data[i] - 128) / 128;
      if (v > peak) peak = v;
    }
    const pct = Math.min(100, Math.round(peak * 145));
    state.liveAudioPeak = peak;
    if (bar) bar.style.width = `${pct}%`;
    if (lbl) lbl.textContent = pct < 3 ? 'صامت' : (pct > 85 ? 'مرتفع ⚠️' : `${pct}%`);
    state.meterRafId = requestAnimationFrame(tick);
  }
  tick();
}

function stopAudioMeter() {
  cancelAnimationFrame(state.meterRafId);
  state.liveAudioPeak = 0;
  const bar = $('audioMeterBar');
  const lbl = $('audioPeakLabel');
  if (bar) bar.style.width = '0%';
  if (lbl) lbl.textContent = 'صامت';
}

function setupCamAudioDSP(stream) {
  const ctx = ensureAudioCtx();
  if (!ctx) return null;
  if (state.camAudioSource) {
    try { state.camAudioSource.disconnect(); } catch {}
  }
  const nodes = buildDspChain(ctx);
  try { nodes.analyser.disconnect(); } catch {}
  state.camAudioSource = ctx.createMediaStreamSource(stream);
  state.camAudioSource.connect(nodes.highpass);
  nodes.analyser.connect(state.recordMixDest);
  startAudioMeter();
  return state.recordMixDest.stream;
}

function ensureFileAudioGraph() {
  const ctx = ensureAudioCtx();
  if (!ctx) return null;
  const nodes = buildDspChain(ctx);
  if (!state.fileAudioSource) {
    state.fileAudioSource = ctx.createMediaElementSource(sourceVideo);
  }
  try { state.fileAudioSource.disconnect(); } catch {}
  try { nodes.analyser.disconnect(); } catch {}
  state.fileAudioSource.connect(nodes.highpass);
  nodes.analyser.connect(ctx.destination);
  nodes.analyser.connect(state.recordMixDest);
  startAudioMeter();
  return state.recordMixDest.stream;
}

function ensureBgAudioGraph() {
  const ctx = ensureAudioCtx();
  if (!ctx) return null;
  if (!state.bgAudioSource) {
    state.bgAudioSource = ctx.createMediaElementSource(bgVideo);
    state.bgAudioGain = ctx.createGain();
    state.bgAudioGain.gain.value = 0;
    state.bgAudioSource.connect(state.bgAudioGain);
    state.bgAudioGain.connect(ctx.destination);
    state.bgAudioGain.connect(state.recordMixDest);
  }
  return state.bgAudioGain;
}

function updateBgAudioMix() {
  const wantSound = state.bgMode === 'video' && state.bgVideoReady && state.bgVideoMixAudio && state.bgVideoVolume > 0;
  if (wantSound) {
    const g = ensureBgAudioGraph();
    bgVideo.muted = false;
    if (g) g.gain.value = state.bgVideoVolume;
  } else {
    if (state.bgAudioGain) state.bgAudioGain.gain.value = 0;
    bgVideo.muted = true;
  }
}

$('videoFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  stopCamera();
  stopUploadedVideo();

  state.sourceMode = 'file';
  state.uploadedFile = file;
  state.videoCues = [];
  updateExtractCapBtnVisibility();
  state.fileObjectUrl = URL.createObjectURL(file);
  sourceVideo.srcObject = null;
  sourceVideo.src = state.fileObjectUrl;
  sourceVideo.loop = true;
  sourceVideo.muted = false;
  state.lastVideoTime = -1;
  state.prevMask = null;

  try {
    await new Promise((resolve) => {
      if (sourceVideo.readyState >= 1) return resolve();
      sourceVideo.addEventListener('loadedmetadata', resolve, { once: true });
      setTimeout(resolve, 2500);
    });
    await sourceVideo.play();
    if (state.bgMode === 'video' && state.bgVideoReady && state.bgVideoSync) {
      bgVideo.currentTime = 0;
      bgVideo.play().catch(() => {});
      $('bgVidPlayBtn').textContent = '⏸ إيقاف';
    }
    $('emptyHint').classList.add('hidden');
    $('videoScrubber').classList.add('show');
    $('playPauseBtn').textContent = '⏸ إيقاف مؤقت';
    $('recordBtn').disabled = false;
    $('videoFileInfo').textContent = `✅ ${file.name} (${sourceVideo.videoWidth}×${sourceVideo.videoHeight})`;
    showToast('تم تحميل الفيديو محليًا بنجاح ✅');
  } catch {
    $('videoFileInfo').textContent = `تم اختيار ${file.name} — اضغط تشغيل للمتابعة.`;
    $('videoScrubber').classList.add('show');
    $('playPauseBtn').textContent = '▶ تشغيل';
    $('recordBtn').disabled = false;
    $('emptyHint').classList.add('hidden');
  }
});

// ---- Recording & 1080x1920 MP4 Export ----
function pickSupportedMime() {
  const prefs = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ];
  for (const m of prefs) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

function toggleRecording() {
  if (state.recorder && state.recorder.state === 'recording') {
    stopRecording();
  } else {
    startRecording();
  }
}

function startRecording() {
  const canvasStream = outputCanvas.captureStream(30);
  const tracks = [...canvasStream.getVideoTracks()];
  let hasMixedAudio = false;

  // Attach studio-processed audio track from mic (camera mode) or uploaded video (file mode)
  if (state.sourceMode === 'cam' && state.camStream && state.useMic) {
    if (state.recordMixDest && state.recordMixDest.stream.getAudioTracks().length) {
      hasMixedAudio = true;
    } else if (state.camStream.getAudioTracks().length) {
      tracks.push(state.camStream.getAudioTracks()[0]);
    }
  } else if (state.sourceMode === 'file') {
    try {
      const aStream = ensureFileAudioGraph();
      if (aStream && aStream.getAudioTracks().length) {
        hasMixedAudio = true;
      }
    } catch (e) {
      console.warn('Audio capture warning:', e);
    }
    if (sourceVideo.paused) {
      sourceVideo.play().catch(() => {});
      $('playPauseBtn').textContent = '⏸ إيقاف مؤقت';
    }
  }

  // Sync & optionally mix background match video audio into recording
  if (state.bgMode === 'video' && state.bgVideoReady) {
    updateBgAudioMix();
    if (state.bgVideoMixAudio && state.bgVideoVolume > 0 && state.recordMixDest) {
      hasMixedAudio = true;
    }
    if (state.bgVideoSync && bgVideo.paused) {
      bgVideo.play().catch(() => {});
      $('bgVidPlayBtn').textContent = '⏸ إيقاف';
    }
  }

  if (state.hookMode === 'auto' && state.hookSfx !== 'none') {
    ensureAudioCtx();
    hasMixedAudio = true;
  }

  if (state.bgmPlaying) {
    ensureAudioCtx();
    hasMixedAudio = true;
  } else if (state.bgmSyncRec && state.bgmVolume > 0 && state.bgmFileUrl && state.bgmSource === 'upload') {
    startBgm(true);
    hasMixedAudio = true;
  }

  if (hasMixedAudio && state.recordMixDest && state.recordMixDest.stream.getAudioTracks().length) {
    tracks.push(state.recordMixDest.stream.getAudioTracks()[0]);
  }

  const combined = new MediaStream(tracks);
  const mime = pickSupportedMime();
  state.recordedMime = mime;
  state.recordedChunks = [];

  try {
    state.recorder = new MediaRecorder(combined, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000 } : { videoBitsPerSecond: 6_000_000 });
  } catch {
    state.recorder = new MediaRecorder(combined);
  }

  state.recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) state.recordedChunks.push(ev.data);
  };
  state.recorder.onstop = finalizeRecording;
  state.recorder.start(250);

  if (state.hookMode === 'auto') {
    triggerHook(true);
  }

  if (state.tpMode !== 'off' && state.tpSyncRec) {
    state.tpScrollY = 0;
    state.tpRunning = true;
    state.tpLastFrameMs = performance.now();
    state.tpVoiceLastActiveMs = performance.now();
    applyTeleprompterTransform();
    updateTeleprompterUI();
  }

  state.recStartMs = Date.now();
  $('recordBtn').textContent = '⏹ إيقاف وحفظ MP4';
  $('recordBtn').classList.add('recording');
  $('recBadge').style.display = 'inline-block';
  $('exportBox').classList.remove('show');
  state.recTimerId = setInterval(() => {
    $('recBadge').textContent = `● ${formatTime((Date.now() - state.recStartMs) / 1000)}`;
  }, 500);
  showToast('بدأ التسجيل بدقة 1080×1920 مع الصوت ⏺');
}

function makeExportFilename(ext = 'mp4') {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `cirta_sport_${OUT_W}x${OUT_H}_${stamp}.${ext}`;
}

function cleanupAutoExportUI() {
  if (state.autoExportEndedHandler) {
    sourceVideo.removeEventListener('ended', state.autoExportEndedHandler);
    state.autoExportEndedHandler = null;
  }
  state.autoExportActive = false;
  sourceVideo.loop = true;
  $('autoExportProgress').style.display = 'none';
  $('autoExportBar').style.width = '0%';
  $('autoExportBtn').disabled = false;
  $('autoExportBtn').textContent = `⚡ تصدير الفيديو المرفوع بالكامل تلقائيًا (${OUT_W}×${OUT_H} MP4)`;
}

async function startAutoExportUploadedVideo() {
  if (state.sourceMode !== 'file' || !state.fileObjectUrl) {
    showToast('ارفع فيديو من جهازك أولاً لاستخدام التصدير التلقائي');
    return;
  }
  if (state.recorder && state.recorder.state === 'recording') {
    showToast('هناك تسجيل قيد التشغيل بالفعل');
    return;
  }
  if (!sourceVideo.duration || !Number.isFinite(sourceVideo.duration)) {
    showToast('انتظر لحظة حتى تكتمل قراءة مدة الفيديو ثم حاول مجددًا');
    return;
  }

  state.autoExportActive = true;
  state.autoExportCancel = false;
  $('autoExportBtn').disabled = true;
  $('autoExportBtn').textContent = '⏳ جاري التصدير التلقائي من البداية للنهاية...';
  $('autoExportProgress').style.display = 'block';
  $('autoExportBar').style.width = '0%';
  $('autoExportLabel').textContent = `⏳ جاري تجهيز البداية... 0% (00:00 / ${formatTime(sourceVideo.duration)})`;

  // Disable loop so the browser fires 'ended' cleanly on the exact final frame
  sourceVideo.pause();
  sourceVideo.loop = false;
  await new Promise((resolve) => {
    const onSeeked = () => {
      sourceVideo.removeEventListener('seeked', onSeeked);
      resolve();
    };
    sourceVideo.addEventListener('seeked', onSeeked, { once: true });
    sourceVideo.currentTime = 0;
    setTimeout(resolve, 600);
  });

  if (state.bgMode === 'video' && state.bgVideoReady && state.bgVideoSync) {
    bgVideo.currentTime = 0;
    bgVideo.play().catch(() => {});
    $('bgVidPlayBtn').textContent = '⏸ إيقاف';
  }

  state.lastVideoTime = -1;
  state.prevMask = null;

  const onEnded = () => {
    $('autoExportBar').style.width = '100%';
    $('autoExportLabel').textContent = '✅ اكتمل التشغيل — جاري إنهاء التصدير وتنقية الصوت...';
    setTimeout(() => {
      cleanupAutoExportUI();
      stopRecording();
    }, 180);
  };
  state.autoExportEndedHandler = onEnded;
  sourceVideo.addEventListener('ended', onEnded, { once: true });

  try {
    await sourceVideo.play();
    $('playPauseBtn').textContent = '⏸ إيقاف مؤقت';
    startRecording();
    showToast('بدأ التصدير التلقائي للفيديو بالكامل — سيتوقف تلقائيًا عند النهاية ⚡');
  } catch (err) {
    console.error('Auto-export error:', err);
    cleanupAutoExportUI();
    showToast('تعذّر بدء التشغيل للتصدير التلقائي');
  }
}

function cancelAutoExport() {
  state.autoExportCancel = true;
  cleanupAutoExportUI();
  sourceVideo.pause();
  $('playPauseBtn').textContent = '▶ تشغيل';
  if (state.recorder && state.recorder.state === 'recording') {
    stopRecording();
  }
  showToast('تم إلغاء التصدير التلقائي');
}

function stopRecording() {
  clearInterval(state.recTimerId);
  $('recBadge').style.display = 'none';
  $('recordBtn').textContent = '⏺ بدء التسجيل مع الصوت (MP4)';
  $('recordBtn').classList.remove('recording');
  if (state.autoExportActive) {
    cleanupAutoExportUI();
  }
  if (state.tpSyncRec && state.tpRunning) {
    state.tpRunning = false;
    updateTeleprompterUI();
  }
  if (state.bgmSyncRec && state.bgmPlaying && state.bgmStartedByRec) {
    stopBgm();
  }
  if (state.recorder && state.recorder.state !== 'inactive') {
    state.recorder.stop();
  }
}

async function finalizeRecording() {
  if (state.autoExportCancel) {
    state.autoExportCancel = false;
    state.recordedChunks = [];
    return;
  }

  if (state.exportUrl) {
    URL.revokeObjectURL(state.exportUrl);
    state.exportUrl = null;
  }

  const rawType = state.recordedMime || 'video/webm';
  const rawBlob = new Blob(state.recordedChunks, { type: rawType });
  const isNativeMp4 = /mp4/i.test(rawType);
  const srcExt = isNativeMp4 ? 'mp4' : 'webm';
  const outFilename = makeExportFilename('mp4');

  $('exportBox').classList.add('show');
  const dl = $('downloadLink');
  const st = $('exportStatus');
  const title = $('exportTitle');

  // ALWAYS pass through LOCAL FFmpeg when available so EVERY video (even native MP4!)
  // gets studio FFT denoising, broadcast EQ, -14 LUFS loudness, constant 30fps H.264 & faststart!
  if (state.ffmpegAvailable) {
    title.textContent = `⏳ جاري تنقية الصوت وإخراج ${OUT_W}×${OUT_H} MP4 محليًا...`;
    st.textContent = 'تُطبَّق الآن تنقية FFmpeg FFT وموازنة الصوت الإذاعي (-14 LUFS) وترميز H.264 المتوافق مع يوتيوب وتيك توك وريلز على جهازك فقط.';
    dl.style.pointerEvents = 'none';
    dl.style.opacity = '0.5';
    try {
      const q = new URLSearchParams({
        ext: srcExt,
        w: String(OUT_W),
        h: String(OUT_H),
        denoise: state.denoise ? '1' : '0',
        enhance: state.enhanceVoice ? '1' : '0',
        strength: String(state.denoiseStrength),
        boost: String(state.voiceBoost)
      });
      const resp = await fetch(`/api/convert-mp4?${q.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: rawBlob
      });
      if (!resp.ok) throw new Error('Conversion failed');
      const mp4Blob = await resp.blob();
      state.exportUrl = URL.createObjectURL(mp4Blob);
      dl.href = state.exportUrl;
      dl.download = outFilename;
      dl.textContent = `⬇ تنزيل الفيديو ${OUT_W}×${OUT_H} MP4 (صوت منقّى)`;
      dl.style.pointerEvents = 'auto';
      dl.style.opacity = '1';
      title.textContent = '✅ تم الإخراج وتنقية الصوت عبر FFmpeg بنجاح';
      st.textContent = `الحجم: ${(mp4Blob.size / (1024 * 1024)).toFixed(2)} MB • ${OUT_W}×${OUT_H} • 30 FPS H.264 + AAC (-14 LUFS).`;
      showToast('تم إخراج الفيديو بصوت إذاعي منقّى وجاهز للتنزيل ✅');
      return;
    } catch (err) {
      console.error('FFmpeg conversion error:', err);
      dl.style.pointerEvents = 'auto';
      dl.style.opacity = '1';
    }
  }

  // Fallback when FFmpeg server is unavailable or errored (or inside Android APK)
  if (isNativeMp4) {
    state.exportUrl = URL.createObjectURL(rawBlob);
    state.lastExportBlob = rawBlob;
    state.lastExportFilename = outFilename;
    state.lastExportMime = 'video/mp4';
    dl.href = state.exportUrl;
    dl.download = outFilename;
    dl.textContent = IS_ANDROID_APP ? `💾 حفظ الفيديو في الهاتف (${OUT_W}×${OUT_H} MP4)` : `⬇ تنزيل الفيديو ${OUT_W}×${OUT_H} MP4`;
    title.textContent = '✅ جاهز للحفظ بصيغة MP4';
    st.textContent = `تم التسجيل مباشرة بصيغة MP4 (${(rawBlob.size / (1024 * 1024)).toFixed(2)} MB).`;
    showToast('التسجيل جاهز للحفظ بصيغة MP4 ✅');
    return;
  }

  const webmName = makeExportFilename('webm');
  state.exportUrl = URL.createObjectURL(rawBlob);
  state.lastExportBlob = rawBlob;
  state.lastExportFilename = webmName;
  state.lastExportMime = 'video/webm';
  dl.href = state.exportUrl;
  dl.download = webmName;
  dl.textContent = IS_ANDROID_APP ? '💾 حفظ الفيديو في الهاتف (WebM)' : '⬇ تنزيل الفيديو (WebM)';
  title.textContent = '✅ اكتمل التسجيل (بصيغة WebM)';
  st.textContent = IS_ANDROID_APP
    ? `الحجم: ${(rawBlob.size / (1024 * 1024)).toFixed(2)} MB • اضغط للحفظ داخل Downloads/CirtaSport على هاتفك.`
    : 'لتحويل تلقائي إلى MP4 وتنقية الصوت افتح التطبيق عبر start_app.bat ليعمل محوّل FFmpeg المحلي.';
}

async function saveBlobToAndroid(blob, filename, mimeType) {
  if (!window.CirtaAndroid) return false;
  try {
    showToast('⏳ جاري حفظ الملف في ذاكرة الهاتف...');
    const id = window.CirtaAndroid.beginFile(filename, mimeType || 'application/octet-stream');
    if (!id) throw new Error('beginFile failed');
    const buf = new Uint8Array(await blob.arrayBuffer());
    const chunkSize = 180 * 1024; // 180KB chunks stay well below Android Binder limit
    for (let offset = 0; offset < buf.length; offset += chunkSize) {
      const slice = buf.subarray(offset, Math.min(buf.length, offset + chunkSize));
      let bin = '';
      for (let i = 0; i < slice.length; i++) bin += String.fromCharCode(slice[i]);
      window.CirtaAndroid.appendChunk(id, btoa(bin));
    }
    const ok = window.CirtaAndroid.finishFile(id);
    if (ok) {
      showToast('✅ تم الحفظ في Downloads/CirtaSport بنجاح!');
      return true;
    }
    throw new Error('finishFile failed');
  } catch (err) {
    console.error('Android save error:', err);
    showToast('تعذّر حفظ الملف على الهاتف — تأكد من المساحة المتاحة');
    return false;
  }
}

// ---- Drag directly on Canvas to move Person ----
canvasFrame.addEventListener('pointerdown', (e) => {
  state.dragging = true;
  state.dragStartX = e.clientX;
  state.dragStartY = e.clientY;
  state.dragOrigX = state.posX;
  state.dragOrigY = state.posY;
  canvasFrame.setPointerCapture(e.pointerId);
});

canvasFrame.addEventListener('pointermove', (e) => {
  if (!state.dragging) return;
  const rect = canvasFrame.getBoundingClientRect();
  const ratioX = OUT_W / rect.width;
  const ratioY = OUT_H / rect.height;
  const maxX = OUT_W > OUT_H ? 680 : 420;
  state.posX = Math.max(-maxX, Math.min(maxX, Math.round(state.dragOrigX + (e.clientX - state.dragStartX) * ratioX)));
  state.posY = Math.max(-500, Math.min(500, Math.round(state.dragOrigY + (e.clientY - state.dragStartY) * ratioY)));
  $('posXSlider').value = state.posX;
  $('posYSlider').value = state.posY;
  $('valPosX').textContent = `${state.posX} px`;
  $('valPosY').textContent = `${state.posY} px`;
});

canvasFrame.addEventListener('pointerup', () => { state.dragging = false; });
canvasFrame.addEventListener('pointercancel', () => { state.dragging = false; });

// ---- UI Event Wiring ----
$('srcCamTab').addEventListener('click', () => {
  state.sourceMode = 'cam';
  $('srcCamTab').classList.add('active');
  $('srcFileTab').classList.remove('active');
  $('camPanel').style.display = 'block';
  $('filePanel').style.display = 'none';
  updateExtractCapBtnVisibility();
});
$('srcFileTab').addEventListener('click', () => {
  state.sourceMode = 'file';
  $('srcFileTab').classList.add('active');
  $('srcCamTab').classList.remove('active');
  $('filePanel').style.display = 'block';
  $('camPanel').style.display = 'none';
  updateExtractCapBtnVisibility();
});

function drawLogoOverlay(ctx) {
  if (!state.showLogo) return;
  const img = state.logoStyle === 'wordmark' ? state.logoWordImg : state.logoBadgeImg;
  if (!img || !img.naturalWidth) return;

  const isWide = OUT_W > OUT_H;
  const pad = 42;
  const topY = isWide ? 42 : 96;
  ctx.save();
  ctx.globalAlpha = state.logoAlpha;

  if (state.logoStyle === 'wordmark') {
    const aspect = img.naturalWidth / img.naturalHeight;
    const w = Math.round(state.logoSize * 1.45);
    const h = Math.round(w / aspect);
    const boxPadX = 22, boxPadY = 14;
    const bw = w + boxPadX * 2;
    const bh = h + boxPadY * 2;
    const x = state.logoPos.endsWith('l') ? pad : OUT_W - pad - bw;
    const y = state.logoPos.startsWith('t') ? topY : OUT_H - pad - bh;

    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, 22);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(225, 29, 72, 0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.drawImage(img, x + boxPadX, y + boxPadY, w, h);
  } else {
    const size = state.logoSize;
    const x = state.logoPos.endsWith('l') ? pad : OUT_W - pad - size;
    const y = state.logoPos.startsWith('t') ? topY : OUT_H - pad - size;

    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 22;
    ctx.drawImage(img, x, y, size, size);
  }
  ctx.restore();
}

function renderBgGallery() {
  const box = $('bgGallery');
  if (!box) return;
  const items = STUDIO_GALLERY.filter((x) => state.bgCatFilter === 'all' || x.cat === state.bgCatFilter);
  box.innerHTML = items.map((item) => `
    <button type="button" class="bg-thumb ${state.selectedBgId === item.id && state.bgMode === 'gallery' ? 'active' : ''}" data-bgid="${item.id}" title="${item.label}">
      <img src="${item.src}" alt="${item.label}" loading="lazy" />
      <span>${item.label}</span>
    </button>
  `).join('');
  box.querySelectorAll('[data-bgid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedBgId = btn.dataset.bgid;
      setBgTab('gallery');
      renderBgGallery();
      const found = STUDIO_GALLERY.find((x) => x.id === state.selectedBgId);
      if (found) showToast(`تم اختيار خلفية: ${found.label} ⚽`);
    });
  });
}

document.querySelectorAll('#bgCatChips [data-bgcat]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.bgCatFilter = btn.dataset.bgcat;
    document.querySelectorAll('#bgCatChips [data-bgcat]').forEach((b) => b.classList.toggle('active', b === btn));
    renderBgGallery();
  });
});

function setBgTab(mode) {
  state.bgMode = mode;
  state.bgDirty = true;
  $('bgGalleryTab').classList.toggle('active', mode === 'gallery');
  $('bgVideoTab').classList.toggle('active', mode === 'video');
  $('bgStudioTab').classList.toggle('active', mode === 'studio');
  $('bgImageTab').classList.toggle('active', mode === 'image');
  $('bgGalleryPanel').style.display = mode === 'gallery' ? 'block' : 'none';
  $('bgVideoPanel').style.display = mode === 'video' ? 'block' : 'none';
  $('bgStudioInfo').style.display = mode === 'studio' ? 'block' : 'none';
  $('bgImagePanel').style.display = mode === 'image' ? 'block' : 'none';
  updateBgAudioMix();
  renderBgGallery();
}

$('bgGalleryTab').addEventListener('click', () => setBgTab('gallery'));
$('bgVideoTab').addEventListener('click', () => setBgTab('video'));
$('bgStudioTab').addEventListener('click', () => setBgTab('studio'));
$('bgImageTab').addEventListener('click', () => setBgTab('image'));

// ---- Background Match/Highlights Video Controls ----
function updateBgVidFitUI() {
  const yCtrl = $('bgVidYControl');
  if (yCtrl) {
    yCtrl.style.display = state.bgVideoFit === 'cover' ? 'none' : 'block';
  }
}

function clearBackgroundVideo() {
  bgVideo.pause();
  bgVideo.removeAttribute('src');
  bgVideo.load();
  if (state.bgVideoUrl) {
    URL.revokeObjectURL(state.bgVideoUrl);
    state.bgVideoUrl = null;
  }
  state.bgVideoReady = false;
  updateBgAudioMix();
  $('bgVideoControls').style.display = 'none';
  $('bgVideoInfo').textContent = 'ارفع مقطع مباراة أو مهارات رياضية ليعمل في الخلفية بينما تظهر أنت معزول الخلفية للتعليق عليه.';
  $('bgVideoInput').value = '';
  setBgTab('gallery');
}

$('bgVideoInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (state.bgVideoUrl) {
    URL.revokeObjectURL(state.bgVideoUrl);
    state.bgVideoUrl = null;
  }
  state.bgVideoUrl = URL.createObjectURL(file);
  bgVideo.src = state.bgVideoUrl;
  bgVideo.loop = state.bgVideoLoop;
  bgVideo.playbackRate = state.bgVideoSpeed;
  bgVideo.muted = !state.bgVideoMixAudio;

  try {
    await new Promise((resolve) => {
      if (bgVideo.readyState >= 1) return resolve();
      bgVideo.addEventListener('loadedmetadata', resolve, { once: true });
      setTimeout(resolve, 3000);
    });
    state.bgVideoReady = true;
    // Smart auto-fit: horizontal 16:9 match clip -> cinema mode; vertical 9:16 clip -> cover mode
    const autoFit = bgVideo.videoWidth > bgVideo.videoHeight ? 'cinema' : 'cover';
    state.bgVideoFit = autoFit;
    $('bgVidFitSelect').value = autoFit;
    updateBgVidFitUI();

    // Keep match highlights crisp by setting blur to 0 automatically
    state.blur = 0;
    $('blurSlider').value = 0;
    $('valBlur').textContent = '0 px';

    await bgVideo.play();
    $('bgVidPlayBtn').textContent = '⏸ إيقاف';
    $('bgVideoControls').style.display = 'block';
    $('bgVideoInfo').textContent = `✅ ${file.name} (${bgVideo.videoWidth}×${bgVideo.videoHeight})`;
    setBgTab('video');
    updateBgAudioMix();
    showToast('فيديو المباريات يعمل الآن في الخلفية ⚽🎬');
  } catch (err) {
    console.warn('Background video load warning:', err);
    state.bgVideoReady = true;
    $('bgVideoControls').style.display = 'block';
    $('bgVidPlayBtn').textContent = '▶ تشغيل';
    $('bgVideoInfo').textContent = `تم اختيار ${file.name} — اضغط تشغيل للمتابعة.`;
    setBgTab('video');
  }
});

$('bgVidPlayBtn').addEventListener('click', () => {
  if (!state.bgVideoReady) return;
  if (bgVideo.paused) {
    bgVideo.play().catch(() => {});
    $('bgVidPlayBtn').textContent = '⏸ إيقاف';
  } else {
    bgVideo.pause();
    $('bgVidPlayBtn').textContent = '▶ تشغيل';
  }
});

$('bgVidRestartBtn').addEventListener('click', () => {
  if (!state.bgVideoReady) return;
  bgVideo.currentTime = 0;
  bgVideo.play().catch(() => {});
  $('bgVidPlayBtn').textContent = '⏸ إيقاف';
});

$('bgVidSeekSlider').addEventListener('input', (e) => {
  if (bgVideo.duration > 0) {
    bgVideo.currentTime = (Number(e.target.value) / 1000) * bgVideo.duration;
  }
});

$('bgVidSpeedSelect').addEventListener('change', (e) => {
  state.bgVideoSpeed = Number(e.target.value) || 1;
  bgVideo.playbackRate = state.bgVideoSpeed;
  showToast(`سرعة اللقطات: ${state.bgVideoSpeed}×`);
});

$('bgVidFitSelect').addEventListener('change', (e) => {
  state.bgVideoFit = e.target.value;
  updateBgVidFitUI();
});

$('bgVidYSlider').addEventListener('input', (e) => {
  state.bgVideoY = Number(e.target.value);
  $('valBgVidY').textContent = `${state.bgVideoY}%`;
});

$('bgVidDimSlider').addEventListener('input', (e) => {
  state.bgVideoDim = Number(e.target.value) / 100;
  $('valBgVidDim').textContent = `${e.target.value}%`;
});

$('bgVidLoopCheck').addEventListener('change', (e) => {
  state.bgVideoLoop = e.target.checked;
  bgVideo.loop = state.bgVideoLoop;
});

$('bgVidSyncCheck').addEventListener('change', (e) => {
  state.bgVideoSync = e.target.checked;
});

$('bgVidAudioCheck').addEventListener('change', (e) => {
  state.bgVideoMixAudio = e.target.checked;
  $('bgVidVolControl').style.display = state.bgVideoMixAudio ? 'block' : 'none';
  updateBgAudioMix();
  if (state.bgVideoMixAudio) {
    showToast('تم تفعيل دمج صوت لقطات المباراة 🔊');
  }
});

$('bgVidVolSlider').addEventListener('input', (e) => {
  state.bgVideoVolume = Number(e.target.value) / 100;
  $('valBgVidVol').textContent = `${e.target.value}%`;
  updateBgAudioMix();
});

$('clearBgVidBtn').addEventListener('click', clearBackgroundVideo);

$('bgImageInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (state.bgImageUrl) {
    URL.revokeObjectURL(state.bgImageUrl);
    state.bgImageUrl = null;
  }
  const objUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    state.bgImageUrl = objUrl;
    state.bgImage = img;
    setBgTab('image');
    $('bgFileInfo').textContent = `✅ ${file.name} (${img.naturalWidth}×${img.naturalHeight})`;
    showToast('تم تطبيق صورة الخلفية بنجاح 🖼️');
  };
  img.src = objUrl;
});

$('clearBgBtn').addEventListener('click', () => setBgTab('gallery'));

// Logo overlay controls
$('showLogoCheck').addEventListener('change', (e) => { state.showLogo = e.target.checked; });
$('logoBadgeBtn').addEventListener('click', () => {
  state.logoStyle = 'badge';
  $('logoBadgeBtn').classList.add('active');
  $('logoWordBtn').classList.remove('active');
});
$('logoWordBtn').addEventListener('click', () => {
  state.logoStyle = 'wordmark';
  $('logoWordBtn').classList.add('active');
  $('logoBadgeBtn').classList.remove('active');
});
$('logoPosSelect').addEventListener('change', (e) => { state.logoPos = e.target.value; });
$('logoSizeSlider').addEventListener('input', (e) => {
  state.logoSize = Number(e.target.value);
  $('valLogoSize').textContent = `${state.logoSize} px`;
});
$('logoAlphaSlider').addEventListener('input', (e) => {
  state.logoAlpha = Number(e.target.value) / 100;
  $('valLogoAlpha').textContent = `${e.target.value}%`;
});

$('startCamBtn').addEventListener('click', startCamera);
$('stopCamBtn').addEventListener('click', stopCamera);
$('mirrorCheck').addEventListener('change', (e) => { state.mirror = e.target.checked; });
$('micCheck').addEventListener('change', (e) => { state.useMic = e.target.checked; });
$('recordBtn').addEventListener('click', toggleRecording);
$('autoExportBtn').addEventListener('click', startAutoExportUploadedVideo);
$('cancelAutoExportBtn').addEventListener('click', cancelAutoExport);
$('discardExportBtn').addEventListener('click', () => $('exportBox').classList.remove('show'));

$('downloadLink').addEventListener('click', (e) => {
  if (IS_ANDROID_APP && state.lastExportBlob) {
    e.preventDefault();
    saveBlobToAndroid(state.lastExportBlob, state.lastExportFilename || makeExportFilename('mp4'), state.lastExportMime || 'video/mp4');
  }
});

$('snapshotBtn').addEventListener('click', () => {
  const snapName = makeExportFilename('png');
  if (IS_ANDROID_APP) {
    outputCanvas.toBlob((blob) => {
      if (blob) saveBlobToAndroid(blob, snapName, 'image/png');
    }, 'image/png');
    return;
  }
  const a = document.createElement('a');
  a.href = outputCanvas.toDataURL('image/png');
  a.download = snapName;
  a.click();
  showToast(`تم حفظ لقطة ${OUT_W}×${OUT_H} 📸`);
});

$('playPauseBtn').addEventListener('click', () => {
  if (sourceVideo.paused) {
    sourceVideo.play().catch(() => {});
    $('playPauseBtn').textContent = '⏸ إيقاف مؤقت';
    if (state.bgMode === 'video' && state.bgVideoReady && state.bgVideoSync) {
      bgVideo.play().catch(() => {});
      $('bgVidPlayBtn').textContent = '⏸ إيقاف';
    }
  } else {
    sourceVideo.pause();
    $('playPauseBtn').textContent = '▶ تشغيل';
    if (state.bgMode === 'video' && state.bgVideoReady && state.bgVideoSync) {
      bgVideo.pause();
      $('bgVidPlayBtn').textContent = '▶ تشغيل';
    }
  }
});
$('restartVidBtn').addEventListener('click', () => {
  sourceVideo.currentTime = 0;
  sourceVideo.play().catch(() => {});
  $('playPauseBtn').textContent = '⏸ إيقاف مؤقت';
  if (state.bgMode === 'video' && state.bgVideoReady && state.bgVideoSync) {
    bgVideo.currentTime = 0;
    bgVideo.play().catch(() => {});
    $('bgVidPlayBtn').textContent = '⏸ إيقاف';
  }
});
$('seekSlider').addEventListener('input', (e) => {
  if (sourceVideo.duration > 0) {
    sourceVideo.currentTime = (Number(e.target.value) / 1000) * sourceVideo.duration;
  }
});

// Sliders
$('blurSlider').addEventListener('input', (e) => {
  state.blur = Number(e.target.value);
  $('valBlur').textContent = `${state.blur} px`;
  state.bgDirty = true;
});
$('lightColor').addEventListener('input', (e) => {
  state.lightColor = e.target.value;
  $('valColor').textContent = e.target.value;
  state.bgDirty = true;
});
document.querySelectorAll('.swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    const c = btn.dataset.color;
    state.lightColor = c;
    $('lightColor').value = c;
    $('valColor').textContent = c;
    state.bgDirty = true;
  });
});
$('glowSlider').addEventListener('input', (e) => {
  state.glow = Number(e.target.value) / 100;
  $('valGlow').textContent = `${e.target.value}%`;
  state.bgDirty = true;
});
$('tintSlider').addEventListener('input', (e) => {
  state.tint = Number(e.target.value) / 100;
  $('valTint').textContent = `${e.target.value}%`;
});
$('scaleSlider').addEventListener('input', (e) => {
  state.scale = Number(e.target.value) / 100;
  $('valScale').textContent = `${e.target.value}%`;
});
$('posXSlider').addEventListener('input', (e) => {
  state.posX = Number(e.target.value);
  $('valPosX').textContent = `${state.posX} px`;
});
$('posYSlider').addEventListener('input', (e) => {
  state.posY = Number(e.target.value);
  $('valPosY').textContent = `${state.posY} px`;
});
function applyPresenterPlacement(scalePct, px, py) {
  state.scale = scalePct / 100;
  state.posX = px;
  state.posY = py;
  $('scaleSlider').value = scalePct;
  $('posXSlider').value = px;
  $('posYSlider').value = py;
  $('valScale').textContent = `${scalePct}%`;
  $('valPosX').textContent = `${px} px`;
  $('valPosY').textContent = `${py} px`;
}

$('resetPosBtn').addEventListener('click', () => applyPresenterPlacement(100, 0, 0));

document.querySelectorAll('#presenterPosPresets [data-pospreset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = btn.dataset.pospreset;
    const isWide = OUT_W > OUT_H;
    const cornerX = isWide ? 520 : 210;
    if (p === 'react_center') {
      applyPresenterPlacement(68, 0, 40);
      showToast('تموضع ريأكشن وسط — الشاشة العلوية واضحة للمباراة 🎬');
    } else if (p === 'react_right') {
      applyPresenterPlacement(62, cornerX, 40);
      showToast('تموضع أسفل اليمين للتعليق على اللقطات ↘');
    } else if (p === 'react_left') {
      applyPresenterPlacement(62, -cornerX, 40);
      showToast('تموضع أسفل اليسار للتعليق على اللقطات ↙');
    } else {
      applyPresenterPlacement(100, 0, 0);
      showToast('تموضع المقدم بالحجم الكامل 🧍');
    }
  });
});

$('modelSelect').addEventListener('change', (e) => initSegmenter(e.target.value));
$('threshSlider').addEventListener('input', (e) => {
  state.threshold = Number(e.target.value);
  $('valThresh').textContent = state.threshold.toFixed(2);
});
$('featherSlider').addEventListener('input', (e) => {
  state.feather = Number(e.target.value);
  $('valFeather').textContent = `${state.feather} px`;
});
$('smoothSlider').addEventListener('input', (e) => {
  state.smooth = Number(e.target.value) / 100;
  $('valSmooth').textContent = `${e.target.value}%`;
});
$('keepObjectsCheck').addEventListener('change', (e) => {
  state.keepObjects = e.target.checked;
});

// Audio Enhancement & Noise Cancellation controls
$('denoiseCheck').addEventListener('change', (e) => {
  state.denoise = e.target.checked;
  applyDspParams();
});
$('enhanceVoiceCheck').addEventListener('change', (e) => {
  state.enhanceVoice = e.target.checked;
  applyDspParams();
});
$('denoiseSlider').addEventListener('input', (e) => {
  state.denoiseStrength = Number(e.target.value);
  $('valDenoise').textContent = `${state.denoiseStrength}%`;
  applyDspParams();
});
$('boostSlider').addEventListener('input', (e) => {
  state.voiceBoost = Number(e.target.value);
  $('valBoost').textContent = `${state.voiceBoost}%`;
  applyDspParams();
});

// =========================================================================
// Live Speech-to-Text Captions (Optional in Video or Preview Only)
// =========================================================================
const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition || null;

function isRtlCaptionLang() {
  return String(state.captionLang || 'ar').toLowerCase().startsWith('ar');
}

function getStudioFont(fontMode, sizePx, weight = 700) {
  if (fontMode === 'amiri') {
    const optSize = Math.round(sizePx * 1.14);
    return `${weight} ${optSize}px 'Amiri', 'Traditional Arabic', Georgia, serif`;
  }
  return `900 ${sizePx}px 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif`;
}

function drawRoyalOrnamentDiamond(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 1.35, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 1.35, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function updateExtractCapBtnVisibility() {
  const btn = $('extractVideoCapBtn');
  if (!btn) return;
  btn.style.display = (state.sourceMode === 'file' && state.uploadedFile) ? 'inline-flex' : 'none';
}

function updateCaptionUI() {
  document.querySelectorAll('#captionModeToggle [data-capmode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.capmode === state.captionMode);
  });

  const qBtn = $('quickCaptionBtn');
  const stBadge = $('captionStatusBadge');
  const micBadge = $('captionMicBadge');
  const listenBtn = $('toggleListenBtn');

  if (qBtn) {
    qBtn.classList.remove('btn-caption-on', 'btn-caption-preview');
    if (state.captionMode === 'video') {
      qBtn.textContent = '💬 الكتابة: داخل الفيديو ✓';
      qBtn.classList.add('btn-caption-on');
    } else if (state.captionMode === 'preview') {
      qBtn.textContent = '👁️ الكتابة: معاينة فقط';
      qBtn.classList.add('btn-caption-preview');
    } else {
      qBtn.textContent = '💬 الكتابة: معطّلة';
    }
  }

  if (stBadge) {
    if (state.captionMode === 'off') {
      stBadge.textContent = 'معطّل';
      stBadge.className = 'badge';
    } else if (state.speechListening) {
      stBadge.textContent = state.captionMode === 'video' ? '🎤 يستمع (تُضاف للفيديو)' : '🎤 يستمع (معاينة فقط)';
      stBadge.className = 'badge local';
    } else if (state.videoCues.length > 0 && state.sourceMode === 'file') {
      stBadge.textContent = `✅ جاهز من الفيديو (${state.videoCues.length} مقطع)`;
      stBadge.className = 'badge local';
    } else {
      stBadge.textContent = state.captionMode === 'video' ? 'جاهز للإضافة في الفيديو' : 'وضع المعاينة فقط';
      stBadge.className = 'badge loading';
    }
  }

  if (micBadge) {
    micBadge.style.display = (state.speechListening && state.captionMode !== 'off') ? 'inline-block' : 'none';
  }

  if (listenBtn) {
    if (!SpeechRecognitionAPI) {
      listenBtn.textContent = '⚠️ المتصفح لا يدعم التعرّف الفوري على الصوت';
      listenBtn.disabled = true;
    } else {
      listenBtn.disabled = false;
      listenBtn.textContent = state.speechListening ? '⏹ إيقاف الاستماع لصوتي' : '🎤 بدء الاستماع لصوتي الآن';
    }
  }
}

function setCaptionMode(mode, autoListen = true) {
  state.captionMode = mode;
  if (mode === 'off') {
    stopSpeechRecognition();
    const ov = $('captionPreviewOverlay');
    if (ov) ov.style.display = 'none';
  } else if (autoListen && SpeechRecognitionAPI && !state.speechListening && !(state.sourceMode === 'file' && state.videoCues.length > 0)) {
    startSpeechRecognition();
  }
  updateCaptionUI();
}

function startSpeechRecognition() {
  if (!SpeechRecognitionAPI) {
    showToast('استخدم متصفح Chrome أو Edge لتفعيل الكتابة التلقائية أثناء الحديث');
    return;
  }
  if (state.captionMode === 'off') {
    state.captionMode = 'video';
  }
  clearTimeout(state.speechRestartTimer);
  state.speechWantListening = true;

  if (state.speechRec) {
    try { state.speechRec.onend = null; state.speechRec.stop(); } catch {}
    state.speechRec = null;
  }

  const rec = new SpeechRecognitionAPI();
  rec.lang = state.captionLang;
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  rec.onstart = () => {
    state.speechListening = true;
    updateCaptionUI();
  };

  rec.onresult = (event) => {
    let interim = '';
    let newlyFinal = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const txt = (res[0] && res[0].transcript ? res[0].transcript : '').trim();
      if (!txt) continue;
      if (res.isFinal) {
        newlyFinal += (newlyFinal ? ' ' : '') + txt;
      } else {
        interim += (interim ? ' ' : '') + txt;
      }
    }

    const now = performance.now();
    if (newlyFinal) {
      // Keep a short rolling phrase if previous final phrase was just spoken
      const combinePrev = state.lastFinalPhrase && (now - state.lastFinalAt < 1100) && (state.lastFinalPhrase.split(/\s+/).length < 6);
      const phrase = combinePrev ? `${state.lastFinalPhrase} ${newlyFinal}` : newlyFinal;
      state.lastFinalPhrase = phrase;
      state.lastFinalAt = now;
      state.captionText = phrase.trim();
      state.captionUpdatedAt = now;
      state.captionWordPopAt = now;
      state.captionManualLock = false;
    } else if (interim) {
      const combinePrev = state.lastFinalPhrase && (now - state.lastFinalAt < 900) && (state.lastFinalPhrase.split(/\s+/).length < 5);
      state.captionText = (combinePrev ? `${state.lastFinalPhrase} ${interim}` : interim).trim();
      state.captionUpdatedAt = now;
      state.captionWordPopAt = now;
      state.captionManualLock = false;
    }

    const liveInput = $('captionLiveInput');
    if (liveInput && document.activeElement !== liveInput && state.captionText) {
      liveInput.value = state.captionText;
    }
  };

  rec.onerror = (e) => {
    const code = e && e.error ? e.error : '';
    if (code === 'no-speech' || code === 'aborted') return;
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      state.speechWantListening = false;
      state.speechListening = false;
      showToast('يرجى السماح للمتصفح باستخدام الميكروفون لتفعيل الكتابة التلقائية');
      updateCaptionUI();
    } else if (code === 'network') {
      showToast('تعذّر الاتصال بخدمة التعرّف على الصوت — تحقق من الإنترنت');
    }
  };

  rec.onend = () => {
    state.speechListening = false;
    updateCaptionUI();
    if (state.speechWantListening && state.captionMode !== 'off') {
      clearTimeout(state.speechRestartTimer);
      state.speechRestartTimer = setTimeout(() => {
        if (state.speechWantListening && state.captionMode !== 'off') {
          startSpeechRecognition();
        }
      }, 280);
    }
  };

  state.speechRec = rec;
  try {
    rec.start();
  } catch (err) {
    console.warn('SpeechRecognition start error:', err);
  }
  updateCaptionUI();
}

function stopSpeechRecognition() {
  state.speechWantListening = false;
  clearTimeout(state.speechRestartTimer);
  if (state.speechRec) {
    try {
      state.speechRec.onend = null;
      state.speechRec.stop();
    } catch {}
    state.speechRec = null;
  }
  state.speechListening = false;
  updateCaptionUI();
}

function getActiveCaption(nowMs) {
  if (state.captionMode === 'off') return { text: '', alpha: 0 };

  // Synced captions for uploaded video if extracted and not currently overriding with live mic/manual text
  if (state.sourceMode === 'file' && state.videoCues.length > 0 && !state.speechListening && !state.captionManualLock) {
    const t = sourceVideo.currentTime || 0;
    const cue = state.videoCues.find((c) => t >= c.start - 0.08 && t <= c.end + 0.16);
    if (cue && cue.text) {
      return { text: cue.text, alpha: 1 };
    }
    return { text: '', alpha: 0 };
  }

  const txt = (state.captionText || '').trim();
  if (!txt) return { text: '', alpha: 0 };

  const ageSec = (nowMs - state.captionUpdatedAt) / 1000;
  const holdSec = state.captionManualLock ? 15 : state.captionHoldSec;
  if (ageSec > holdSec) return { text: '', alpha: 0 };

  const fadeWindow = 0.45;
  const alpha = ageSec > holdSec - fadeWindow
    ? Math.max(0, (holdSec - ageSec) / fadeWindow)
    : 1;
  return { text: txt, alpha };
}

function wrapCaptionLines(ctx, text, maxWidth) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  // Keep only the latest 2 crisp lines so live speech rolls smoothly like Reels/TikTok
  return lines.length > 2 ? lines.slice(-2) : lines;
}

function drawCaptionOverlay(ctx, text, alpha, nowMs) {
  const fontSize = state.captionSize;
  const isAmiri = state.captionFont === 'amiri' || state.captionStyle === 'amiri_royal';
  const rtl = isRtlCaptionLang();
  const maxWidth = Math.min(1380, OUT_W * 0.82);
  const lineHeight = Math.round(fontSize * (isAmiri ? 1.56 : 1.36));

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = getStudioFont(isAmiri ? 'amiri' : 'modern', fontSize, 700);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const lines = wrapCaptionLines(ctx, text, maxWidth);
  if (!lines.length) {
    ctx.restore();
    return;
  }

  const centerY = Math.round((state.captionY / 100) * OUT_H);
  const blockH = lines.length * lineHeight;
  const startY = Math.round(centerY - blockH / 2 + lineHeight / 2);

  // Subtle pop animation on new words in Reels style
  const popAge = (nowMs - state.captionWordPopAt) / 1000;
  const popScale = (state.captionStyle === 'reels' && popAge >= 0 && popAge < 0.14)
    ? 1 + (1 - popAge / 0.14) * 0.045
    : 1;

  if (popScale !== 1) {
    ctx.translate(OUT_W / 2, centerY);
    ctx.scale(popScale, popScale);
    ctx.translate(-OUT_W / 2, -centerY);
  }

  if (state.captionStyle === 'amiri_royal') {
    const { r, g, b } = hexToRgb(state.captionColor);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const padX = 56;
    const padY = 34;
    const boxW = Math.min(OUT_W - 68, Math.max(460, widest + padX * 2));
    const boxH = blockH + padY * 2;
    const boxX = Math.round((OUT_W - boxW) / 2);
    const boxY = Math.round(centerY - boxH / 2);

    // Rich obsidian-velvet royal plaque
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 10;
    const bgGrad = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);
    bgGrad.addColorStop(0, 'rgba(10, 14, 26, 0.90)');
    bgGrad.addColorStop(1, 'rgba(5, 8, 16, 0.93)');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 24);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Outer metallic border + inner recessed ornamental hairline
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.72)`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 24);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.34)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX + 10, boxY + 10, boxW - 20, boxH - 20, 16);
    ctx.stroke();

    // Ornamental royal diamonds on top & bottom center
    drawRoyalOrnamentDiamond(ctx, OUT_W / 2, boxY + 10, 6.5, state.captionColor);
    drawRoyalOrnamentDiamond(ctx, OUT_W / 2, boxY + boxH - 10, 6.5, state.captionColor);

    // Crisp ivory-white Amiri typography with subtle golden highlight on active newest word
    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      const isLastLine = idx === lines.length - 1;
      const words = line.split(' ').filter(Boolean);

      if (!isLastLine || words.length <= 1) {
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = (isLastLine && words.length === 1) ? state.captionColor : '#fdfcf7';
        ctx.fillText(line, OUT_W / 2, y);
        return;
      }

      const spaceW = ctx.measureText(' ').width;
      const widths = words.map((w) => ctx.measureText(w).width);
      const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * (words.length - 1);
      let cursorX = rtl ? (OUT_W / 2 + totalW / 2) : (OUT_W / 2 - totalW / 2);
      ctx.textAlign = rtl ? 'right' : 'left';

      words.forEach((w, wi) => {
        const isActive = wi === words.length - 1;
        ctx.shadowColor = isActive ? `rgba(${r}, ${g}, ${b}, 0.65)` : 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = isActive ? 14 : 8;
        ctx.shadowOffsetY = isActive ? 0 : 3;
        ctx.fillStyle = isActive ? state.captionColor : '#fdfcf7';
        ctx.fillText(w, cursorX, y);
        const step = widths[wi] + spaceW;
        cursorX += rtl ? -step : step;
      });
    });
  } else if (state.captionStyle === 'broadcast') {
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const padX = 44;
    const padY = 24;
    const boxW = Math.min(OUT_W - 72, Math.max(380, widest + padX * 2 + 20));
    const boxH = blockH + padY * 2;
    const boxX = Math.round((OUT_W - boxW) / 2);
    const boxY = Math.round(centerY - boxH / 2);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(7, 14, 28, 0.86)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 22);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing broadcast accent bar on start edge (right for Arabic RTL, left for LTR)
    const barW = 12;
    const barX = rtl ? (boxX + boxW - barW - 10) : (boxX + 10);
    ctx.fillStyle = state.captionColor;
    ctx.shadowColor = state.captionColor;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(barX, boxY + 14, barW, boxH - 28, 6);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    lines.forEach((line, idx) => {
      ctx.fillText(line, OUT_W / 2, startY + idx * lineHeight);
    });
  } else if (state.captionStyle === 'box') {
    ctx.textAlign = 'center';
    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      const tw = ctx.measureText(line).width;
      const padX = 28;
      const bh = Math.round(fontSize * 1.24);
      const bx = Math.round((OUT_W - tw) / 2 - padX);
      const by = Math.round(y - bh / 2);

      ctx.fillStyle = 'rgba(5, 10, 20, 0.80)';
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + padX * 2, bh, 16);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.1));
      ctx.strokeText(line, OUT_W / 2, y);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, OUT_W / 2, y);
    });
  } else if (state.captionStyle === 'clean') {
    ctx.textAlign = 'center';
    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = Math.max(6, Math.round(fontSize * 0.14));
      ctx.strokeText(line, OUT_W / 2, y);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, OUT_W / 2, y);
    });
  } else {
    // 'reels' style: bold broadcast outline + vibrant highlight on the active newest word
    const strokeW = Math.max(8, Math.round(fontSize * 0.2));
    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      const isLastLine = idx === lines.length - 1;
      const words = line.split(' ').filter(Boolean);

      if (!isLastLine || words.length <= 1) {
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 5;
        ctx.strokeStyle = '#050811';
        ctx.lineWidth = strokeW;
        ctx.strokeText(line, OUT_W / 2, y);
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = (isLastLine && words.length === 1) ? state.captionColor : '#ffffff';
        ctx.fillText(line, OUT_W / 2, y);
        return;
      }

      // Draw each whole word sequentially so Arabic cursive ligatures stay intact while last word glows
      const spaceW = ctx.measureText(' ').width;
      const widths = words.map((w) => ctx.measureText(w).width);
      const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * (words.length - 1);
      let cursorX = rtl ? (OUT_W / 2 + totalW / 2) : (OUT_W / 2 - totalW / 2);
      ctx.textAlign = rtl ? 'right' : 'left';

      words.forEach((w, wi) => {
        const isActive = wi === words.length - 1;
        ctx.shadowColor = isActive ? state.captionColor : 'rgba(0, 0, 0, 0.88)';
        ctx.shadowBlur = isActive ? 18 : 12;
        ctx.shadowOffsetY = isActive ? 0 : 4;
        ctx.strokeStyle = '#050811';
        ctx.lineWidth = strokeW;
        ctx.strokeText(w, cursorX, y);

        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = isActive ? state.captionColor : '#ffffff';
        ctx.fillText(w, cursorX, y);

        const step = widths[wi] + spaceW;
        cursorX += rtl ? -step : step;
      });
    });
  }

  ctx.restore();
}

function renderCaptionState(ctx, nowMs) {
  const ov = $('captionPreviewOverlay');
  const cap = getActiveCaption(nowMs);

  if (!cap.text || state.captionMode === 'off') {
    if (ov && ov.style.display !== 'none') ov.style.display = 'none';
    return;
  }

  if (state.captionMode === 'video') {
    if (ov && ov.style.display !== 'none') ov.style.display = 'none';
    drawCaptionOverlay(ctx, cap.text, cap.alpha, nowMs);
  } else if (state.captionMode === 'preview' && ov) {
    ov.style.display = 'block';
    ov.style.top = `${state.captionY}%`;
    ov.style.opacity = String(cap.alpha);
    ov.style.borderColor = state.captionColor;
    ov.dir = isRtlCaptionLang() ? 'rtl' : 'ltr';
    if (ov.textContent !== cap.text) ov.textContent = cap.text;
  }
}

// Caption UI Event Wiring
document.querySelectorAll('#captionModeToggle [data-capmode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.capmode;
    setCaptionMode(mode, true);
    if (mode === 'video') showToast('تم تفعيل الكتابة التلقائية داخل الفيديو 🎬');
    else if (mode === 'preview') showToast('الكتابة في وضع المعاينة فقط (لن تُحفظ في الفيديو) 👁️');
    else showToast('تم تعطيل الكتابة — فيديو نظيف بدون نصوص 🚫');
  });
});

$('quickCaptionBtn').addEventListener('click', () => {
  if (state.captionMode === 'off') {
    setCaptionMode('video', true);
    showToast('الكتابة التلقائية مفعّلة داخل الفيديو 🎬');
  } else {
    setCaptionMode('off', false);
    showToast('تم إيقاف الكتابة التلقائية 🚫');
  }
});

$('toggleListenBtn').addEventListener('click', () => {
  if (state.speechListening) {
    stopSpeechRecognition();
    showToast('تم إيقاف الاستماع للميكروفون');
  } else {
    if (state.captionMode === 'off') setCaptionMode('video', false);
    startSpeechRecognition();
    showToast('بدأ الاستماع لصوتك — تحدث الآن 🎤');
  }
});

$('captionLangSelect').addEventListener('change', (e) => {
  state.captionLang = e.target.value;
  if (state.speechListening) {
    startSpeechRecognition();
  }
});

$('captionFontSelect').addEventListener('change', (e) => {
  state.captionFont = e.target.value;
  const ov = $('captionPreviewOverlay');
  if (ov) {
    ov.style.fontFamily = state.captionFont === 'amiri'
      ? "'Amiri', 'Traditional Arabic', Georgia, serif"
      : "'Cairo', 'Tajawal', 'Segoe UI', Tahoma, sans-serif";
  }
  showToast(state.captionFont === 'amiri' ? 'تم تفعيل خط أميري المحترف 🖋️' : 'تم تفعيل الخط الرياضي العصري ⚡');
});

$('captionStyleSelect').addEventListener('change', (e) => {
  state.captionStyle = e.target.value;
});

$('capSizeSlider').addEventListener('input', (e) => {
  state.captionSize = Number(e.target.value);
  $('valCapSize').textContent = `${state.captionSize} px`;
});

$('capYSlider').addEventListener('input', (e) => {
  state.captionY = Number(e.target.value);
  $('valCapY').textContent = `${state.captionY}%`;
});

$('capColorInput').addEventListener('input', (e) => {
  state.captionColor = e.target.value;
  $('valCapColor').textContent = e.target.value;
});

document.querySelectorAll('.cap-swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    const c = btn.dataset.capcolor;
    state.captionColor = c;
    $('capColorInput').value = c;
    $('valCapColor').textContent = c;
  });
});

$('capHoldSlider').addEventListener('input', (e) => {
  state.captionHoldSec = Number(e.target.value);
  $('valCapHold').textContent = `${state.captionHoldSec} ث`;
});

$('testCaptionBtn').addEventListener('click', () => {
  if (state.captionMode === 'off') {
    setCaptionMode('video', false);
  }
  const sample = isRtlCaptionLang()
    ? 'مرحباً بكم في تحليل جديد على سيرتا سبور حول قمة الجولة!'
    : 'Welcome to CIRTA SPORT live match analysis!';
  state.captionText = sample;
  state.captionUpdatedAt = performance.now();
  state.captionWordPopAt = performance.now();
  state.captionManualLock = true;
  $('captionLiveInput').value = sample;
  showToast('نص تجريبي ظاهر الآن لضبط الحجم والمكان 🧪');
});

$('clearCaptionBtn').addEventListener('click', () => {
  state.captionText = '';
  state.lastFinalPhrase = '';
  state.captionManualLock = false;
  state.videoCues = [];
  $('captionLiveInput').value = '';
  updateCaptionUI();
});

$('captionLiveInput').addEventListener('input', (e) => {
  const val = e.target.value.trim();
  if (val && state.captionMode === 'off') {
    setCaptionMode('video', false);
  }
  state.captionText = val;
  state.captionUpdatedAt = performance.now();
  state.captionWordPopAt = performance.now();
  state.captionManualLock = Boolean(val);
});

$('extractVideoCapBtn').addEventListener('click', async () => {
  if (!state.uploadedFile) return;
  const btn = $('extractVideoCapBtn');
  const orig = btn.textContent;
  btn.disabled = true;
  btn.textContent = '⏳ جاري استخراج الكلام من الفيديو...';
  try {
    const q = new URLSearchParams({ lang: state.captionLang });
    const resp = await fetch(`/api/transcribe-video?${q.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: state.uploadedFile
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || 'تعذّر استخراج الكتابة');
    }
    state.videoCues = Array.isArray(data.cues) ? data.cues : [];
    state.captionManualLock = false;
    stopSpeechRecognition();
    if (state.videoCues.length > 0) {
      if (state.captionMode === 'off') setCaptionMode('video', false);
      showToast(`تم استخراج ${state.videoCues.length} مقطع كتابي متزامن مع الفيديو ✅`);
    } else {
      showToast(data.warning || 'لم يتم التعرّف على كلام واضح في الفيديو');
    }
  } catch (err) {
    console.error('Video transcribe error:', err);
    showToast(`خطأ: ${err.message || 'تأكد من تشغيل الخادم المحلي والإنترنت'}`);
  } finally {
    btn.disabled = false;
    btn.textContent = orig;
    updateCaptionUI();
  }
});

// =========================================================================
// Viral Sports Hooks (28 Curated Arabic Hooks + Animated Canvas + Broadcast SFX)
// =========================================================================
const SPORTS_HOOKS = [
  // General & Tactical Analysis (7)
  { id: 'gen_1', cat: 'general', badge: '🚨 عاجل • CIRTA SPORT', text: '🚨 خبر عاجل يهزّ عالم كرة القدم اليوم!', color: '#e11d48', style: 'breaking' },
  { id: 'gen_2', cat: 'general', badge: '🔍 لقطة خفية', text: '🤯 هل لاحظت هذه اللقطة التي غفل عنها الجميع؟', color: '#f97316', style: 'viral_pop' },
  { id: 'gen_3', cat: 'general', badge: '🎯 تحليل تكتيكي', text: '⚠️ خطأ تكتيكي واحد كلّف الفريق المباراة كاملة!', color: '#e11d48', style: 'club_banner' },
  { id: 'gen_4', cat: 'general', badge: '🔥 3 أسرار', text: '🔥 3 أسباب حقيقية وراء هذا المستوى الخرافي!', color: '#f97316', style: 'viral_pop' },
  { id: 'gen_5', cat: 'general', badge: '💬 سؤال للجماهير', text: '❓ لو كنت مكان المدرب... هل كنت ستتخذ نفس القرار؟', color: '#38bdf8', style: 'question' },
  { id: 'gen_6', cat: 'general', badge: '📊 إحصائية صادمة', text: '📊 رقم قياسي مجنون لن تصدّق أنه حقيقي!', color: '#facc15', style: 'club_banner' },
  { id: 'gen_7', cat: 'general', badge: '⚡ ملخص 30 ثانية', text: '⚡ في 30 ثانية: القصة الكاملة بدون إطالة!', color: '#38bdf8', style: 'viral_pop' },

  // Real Madrid (7)
  { id: 'rm_1', cat: 'madrid', badge: '👑 ريال مدريد • الأبطال', text: '👑 لماذا لا يموت ريال مدريد أبدًا في ليالي الأبطال؟', color: '#facc15', style: 'club_banner' },
  { id: 'rm_2', cat: 'madrid', badge: '🚨 عاجل البرنابيو', text: '🚨 أخبار نارية من داخل سانتياغو برنابيو اليوم!', color: '#e11d48', style: 'breaking' },
  { id: 'rm_3', cat: 'madrid', badge: '🎯 تحليل ملكي', text: '🔥 السر التكتيكي الذي قلب به ريال مدريد المباراة!', color: '#facc15', style: 'viral_pop' },
  { id: 'rm_4', cat: 'madrid', badge: '🔄 ميركاتو الملوك', text: '🤯 صفقة قد تغيّر وجه ريال مدريد الموسم القادم!', color: '#facc15', style: 'breaking' },
  { id: 'rm_5', cat: 'madrid', badge: '⚠️ تحليل جريء', text: '⚠️ نقطة الضعف الوحيدة التي تهدد ريال مدريد الآن!', color: '#f97316', style: 'club_banner' },
  { id: 'rm_6', cat: 'madrid', badge: '🏆 الملوك 15', text: '🏆 15 لقبًا أوروبيًا... وهذا هو السر الحقيقي للهيمنة!', color: '#facc15', style: 'viral_pop' },
  { id: 'rm_7', cat: 'madrid', badge: '💬 للمدريديستا', text: '❓ من هو أفضل لاعب في ريال مدريد هذا الموسم؟ شاركنا رأيك!', color: '#facc15', style: 'question' },

  // CS Constantine - CSC (7)
  { id: 'csc_1', cat: 'csc', badge: '💚 أخبار CSC', text: '💚 آخر أخبار الخضورة والكهلاء قبل المواجهة المرتقبة!', color: '#10b981', style: 'breaking' },
  { id: 'csc_2', cat: 'csc', badge: '🏟️ ملعب حملاوي', text: '🔥 ماذا حدث في ملعب الشهيد حملاوي؟ التفاصيل الكاملة!', color: '#10b981', style: 'viral_pop' },
  { id: 'csc_3', cat: 'csc', badge: '🎯 تحليل CSC', text: '🎯 التحليل التكتيكي: كيف يفوز شباب قسنطينة بهذه المباراة؟', color: '#10b981', style: 'club_banner' },
  { id: 'csc_4', cat: 'csc', badge: '📢 للسنافر', text: '⚠️ رسالة صريحة لأنصار السنافر حول وضع الفريق الحالي!', color: '#10b981', style: 'club_banner' },
  { id: 'csc_5', cat: 'csc', badge: '📊 أرقام الخضورة', text: '🤯 إحصائية مذهلة تؤكد قوة النادي الرياضي القسنطيني!', color: '#10b981', style: 'viral_pop' },
  { id: 'csc_6', cat: 'csc', badge: '🚨 عاجل قسنطينة', text: '🚨 مستجدات الميركاتو والتشكيلة الأساسية لشباب قسنطينة!', color: '#10b981', style: 'breaking' },
  { id: 'csc_7', cat: 'csc', badge: '💬 صوت السنافر', text: '❓ يا سنافر: ما تقييمكم لأداء الفريق من 10 في هذه المباراة؟', color: '#10b981', style: 'question' },

  // MO Constantine - MOC (7)
  { id: 'moc_1', cat: 'moc', badge: '💙 أخبار الموك MOC', text: '💙 مستجدات عاجلة من بيت مولودية قسنطينة (الموك)!', color: '#38bdf8', style: 'breaking' },
  { id: 'moc_2', cat: 'moc', badge: '🔥 البيضاء والزرقاء', text: '🔥 البيضاء والزرقاء تبحث عن العودة القوية... إليك التفاصيل!', color: '#38bdf8', style: 'viral_pop' },
  { id: 'moc_3', cat: 'moc', badge: '🎯 تحليل الموك', text: '🎯 قراءة فنية في أداء مولودية قسنطينة وفرص الصعود!', color: '#38bdf8', style: 'club_banner' },
  { id: 'moc_4', cat: 'moc', badge: '📢 عميد الشرق', text: '📢 رسالة إلى أنصار عميد أندية الشرق الجزائري!', color: '#38bdf8', style: 'club_banner' },
  { id: 'moc_5', cat: 'moc', badge: '⚠️ نقطة حاسمة', text: '⚠️ هذا ما ينقص مولودية قسنطينة لحسم المباريات الكبرى!', color: '#38bdf8', style: 'viral_pop' },
  { id: 'moc_6', cat: 'moc', badge: '🏟️ كواليس الموك', text: '🏟️ أجواء خرافية وكواليس تحضيرات الموك للمباراة القادمة!', color: '#38bdf8', style: 'breaking' },
  { id: 'moc_7', cat: 'moc', badge: '💬 رأي أنصار الموك', text: '❓ يا أنصار الموك: من كان نجم المباراة في رأيكم؟', color: '#38bdf8', style: 'question' }
];

function playHookSfx(type = state.hookSfx) {
  playSportSfx(type, state.sfxVolume);
}

function playSportSfx(type, volume = state.sfxVolume) {
  if (!type || type === 'none') return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.gain.value = Math.max(0.05, Math.min(1.0, volume));
  master.connect(ctx.destination);
  if (state.recordMixDest) master.connect(state.recordMixDest);

  if (type === 'boom') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.95, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 0.68);

    const bufLen = Math.floor(ctx.sampleRate * 0.22);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    const noise = ctx.createBufferSource();
    noise.buffer = nBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.22);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.42, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(lp); lp.connect(ng); ng.connect(master);
    noise.start(now);
  } else if (type === 'breaking') {
    const freqs = [880, 1174.66, 1318.51];
    freqs.forEach((f, idx) => {
      const t0 = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.55, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (idx === 2 ? 0.34 : 0.095));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (idx === 2 ? 0.36 : 0.11));
    });
  } else if (type === 'whistle') {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2820, now);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(36, now);
    lfoGain.gain.setValueAtTime(125, now);
    lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.38, now + 0.025);
    g.gain.setValueAtTime(0.36, now + 0.34);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g); g.connect(master);
    osc.start(now); lfo.start(now);
    osc.stop(now + 0.5); lfo.stop(now + 0.5);
  } else if (type === 'whoosh') {
    const dur = 0.42;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = nBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.4;
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(320, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.7, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(now);
  } else if (type === 'goal') {
    // Stadium crowd roar swell + celebratory horn chord!
    const dur = 2.1;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      ch[i] = (b0 + b1 + b2 + w * 0.12) * 1.6;
    }
    const crowd = ctx.createBufferSource();
    crowd.buffer = nBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.linearRampToValueAtTime(1150, now + 0.65);
    bp.frequency.linearRampToValueAtTime(700, now + dur);
    bp.Q.value = 0.85;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.85, now + 0.35);
    cg.gain.setValueAtTime(0.78, now + 1.15);
    cg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    crowd.connect(bp); bp.connect(cg); cg.connect(master);
    crowd.start(now);

    // Bright stadium victory brass fanfare
    [392, 493.88, 587.33].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      lp.type = 'lowpass';
      lp.frequency.value = 1600;
      g.gain.setValueAtTime(0.001, now + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.07 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      osc.connect(lp); lp.connect(g); g.connect(master);
      osc.start(now + idx * 0.07); osc.stop(now + 1.4);
    });
  } else if (type === 'applause') {
    const dur = 1.65;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      // Modulate noise envelope with rapid rhythmic clap flutter
      const flutter = 0.55 + 0.45 * Math.sin(i / 480) * Math.cos(i / 310);
      ch[i] = (Math.random() * 2 - 1) * flutter;
    }
    const src = ctx.createBufferSource();
    src.buffer = nBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.65, now + 0.12);
    g.gain.setValueAtTime(0.58, now + 0.9);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(now);
  } else if (type === 'drama') {
    // Low dramatic sports reveal chord (D2 + A2 + F3)
    [73.42, 110.0, 174.61].forEach((f) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(260, now + 1.4);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      osc.connect(lp); lp.connect(g); g.connect(master);
      osc.start(now); osc.stop(now + 1.6);
    });
  } else if (type === 'ding') {
    // Crisp broadcast stat notification chime (E6 + B5)
    [1318.51, 987.77].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      g.gain.setValueAtTime(0.001, now + idx * 0.04);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.45 : 0.25, now + idx * 0.04 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(g); g.connect(master);
      osc.start(now + idx * 0.04); osc.stop(now + 0.7);
    });
  }
}

function triggerHook(withSfx = true) {
  if (!state.hookText.trim()) {
    showToast('اكتب نص الهوك أولاً أو اختر من المكتبة');
    return;
  }
  const now = performance.now();
  state.hookTriggeredAt = now;
  state.hookActiveUntil = now + state.hookDuration * 1000;
  if (withSfx) playHookSfx(state.hookSfx);
  updateHookUI();
}

function hideHookNow() {
  state.hookActiveUntil = 0;
  if (state.hookMode === 'pinned') {
    state.hookMode = 'off';
  }
  updateHookUI();
}

function updateHookUI() {
  document.querySelectorAll('#hookModeToggle [data-hookmode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.hookmode === state.hookMode);
  });

  const badge = $('hookStatusBadge');
  const qBtn = $('quickHookBtn');
  if (badge) {
    if (state.hookMode === 'auto') {
      badge.textContent = `🎬 تلقائي (${state.hookDuration}ث عند التسجيل)`;
      badge.className = 'badge local';
    } else if (state.hookMode === 'pinned') {
      badge.textContent = '📌 ظاهر وثابت في الفيديو';
      badge.className = 'badge local';
    } else {
      badge.textContent = 'اختياري • غير مفعّل';
      badge.className = 'badge';
    }
  }
  if (qBtn) {
    qBtn.classList.toggle('btn-hook-active', state.hookMode !== 'off');
    qBtn.textContent = state.hookMode === 'pinned' ? '📌 الهوك ثابت' : '⚡ تشغيل الهوك';
  }
}

function renderHookLibrary() {
  const box = $('hookLibraryList');
  if (!box) return;
  const list = SPORTS_HOOKS.filter((h) => state.hookCatFilter === 'all' || h.cat === state.hookCatFilter);
  box.innerHTML = list.map((item) => `
    <button type="button" class="hook-chip ${state.selectedHookId === item.id ? 'active' : ''}" data-hookid="${item.id}">
      <span class="hook-chip-tag" style="color:${item.color};">${item.badge}</span>
      <span class="hook-chip-text">${item.text}</span>
    </button>
  `).join('');

  box.querySelectorAll('[data-hookid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = SPORTS_HOOKS.find((x) => x.id === btn.dataset.hookid);
      if (!found) return;
      applyHookPreset(found, true);
    });
  });
}

function applyHookPreset(item, triggerPreview = true) {
  state.selectedHookId = item.id;
  state.hookBadge = item.badge;
  state.hookText = item.text;
  state.hookColor = item.color;
  // Preserve Royal Amiri style if the user currently has it selected
  if (state.hookStyle !== 'amiri_royal') {
    state.hookStyle = item.style;
    $('hookStyleSelect').value = item.style;
  }
  if (state.hookMode === 'off') {
    state.hookMode = 'auto';
  }
  $('hookBadgeInput').value = item.badge;
  $('hookTextInput').value = item.text;
  $('hookColorInput').value = item.color;
  $('valHookColor').textContent = item.color;
  renderHookLibrary();
  updateHookUI();
  if (triggerPreview) {
    triggerHook(true);
    showToast('تم اختيار الهوك وتشغيل المعاينة ⚡');
  }
}

function wrapHookLines(ctx, text, maxWidth, maxLines = 3) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

function drawHookOverlay(ctx, nowMs) {
  const isPinned = state.hookMode === 'pinned';
  const isTriggered = nowMs < state.hookActiveUntil;
  if (!isPinned && !isTriggered) return;

  const text = (state.hookText || '').trim();
  if (!text) return;

  const elapsed = Math.max(0, (nowMs - state.hookTriggeredAt) / 1000);
  const remain = isPinned ? 999 : Math.max(0, (state.hookActiveUntil - nowMs) / 1000);

  // Smooth pop-in entrance (0.32s) + smooth fade-out exit (0.38s)
  let enterT = Math.min(1, elapsed / 0.32);
  // Ease-out-back curve for punchy broadcast pop
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const easePop = 1 + c3 * Math.pow(enterT - 1, 3) + c1 * Math.pow(enterT - 1, 2);

  let alpha = enterT;
  let scale = 0.84 + 0.16 * easePop;
  let slideY = (1 - Math.min(1, easePop)) * -36;

  if (!isPinned && remain < 0.38) {
    const exitT = Math.max(0, remain / 0.38);
    alpha *= exitT;
    slideY += (1 - exitT) * -28;
  }

  const fontSize = state.hookSize;
  const isAmiri = state.hookFont === 'amiri' || state.hookStyle === 'amiri_royal';
  const hookFontFamily = isAmiri ? 'amiri' : 'modern';
  const lineHeight = Math.round(fontSize * (isAmiri ? 1.50 : 1.32));
  const maxTextW = OUT_W * 0.78;
  const centerY = Math.round((state.hookY / 100) * OUT_H);
  const badgeText = (state.hookBadge || '').trim();
  const { r, g, b } = hexToRgb(state.hookColor);
  const brightAccent = (r * 0.299 + g * 0.587 + b * 0.114) > 160;
  const badgeTextCol = brightAccent ? '#070b14' : '#ffffff';

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.translate(OUT_W / 2, centerY + slideY);
  ctx.scale(scale, scale);
  ctx.translate(-OUT_W / 2, -centerY);

  ctx.font = getStudioFont(hookFontFamily, fontSize, 700);
  const lines = wrapHookLines(ctx, text, maxTextW, 3);
  const blockH = lines.length * lineHeight;

  if (state.hookStyle === 'amiri_royal') {
    // Luxury Royal Amiri Ornamental Plaque
    const cardW = Math.min(OUT_W - 76, 948);
    const badgeH = badgeText ? Math.round(fontSize * 1.15) : 16;
    const padY = 34;
    const cardH = badgeH + blockH + padY * 2;
    const cx = Math.round((OUT_W - cardW) / 2);
    const cy = Math.round(centerY - cardH / 2);

    ctx.shadowColor = 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 12;
    const bgGrad = ctx.createLinearGradient(cx, cy, cx, cy + cardH);
    bgGrad.addColorStop(0, 'rgba(11, 15, 28, 0.93)');
    bgGrad.addColorStop(1, 'rgba(5, 8, 16, 0.95)');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 26);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Double royal ornamental frame
    ctx.strokeStyle = `rgba(${r},${g},${b},0.82)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 26);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${r},${g},${b},0.38)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx + 12, cy + 12, cardW - 24, cardH - 24, 18);
    ctx.stroke();

    drawRoyalOrnamentDiamond(ctx, OUT_W / 2, cy + 12, 7.5, state.hookColor);
    drawRoyalOrnamentDiamond(ctx, OUT_W / 2, cy + cardH - 12, 7.5, state.hookColor);

    if (badgeText) {
      ctx.font = getStudioFont('amiri', Math.round(fontSize * 0.62), 700);
      const bw = ctx.measureText(badgeText).width;
      const by = cy + padY + badgeH * 0.32;
      // Flanking ornamental lines around the badge
      const lineLen = Math.max(36, Math.min(130, (cardW - bw - 140) / 2));
      ctx.strokeStyle = `rgba(${r},${g},${b},0.55)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(OUT_W / 2 - bw / 2 - 22 - lineLen, by);
      ctx.lineTo(OUT_W / 2 - bw / 2 - 22, by);
      ctx.moveTo(OUT_W / 2 + bw / 2 + 22, by);
      ctx.lineTo(OUT_W / 2 + bw / 2 + 22 + lineLen, by);
      ctx.stroke();

      ctx.fillStyle = state.hookColor;
      ctx.fillText(badgeText, OUT_W / 2, by);
    }

    ctx.font = getStudioFont('amiri', fontSize, 700);
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fdfcf7';
    const startY = cy + padY + badgeH + lineHeight / 2 - 4;
    lines.forEach((line, idx) => {
      ctx.fillText(line, OUT_W / 2, startY + idx * lineHeight);
    });
  } else if (state.hookStyle === 'viral_pop') {
    // High-impact Reels/TikTok floating badge + bold outlined headline
    let cursorY = centerY - blockH / 2;
    if (badgeText) {
      ctx.font = getStudioFont(hookFontFamily, Math.round(fontSize * 0.56), 700);
      const bw = Math.min(OUT_W - 140, ctx.measureText(badgeText).width + 58);
      const bh = Math.round(fontSize * 1.06);
      const bx = Math.round((OUT_W - bw) / 2);
      const by = Math.round(cursorY - bh - 18);

      ctx.shadowColor = `rgba(${r},${g},${b},0.65)`;
      ctx.shadowBlur = 24;
      ctx.fillStyle = state.hookColor;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 999);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = badgeTextCol;
      ctx.fillText(badgeText, OUT_W / 2, by + bh / 2 + 2);
    }

    ctx.font = getStudioFont(hookFontFamily, fontSize, 700);
    const strokeW = Math.max(9, Math.round(fontSize * 0.20));
    lines.forEach((line, idx) => {
      const y = centerY - blockH / 2 + lineHeight / 2 + idx * lineHeight;
      ctx.shadowColor = 'rgba(0,0,0,0.92)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.strokeStyle = '#040710';
      ctx.lineWidth = strokeW;
      ctx.strokeText(line, OUT_W / 2, y);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = idx === 0 ? '#ffffff' : (brightAccent ? state.hookColor : '#fef08a');
      ctx.fillText(line, OUT_W / 2, y);
    });
  } else if (state.hookStyle === 'question') {
    // High-CTR Reels/TikTok Debate Question Card (crisp white card + colored header)
    const cardW = Math.min(OUT_W - 92, 920);
    const headerH = badgeText ? Math.round(fontSize * 1.24) : 18;
    const bodyPadY = 28;
    const cardH = headerH + blockH + bodyPadY * 2;
    const cx = Math.round((OUT_W - cardW) / 2);
    const cy = Math.round(centerY - cardH / 2);

    ctx.shadowColor = 'rgba(0,0,0,0.58)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 28);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Colored top header band
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 28);
    ctx.clip();
    ctx.fillStyle = state.hookColor;
    ctx.fillRect(cx, cy, cardW, headerH);
    ctx.restore();

    if (badgeText) {
      ctx.font = getStudioFont(hookFontFamily, Math.round(fontSize * 0.58), 700);
      ctx.fillStyle = badgeTextCol;
      ctx.fillText(badgeText, OUT_W / 2, cy + headerH / 2 + 2);
    }

    ctx.font = getStudioFont(hookFontFamily, fontSize, 700);
    ctx.fillStyle = '#091122';
    const startY = cy + headerH + bodyPadY + lineHeight / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, OUT_W / 2, startY + idx * lineHeight);
    });
  } else if (state.hookStyle === 'club_banner') {
    // Luxury Club Frosted Broadcast Banner with dual side neon stripes
    const cardW = Math.min(OUT_W - 84, 940);
    const topPad = badgeText ? Math.round(fontSize * 1.24) : 26;
    const botPad = 28;
    const cardH = topPad + blockH + botPad;
    const cx = Math.round((OUT_W - cardW) / 2);
    const cy = Math.round(centerY - cardH / 2);

    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = 32;
    ctx.fillStyle = 'rgba(6, 12, 24, 0.90)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 26);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = `rgba(${r},${g},${b},0.65)`;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Dual glowing club accent bars on left & right edges
    ctx.fillStyle = state.hookColor;
    ctx.shadowColor = state.hookColor;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(cx + 12, cy + 16, 10, cardH - 32, 5);
    ctx.roundRect(cx + cardW - 22, cy + 16, 10, cardH - 32, 5);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (badgeText) {
      ctx.font = getStudioFont(hookFontFamily, Math.round(fontSize * 0.56), 700);
      ctx.fillStyle = state.hookColor;
      ctx.fillText(badgeText, OUT_W / 2, cy + topPad * 0.54);
    }

    ctx.font = getStudioFont(hookFontFamily, fontSize, 700);
    ctx.fillStyle = '#ffffff';
    const startY = cy + topPad + lineHeight / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, OUT_W / 2, startY + idx * lineHeight);
    });
  } else {
    // 'breaking' style: TV Breaking Sports News banner with live shimmer bar
    const cardW = Math.min(OUT_W - 76, 956);
    const headerH = badgeText ? Math.round(fontSize * 1.20) : 14;
    const bodyPadY = 26;
    const cardH = headerH + blockH + bodyPadY * 2;
    const cx = Math.round((OUT_W - cardW) / 2);
    const cy = Math.round(centerY - cardH / 2);

    ctx.shadowColor = `rgba(${r},${g},${b},0.42)`;
    ctx.shadowBlur = 34;
    ctx.fillStyle = 'rgba(7, 11, 22, 0.93)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 22);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 22);
    ctx.clip();

    // Accent header bar
    const hGrad = ctx.createLinearGradient(cx, cy, cx + cardW, cy);
    hGrad.addColorStop(0, `rgba(${r},${g},${b},0.96)`);
    hGrad.addColorStop(0.5, `rgba(${Math.min(255, r + 35)},${Math.min(255, g + 35)},${Math.min(255, b + 35)},1)`);
    hGrad.addColorStop(1, `rgba(${r},${g},${b},0.96)`);
    ctx.fillStyle = hGrad;
    ctx.fillRect(cx, cy, cardW, headerH);

    // Subtle animated broadcast light sweep across the header
    const sweepPos = ((nowMs * 0.00055) % 1.6) - 0.3;
    const sx = cx + sweepPos * cardW;
    const sGrad = ctx.createLinearGradient(sx - 90, cy, sx + 90, cy);
    sGrad.addColorStop(0, 'rgba(255,255,255,0)');
    sGrad.addColorStop(0.5, 'rgba(255,255,255,0.38)');
    sGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sGrad;
    ctx.fillRect(cx, cy, cardW, headerH);

    // Bottom crisp glowing line
    ctx.fillStyle = state.hookColor;
    ctx.fillRect(cx, cy + cardH - 6, cardW, 6);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 22);
    ctx.stroke();

    if (badgeText) {
      ctx.font = getStudioFont(hookFontFamily, Math.round(fontSize * 0.56), 700);
      ctx.fillStyle = badgeTextCol;
      ctx.fillText(badgeText, OUT_W / 2, cy + headerH / 2 + 2);
    }

    ctx.font = getStudioFont(hookFontFamily, fontSize, 700);
    ctx.fillStyle = '#ffffff';
    const startY = cy + headerH + bodyPadY + lineHeight / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, OUT_W / 2, startY + idx * lineHeight);
    });
  }

  ctx.restore();
}

// Hook Controls Event Wiring
document.querySelectorAll('#hookModeToggle [data-hookmode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.hookMode = btn.dataset.hookmode;
    if (state.hookMode === 'off') {
      state.hookActiveUntil = 0;
      showToast('تم تعطيل الهوك 🚫');
    } else if (state.hookMode === 'pinned') {
      state.hookTriggeredAt = performance.now();
      showToast('الهوك مثبت الآن طوال الفيديو 📌');
    } else {
      triggerHook(true);
      showToast('سيظهر الهوك تلقائيًا عند بدء التسجيل 🎬');
    }
    updateHookUI();
  });
});

document.querySelectorAll('#hookCatChips [data-hookcat]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.hookCatFilter = btn.dataset.hookcat;
    document.querySelectorAll('#hookCatChips [data-hookcat]').forEach((b) => b.classList.toggle('active', b === btn));
    renderHookLibrary();
  });
});

$('hookBadgeInput').addEventListener('input', (e) => { state.hookBadge = e.target.value; });
$('hookTextInput').addEventListener('input', (e) => { state.hookText = e.target.value; });
$('hookFontSelect').addEventListener('change', (e) => {
  state.hookFont = e.target.value;
  if (state.hookMode !== 'pinned') triggerHook(false);
  showToast(state.hookFont === 'amiri' ? 'تم تفعيل خط أميري للهوك 🖋️' : 'تم تفعيل الخط الرياضي للهوك ⚡');
});
$('hookStyleSelect').addEventListener('change', (e) => {
  state.hookStyle = e.target.value;
  if (state.hookMode !== 'pinned') triggerHook(false);
});
$('hookSfxSelect').addEventListener('change', (e) => {
  state.hookSfx = e.target.value;
  if (state.hookSfx !== 'none') playHookSfx(state.hookSfx);
});
$('hookDurSlider').addEventListener('input', (e) => {
  state.hookDuration = Number(e.target.value);
  $('valHookDur').textContent = `${state.hookDuration.toFixed(1)} ث`;
});
$('hookYSlider').addEventListener('input', (e) => {
  state.hookY = Number(e.target.value);
  $('valHookY').textContent = `${state.hookY}%`;
  if (state.hookMode !== 'pinned' && performance.now() > state.hookActiveUntil) triggerHook(false);
});
$('hookSizeSlider').addEventListener('input', (e) => {
  state.hookSize = Number(e.target.value);
  $('valHookSize').textContent = `${state.hookSize} px`;
  if (state.hookMode !== 'pinned' && performance.now() > state.hookActiveUntil) triggerHook(false);
});
$('hookColorInput').addEventListener('input', (e) => {
  state.hookColor = e.target.value;
  $('valHookColor').textContent = e.target.value;
});
document.querySelectorAll('.hook-swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    const c = btn.dataset.hookcolor;
    state.hookColor = c;
    $('hookColorInput').value = c;
    $('valHookColor').textContent = c;
    if (state.hookMode !== 'pinned') triggerHook(false);
  });
});

$('previewHookBtn').addEventListener('click', () => triggerHook(true));
$('quickHookBtn').addEventListener('click', () => {
  if (state.hookMode === 'pinned') {
    hideHookNow();
    showToast('تم إخفاء الهوك');
  } else {
    triggerHook(true);
    showToast('تم إطلاق الهوك ⚡');
  }
});
$('hideHookNowBtn').addEventListener('click', () => {
  hideHookNow();
  showToast('تم إخفاء الهوك');
});
$('randomHookBtn').addEventListener('click', () => {
  const pool = SPORTS_HOOKS.filter((h) => state.hookCatFilter === 'all' || h.cat === state.hookCatFilter);
  if (!pool.length) return;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  applyHookPreset(pick, true);
});

// =========================================================================
// Pro Video Effects, Cinema Color Grades & Live Camera Motion FX
// =========================================================================
const FX_PARTICLES = Array.from({ length: 48 }, (_, idx) => ({
  x: ((idx * 173 + 41) % OUT_W),
  y: ((idx * 257 + 93) % OUT_H),
  r: 2.2 + (idx % 5) * 1.4,
  vy: 0.45 + (idx % 7) * 0.24,
  vx: ((idx % 5) - 2) * 0.18,
  phase: idx * 0.7
}));

function computeCameraMotion(nowMs) {
  let scale = 1.0;
  let tx = 0;
  let ty = 0;

  // Smooth breathing Slow Zoom (Ken Burns)
  if (state.fxSlowZoom) {
    const dt = (nowMs - state.fxSlowZoomStart) / 1000;
    scale += 0.055 * (1 - Math.cos((dt * Math.PI) / 6.5));
  }

  // Instant Punch Zoom (0.46s snappy pop)
  if (state.fxPunchAt > 0) {
    const dt = (nowMs - state.fxPunchAt) / 1000;
    if (dt >= 0 && dt < 0.46) {
      const p = dt / 0.46;
      scale += 0.145 * Math.sin(p * Math.PI) * (1 - p * 0.35);
    } else if (dt >= 0.46) {
      state.fxPunchAt = 0;
    }
  }

  // High-energy Camera Shake (0.48s damped impact)
  if (state.fxShakeAt > 0) {
    const dt = (nowMs - state.fxShakeAt) / 1000;
    if (dt >= 0 && dt < 0.48) {
      const decay = Math.pow(1 - dt / 0.48, 1.5);
      const amp = 28 * decay;
      tx += Math.sin(dt * 96) * amp;
      ty += Math.cos(dt * 118) * amp * 0.85;
      scale = Math.max(scale, 1.045 * decay + (1 - decay));
    } else if (dt >= 0.48) {
      state.fxShakeAt = 0;
    }
  }

  return { scale, tx, ty };
}

function getGradeFilterString() {
  const k = state.fxIntensity;
  switch (state.fxGrade) {
    case 'cinema_hdr':
      return `contrast(${(1 + 0.18 * k).toFixed(2)}) saturate(${(1 + 0.22 * k).toFixed(2)}) brightness(${(1 + 0.02 * k).toFixed(2)})`;
    case 'ucl_night':
      return `contrast(${(1 + 0.20 * k).toFixed(2)}) saturate(${(1 + 0.10 * k).toFixed(2)}) brightness(${(1 - 0.04 * k).toFixed(2)})`;
    case 'golden_hour':
      return `contrast(${(1 + 0.12 * k).toFixed(2)}) saturate(${(1 + 0.20 * k).toFixed(2)}) sepia(${(0.18 * k).toFixed(2)}) brightness(${(1 + 0.03 * k).toFixed(2)})`;
    case 'emerald_pro':
      return `contrast(${(1 + 0.16 * k).toFixed(2)}) saturate(${(1 + 0.24 * k).toFixed(2)})`;
    case 'teal_orange':
      return `contrast(${(1 + 0.20 * k).toFixed(2)}) saturate(${(1 + 0.16 * k).toFixed(2)})`;
    case 'vivid_reels':
      return `contrast(${(1 + 0.16 * k).toFixed(2)}) saturate(${(1 + 0.42 * k).toFixed(2)}) brightness(${(1 + 0.04 * k).toFixed(2)})`;
    case 'dramatic_bw':
      return `grayscale(${(0.98 * k).toFixed(2)}) contrast(${(1 + 0.34 * k).toFixed(2)}) brightness(${(1 - 0.02 * k).toFixed(2)})`;
    default:
      return '';
  }
}

function drawColorGradeWash(ctx) {
  if (state.fxGrade === 'none') return;
  const k = state.fxIntensity;
  ctx.save();

  if (state.fxGrade === 'ucl_night') {
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, 0, OUT_H);
    g.addColorStop(0, `rgba(29, 78, 216, ${(0.42 * k).toFixed(2)})`);
    g.addColorStop(0.55, `rgba(14, 165, 233, ${(0.18 * k).toFixed(2)})`);
    g.addColorStop(1, `rgba(15, 23, 42, ${(0.48 * k).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, OUT_W, OUT_H);
  } else if (state.fxGrade === 'golden_hour') {
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createRadialGradient(OUT_W * 0.5, OUT_H * 0.22, 60, OUT_W * 0.5, OUT_H * 0.45, OUT_H * 0.72);
    g.addColorStop(0, `rgba(250, 204, 21, ${(0.38 * k).toFixed(2)})`);
    g.addColorStop(0.6, `rgba(249, 115, 22, ${(0.20 * k).toFixed(2)})`);
    g.addColorStop(1, `rgba(30, 20, 10, ${(0.26 * k).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, OUT_W, OUT_H);
  } else if (state.fxGrade === 'emerald_pro') {
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, OUT_W, OUT_H);
    g.addColorStop(0, `rgba(16, 185, 129, ${(0.32 * k).toFixed(2)})`);
    g.addColorStop(0.5, `rgba(6, 78, 59, ${(0.14 * k).toFixed(2)})`);
    g.addColorStop(1, `rgba(5, 46, 22, ${(0.34 * k).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, OUT_W, OUT_H);
  } else if (state.fxGrade === 'teal_orange') {
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, OUT_W, OUT_H);
    g.addColorStop(0, `rgba(13, 148, 136, ${(0.36 * k).toFixed(2)})`);
    g.addColorStop(0.5, `rgba(249, 115, 22, ${(0.22 * k).toFixed(2)})`);
    g.addColorStop(1, `rgba(15, 118, 110, ${(0.36 * k).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, OUT_W, OUT_H);
  }

  ctx.restore();
}

function drawVideoFxOverlays(ctx, nowMs) {
  const { r, g, b } = hexToRgb(state.lightColor);
  const t = nowMs * 0.001;

  // 1) Arena Embers / Glowing Particles
  if (state.fxParticles) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const p of FX_PARTICLES) {
      p.y -= p.vy * 1.45;
      p.x += Math.sin(t * 1.3 + p.phase) * 0.45 + p.vx;
      if (p.y < -20) {
        p.y = OUT_H + 20;
        p.x = (p.x + 317) % OUT_W;
      }
      if (p.x < -20) p.x = OUT_W + 20;
      if (p.x > OUT_W + 20) p.x = -20;

      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.8 + p.phase));
      const rad = p.r * 3.2;
      const grad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, rad);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(0.92 * twinkle).toFixed(2)})`);
      grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${(0.58 * twinkle).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2) Cinematic Anamorphic Light Leaks / Lens Flare
  if (state.fxLightLeaks) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const x1 = OUT_W * (0.14 + 0.08 * Math.sin(t * 0.55));
    const y1 = OUT_H * (0.14 + 0.05 * Math.cos(t * 0.42));
    const l1 = ctx.createRadialGradient(x1, y1, 10, x1, y1, 460);
    l1.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
    l1.addColorStop(0.45, `rgba(250, 204, 21, 0.14)`);
    l1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = l1;
    ctx.fillRect(0, 0, OUT_W, OUT_H);

    const x2 = OUT_W * (0.86 + 0.07 * Math.cos(t * 0.48));
    const y2 = OUT_H * (0.82 + 0.05 * Math.sin(t * 0.52));
    const l2 = ctx.createRadialGradient(x2, y2, 10, x2, y2, 420);
    l2.addColorStop(0, `rgba(249, 115, 22, 0.24)`);
    l2.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.12)`);
    l2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = l2;
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.restore();
  }

  // 3) Hype Speed Lines (energetic radial border lines)
  if (state.fxSpeedLines) {
    ctx.save();
    const step = Math.floor(nowMs / 65);
    const cx = OUT_W / 2;
    const cy = OUT_H * 0.52;
    ctx.strokeStyle = `rgba(255, 255, 255, 0.24)`;
    for (let i = 0; i < 34; i++) {
      const ang = ((i / 34) * Math.PI * 2) + ((step % 5) * 0.037);
      const inner = 540 + ((i * 79 + step * 31) % 210);
      const outer = 1280;
      ctx.lineWidth = (i % 3 === 0) ? 5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
      ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4) Cinematic Vignette
  if (state.fxVignette > 0) {
    ctx.save();
    const vig = ctx.createRadialGradient(OUT_W / 2, OUT_H * 0.48, OUT_W * 0.28, OUT_W / 2, OUT_H * 0.5, OUT_H * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, `rgba(2, 5, 12, ${(state.fxVignette * 0.92).toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.restore();
  }

  // 5) Sleek Cinematic Top & Bottom Framing Bars
  const isWide = OUT_W > OUT_H;
  if (state.fxCinemaBars) {
    const barH = isWide ? 46 : 74;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 6, 14, 0.94)';
    ctx.fillRect(0, 0, OUT_W, barH);
    ctx.fillRect(0, OUT_H - barH, OUT_W, barH);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.75)`;
    ctx.fillRect(0, barH - 3, OUT_W, 3);
    ctx.fillRect(0, OUT_H - barH, OUT_W, 3);
    ctx.restore();
  }

  // 6) Pulsing TV Broadcast LIVE Badge (smartly placed opposite CIRTA logo!)
  if (state.fxLiveBadge) {
    const txt = (state.fxLiveText || 'LIVE').trim() || 'LIVE';
    ctx.save();
    ctx.font = `900 32px 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif`;
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(txt).width;
    const pillW = Math.min(440, tw + 74);
    const pillH = 60;
    // Place top-left by default, or top-right if logo occupies top-left
    const onLeft = !(state.showLogo && state.logoPos === 'tl');
    const px = onLeft ? 42 : (OUT_W - 42 - pillW);
    const py = isWide ? 44 : 104;

    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(10, 14, 24, 0.82)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 999);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Pulsing red recording dot
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 5.2));
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(px + 30, py + pillH / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(txt, px + 46 + (pillW - 58) / 2, py + pillH / 2 + 1);
    ctx.restore();
  }

  // 7) Instant Sports Flash Hit Burst (0.36s fade)
  if (state.fxFlashAt > 0) {
    const dt = (nowMs - state.fxFlashAt) / 1000;
    if (dt >= 0 && dt < 0.36) {
      const a = Math.pow(1 - dt / 0.36, 1.8) * 0.85;
      ctx.save();
      ctx.fillStyle = `rgba(255, 252, 242, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, OUT_W, OUT_H);
      ctx.restore();
    } else if (dt >= 0.36) {
      state.fxFlashAt = 0;
    }
  }
}

// Video FX Event Wiring
document.querySelectorAll('#fxGradeGrid [data-fxgrade]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.fxGrade = btn.dataset.fxgrade;
    document.querySelectorAll('#fxGradeGrid [data-fxgrade]').forEach((b) => b.classList.toggle('active', b === btn));
    showToast(`تم تطبيق الفلتر: ${btn.textContent.trim()}`);
  });
});

$('fxIntensitySlider').addEventListener('input', (e) => {
  state.fxIntensity = Number(e.target.value) / 100;
  $('valFxIntensity').textContent = `${e.target.value}%`;
});
$('fxVigSlider').addEventListener('input', (e) => {
  state.fxVignette = Number(e.target.value) / 100;
  $('valFxVig').textContent = `${e.target.value}%`;
});
$('fxLiveTextInput').addEventListener('input', (e) => {
  state.fxLiveText = e.target.value;
});

$('fxParticlesCheck').addEventListener('change', (e) => { state.fxParticles = e.target.checked; });
$('fxLeakCheck').addEventListener('change', (e) => { state.fxLightLeaks = e.target.checked; });
$('fxLiveBadgeCheck').addEventListener('change', (e) => { state.fxLiveBadge = e.target.checked; });
$('fxSpeedLinesCheck').addEventListener('change', (e) => { state.fxSpeedLines = e.target.checked; });
$('fxCinemaBarsCheck').addEventListener('change', (e) => { state.fxCinemaBars = e.target.checked; });
$('fxFocusCheck').addEventListener('change', (e) => { state.fxFocus = e.target.checked; });

$('fxPunchBtn').addEventListener('click', () => {
  state.fxPunchAt = performance.now();
});
$('fxShakeBtn').addEventListener('click', () => {
  state.fxShakeAt = performance.now();
  state.fxFlashAt = performance.now();
});
$('fxFlashBtn').addEventListener('click', () => {
  state.fxFlashAt = performance.now();
});
$('fxSlowZoomBtn').addEventListener('click', () => {
  state.fxSlowZoom = !state.fxSlowZoom;
  state.fxSlowZoomStart = performance.now();
  $('fxSlowZoomBtn').classList.toggle('btn-fx-active', state.fxSlowZoom);
  showToast(state.fxSlowZoom ? 'تم تفعيل الزوم الدرامي البطيء 🎥' : 'تم إيقاف الزوم البطيء');
});

$('resetFxBtn').addEventListener('click', () => {
  state.fxGrade = 'none';
  state.fxIntensity = 0.75;
  state.fxVignette = 0.25;
  state.fxParticles = false;
  state.fxLightLeaks = false;
  state.fxLiveBadge = false;
  state.fxSpeedLines = false;
  state.fxCinemaBars = false;
  state.fxFocus = false;
  state.fxSlowZoom = false;
  state.fxPunchAt = 0;
  state.fxShakeAt = 0;
  state.fxFlashAt = 0;
  document.querySelectorAll('#fxGradeGrid [data-fxgrade]').forEach((b) => b.classList.toggle('active', b.dataset.fxgrade === 'none'));
  $('fxIntensitySlider').value = 75;
  $('valFxIntensity').textContent = '75%';
  $('fxVigSlider').value = 25;
  $('valFxVig').textContent = '25%';
  $('fxParticlesCheck').checked = false;
  $('fxLeakCheck').checked = false;
  $('fxLiveBadgeCheck').checked = false;
  $('fxSpeedLinesCheck').checked = false;
  $('fxCinemaBarsCheck').checked = false;
  $('fxFocusCheck').checked = false;
  $('fxSlowZoomBtn').classList.remove('btn-fx-active');
  showToast('تمت إعادة ضبط جميع التأثيرات البصرية ↺');
});

// =========================================================================
// Smart Teleprompter (Preview-Only HTML Overlay — Never Recorded in Video!)
// =========================================================================
const TP_STORAGE_KEY = 'cirta_smart_teleprompter_script_v1';

const TP_TEMPLATES = {
  madrid: `لماذا لا يموت ريال مدريد أبدًا في ليالي الأبطال؟

أهلًا بكم متابعي سيرتا سبور في تحليل سريع ومباشر.

هناك ثلاثة أسرار حقيقية تصنع الفارق دائمًا للملكي:
أولًا: الشخصية الذهنية والهدوء التام تحت الضغط حتى الدقيقة التسعين.
ثانيًا: التحولات الهجومية الخاطفة التي تعاقب أي خطأ دفاعي في ثوانٍ.
ثالثًا: دكة البدلاء القادرة على قلب نسق المباراة بالكامل.

شاركونا في التعليقات: ما هي أبرز نقطة قوة في ريال مدريد هذا الموسم؟ ولا تنسوا المتابعة لمزيد من التحليلات!`,

  csc: `أهلًا بكم أنصار الخضورة والكهلاء ومتابعي سيرتا سبور!

قبل المواجهة المرتقبة للنادي الرياضي القسنطيني، إليكم قراءة سريعة في مفاتيح الفوز:

أولًا: استغلال الضغط العالي منذ الدقائق الأولى بدعم أنصار السنافر في المدرجات.
ثانيًا: التوازن في خط الوسط لمنع المرتدات السريعة وبناء اللعب بهدوء.
ثالثًا: الفعالية أمام المرمى واستثمار الكرات الثابتة التي لطالما صنعت الفارق لشباب قسنطينة.

أنتم يا سنافر: ما هي توقعاتكم لنتيجة المباراة ومن سيكون نجم اللقاء؟ اكتبوا لنا في التعليقات!`,

  moc: `تحية كبيرة لأنصار البيضاء والزرقاء، عميد أندية الشرق الجزائري، مولودية قسنطينة!

في فيديو اليوم على سيرتا سبور، نتوقف عند أهم النقاط الفنية لمشوار الموك:

الفريق يملك قاعدة جماهيرية استثنائية وتاريخًا كبيرًا، لكن حسم المباريات الصعبة يحتاج إلى:
الانضباط التكتيكي خارج الديار، والتركيز العالي في الربع ساعة الأخير، واستغلال أنصاف الفرص.

يا أنصار الموك: ما هو تقييمكم لمستوى الفريق حاليًا وما الذي ينقصه للعودة القوية؟ ننتظر آراءكم في التعليقات!`,

  general: `هل لاحظت هذه اللقطة التي غيّرت مجرى المباراة بالكامل؟

أهلًا بكم في تحليل جديد على سيرتا سبور.

الجميع ركّز على الهدف النهائي، لكن الحقيقة التكتيكية بدأت قبل ذلك بعشر ثوانٍ:
تحرك ذكي بدون كرة سحب المدافع من منطقته، ففتح مساحة مثالية للتمريرة الحاسمة!

هذا يثبت مرة أخرى أن التفاصيل الصغيرة هي التي تحسم المباريات الكبرى.
لو كنت مكان المدرب، هل كنت ستغيّر الخطة الدفاعية؟ شاركنا رأيك في التعليقات!`
};

function updateTpMeta() {
  const txt = ($('tpScriptInput').value || '').trim();
  const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
  const estSec = Math.round(words / 2.1); // ~126 Arabic words/min broadcast pace
  const badge = $('tpMetaBadge');
  if (badge) badge.textContent = `${words} كلمة • ~${formatTime(estSec)}`;
  const content = $('tpContent');
  if (content) {
    content.textContent = txt || 'اكتب نص السكربت في القسم 10 (الملقّن النصي الذكي) ليظهر هنا أمامك أثناء التصوير...';
  }
  try {
    localStorage.setItem(TP_STORAGE_KEY, $('tpScriptInput').value);
  } catch {}
}

function applyTeleprompterStyles() {
  const ov = $('teleprompterOverlay');
  const content = $('tpContent');
  if (!ov || !content) return;
  ov.style.height = `${state.tpHeight}%`;
  ov.style.background = `rgba(5, 10, 20, ${state.tpOpacity.toFixed(2)})`;
  ov.classList.toggle('mirrored', state.tpMirror);
  content.style.fontSize = `${state.tpFontSize}px`;
  applyTeleprompterTransform();
}

function applyTeleprompterTransform() {
  const content = $('tpContent');
  if (!content) return;
  const flip = state.tpMirror ? 'scaleX(-1) ' : '';
  content.style.transform = `${flip}translateY(${-Math.round(state.tpScrollY * 10) / 10}px)`;
}

function getTpMaxScroll() {
  const vp = $('tpViewport');
  const content = $('tpContent');
  if (!vp || !content) return 0;
  return Math.max(0, content.scrollHeight - vp.clientHeight * 0.45);
}

function updateTeleprompterUI() {
  document.querySelectorAll('#tpModeToggle [data-tpmode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tpmode === state.tpMode);
  });

  const ov = $('teleprompterOverlay');
  const isVisible = state.tpMode !== 'off';
  if (ov) ov.style.display = isVisible ? 'flex' : 'none';

  const qToggle = $('quickTpToggleBtn');
  const qPlay = $('quickTpPlayBtn');
  const qReset = $('quickTpResetBtn');
  const mainPlay = $('tpPlayPauseBtn');
  const statusEl = $('tpLiveStatus');

  if (qToggle) {
    qToggle.classList.toggle('btn-tp-active', isVisible);
    if (state.tpMode === 'voice') qToggle.textContent = '🎤 الملقّن: مع صوتك';
    else if (state.tpMode === 'auto') qToggle.textContent = '📜 الملقّن: ظاهر ✓';
    else qToggle.textContent = '📜 الملقّن: مخفي';
  }
  if (qPlay) {
    qPlay.disabled = !isVisible;
    qPlay.textContent = state.tpRunning ? '⏸ إيقاف' : '▶ تمرير';
  }
  if (qReset) {
    qReset.disabled = !isVisible;
  }
  if (mainPlay) {
    mainPlay.textContent = state.tpRunning ? '⏸ إيقاف التمرير مؤقتًا' : '▶ بدء التمرير الآن';
  }
  if (statusEl) {
    if (!state.tpRunning) {
      statusEl.textContent = 'متوقف';
    } else if (state.tpMode === 'voice') {
      statusEl.textContent = (state.analyser || state.speechListening) ? '🎤 يتبع صوتك' : '⚠️ شغّل الميكروفون';
    } else {
      statusEl.textContent = '▶ يمرّر النص';
    }
  }
}

function updateTeleprompter(nowMs) {
  if (state.tpMode === 'off') return;
  if (!state.tpLastFrameMs) state.tpLastFrameMs = nowMs;
  const dt = Math.min(0.1, Math.max(0, (nowMs - state.tpLastFrameMs) / 1000));
  state.tpLastFrameMs = nowMs;

  if (!state.tpRunning) return;

  let shouldScroll = true;
  if (state.tpMode === 'voice') {
    const speakingNow = (state.liveAudioPeak > 0.042) || (state.speechListening && (nowMs - state.captionUpdatedAt) < 700);
    if (speakingNow) {
      state.tpVoiceLastActiveMs = nowMs;
    }
    const hasAudioInput = Boolean(state.analyser || state.speechListening);
    shouldScroll = hasAudioInput ? ((nowMs - state.tpVoiceLastActiveMs) < 750) : false;
    const statusEl = $('tpLiveStatus');
    if (statusEl) {
      if (!hasAudioInput) statusEl.textContent = '⚠️ شغّل الكاميرا مع الميكروفون';
      else statusEl.textContent = shouldScroll ? '🎤 يمرّر مع صوتك...' : '⏸ بانتظار صوتك...';
    }
  }

  if (!shouldScroll) return;

  const maxScroll = getTpMaxScroll();
  if (maxScroll <= 0) return;

  state.tpScrollY = Math.min(maxScroll, state.tpScrollY + state.tpSpeed * dt);
  applyTeleprompterTransform();

  if (state.tpScrollY >= maxScroll) {
    state.tpRunning = false;
    updateTeleprompterUI();
    showToast('وصل الملقّن إلى نهاية السكربت ✅');
  }
}

function setTpMode(mode) {
  state.tpMode = mode;
  if (mode === 'off') {
    state.tpRunning = false;
  } else {
    if (!$('tpScriptInput').value.trim()) {
      $('tpScriptInput').value = TP_TEMPLATES.general;
      updateTpMeta();
    }
    applyTeleprompterStyles();
  }
  updateTeleprompterUI();
}

// Teleprompter Event Wiring
document.querySelectorAll('#tpModeToggle [data-tpmode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.dataset.tpmode;
    setTpMode(m);
    if (m === 'auto') showToast('تم إظهار الملقّن (تمرير تلقائي ناعم — لا يظهر في الفيديو) 📜');
    else if (m === 'voice') showToast('الملقّن الذكي جاهز: يتحرك فقط عندما تتحدث 🎤');
    else showToast('تم إخفاء الملقّن النصي');
  });
});

$('quickTpToggleBtn').addEventListener('click', () => {
  if (state.tpMode === 'off') {
    setTpMode('auto');
    showToast('تم إظهار الملقّن النصي فوق الشاشة 📜');
  } else {
    setTpMode('off');
    showToast('تم إخفاء الملقّن النصي');
  }
});

function toggleTpPlay() {
  if (state.tpMode === 'off') setTpMode('auto');
  const maxScroll = getTpMaxScroll();
  if (!state.tpRunning && maxScroll > 0 && state.tpScrollY >= maxScroll - 4) {
    state.tpScrollY = 0;
  }
  state.tpRunning = !state.tpRunning;
  state.tpLastFrameMs = performance.now();
  if (state.tpRunning) state.tpVoiceLastActiveMs = performance.now();
  applyTeleprompterTransform();
  updateTeleprompterUI();
}

function resetTpScroll() {
  state.tpScrollY = 0;
  applyTeleprompterTransform();
  showToast('تمت إعادة الملقّن لأول السكربت ↺');
}

$('tpPlayPauseBtn').addEventListener('click', toggleTpPlay);
$('quickTpPlayBtn').addEventListener('click', toggleTpPlay);
$('tpResetScrollBtn').addEventListener('click', resetTpScroll);
$('quickTpResetBtn').addEventListener('click', resetTpScroll);

$('tpClearScriptBtn').addEventListener('click', () => {
  $('tpScriptInput').value = '';
  state.tpScrollY = 0;
  state.tpRunning = false;
  updateTpMeta();
  applyTeleprompterTransform();
  updateTeleprompterUI();
});

$('tpScriptInput').addEventListener('input', updateTpMeta);

document.querySelectorAll('.tp-template-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.tptpl;
    if (!TP_TEMPLATES[key]) return;
    $('tpScriptInput').value = TP_TEMPLATES[key];
    state.tpScrollY = 0;
    updateTpMeta();
    if (state.tpMode === 'off') setTpMode('auto');
    applyTeleprompterTransform();
    showToast(`تم تحميل قالب السكربت بنجاح 📜`);
  });
});

$('tpInsertHookBtn').addEventListener('click', () => {
  const hook = (state.hookText || '').trim();
  if (!hook) {
    showToast('لا يوجد نص هوك حاليًا لإدراجه');
    return;
  }
  const cur = $('tpScriptInput').value.trim();
  $('tpScriptInput').value = cur ? `${hook}\n\n${cur}` : hook;
  state.tpScrollY = 0;
  updateTpMeta();
  if (state.tpMode === 'off') setTpMode('auto');
  applyTeleprompterTransform();
  showToast('تم إدراج نص الهوك في بداية السكربت ⚡');
});

$('tpSpeedSlider').addEventListener('input', (e) => {
  state.tpSpeed = Number(e.target.value);
  $('valTpSpeed').textContent = String(state.tpSpeed);
});
$('tpFontSizeSlider').addEventListener('input', (e) => {
  state.tpFontSize = Number(e.target.value);
  $('valTpFontSize').textContent = `${state.tpFontSize} px`;
  applyTeleprompterStyles();
});
$('tpOpacitySlider').addEventListener('input', (e) => {
  state.tpOpacity = Number(e.target.value) / 100;
  $('valTpOpacity').textContent = `${e.target.value}%`;
  applyTeleprompterStyles();
});
$('tpHeightSlider').addEventListener('input', (e) => {
  state.tpHeight = Number(e.target.value);
  $('valTpHeight').textContent = `${state.tpHeight}%`;
  applyTeleprompterStyles();
});
$('tpSyncRecCheck').addEventListener('change', (e) => {
  state.tpSyncRec = e.target.checked;
});
$('tpMirrorCheck').addEventListener('change', (e) => {
  state.tpMirror = e.target.checked;
  applyTeleprompterStyles();
});

// Mouse wheel manual scroll over preview when teleprompter is visible
canvasFrame.addEventListener('wheel', (e) => {
  if (state.tpMode === 'off') return;
  e.preventDefault();
  const maxScroll = getTpMaxScroll();
  state.tpScrollY = Math.max(0, Math.min(maxScroll, state.tpScrollY + e.deltaY * 0.45));
  applyTeleprompterTransform();
}, { passive: false });

// Keyboard shortcuts (Space = Play/Pause, Up/Down = Speed) when not typing in form fields
window.addEventListener('keydown', (e) => {
  if (state.tpMode === 'off') return;
  const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (e.code === 'Space') {
    e.preventDefault();
    toggleTpPlay();
  } else if (e.code === 'ArrowUp') {
    e.preventDefault();
    state.tpSpeed = Math.min(110, state.tpSpeed + 4);
    $('tpSpeedSlider').value = state.tpSpeed;
    $('valTpSpeed').textContent = String(state.tpSpeed);
  } else if (e.code === 'ArrowDown') {
    e.preventDefault();
    state.tpSpeed = Math.max(12, state.tpSpeed - 4);
    $('tpSpeedSlider').value = state.tpSpeed;
    $('valTpSpeed').textContent = String(state.tpSpeed);
  }
});

// Restore saved teleprompter script from localStorage
try {
  const savedScript = localStorage.getItem(TP_STORAGE_KEY);
  if (savedScript) $('tpScriptInput').value = savedScript;
} catch {}

// ---- Preload CIRTA SPORT Background Gallery & Logo Overlays ----
for (const item of STUDIO_GALLERY) {
  const im = new Image();
  im.onload = () => {
    state.galleryImages[item.id] = im;
    if (item.id === state.selectedBgId) state.bgDirty = true;
  };
  im.src = item.src;
}

const bImg = new Image();
bImg.onload = () => { state.logoBadgeImg = bImg; };
bImg.src = './assets/cirta_logo_badge.png';

const wImg = new Image();
wImg.onload = () => { state.logoWordImg = wImg; };
wImg.src = './assets/cirta_logo_wordmark.png';

// =========================================================================
// Sports Broadcast Graphics (Match Scoreboard + News Ticker + Lower Third)
// =========================================================================
const MATCH_PRESETS = {
  madrid: {
    teamA: 'ريال مدريد', colorA: '#facc15', scoreA: '3',
    teamB: 'برشلونة', colorB: '#2563eb', scoreB: '1',
    time: 'الكلاسيكو • نهاية المباراة'
  },
  derby: {
    teamA: 'شباب قسنطينة', colorA: '#10b981', scoreA: '2',
    teamB: 'مولودية قسنطينة', colorB: '#38bdf8', scoreB: '1',
    time: 'ديربي قسنطينة • مباشر'
  },
  csc: {
    teamA: 'شباب قسنطينة', colorA: '#10b981', scoreA: '2',
    teamB: 'الفريق الضيف', colorB: '#ef4444', scoreB: '0',
    time: 'ملعب حملاوي • الشوط الثاني'
  },
  moc: {
    teamA: 'مولودية قسنطينة', colorA: '#38bdf8', scoreA: '2',
    teamB: 'الفريق الضيف', colorB: '#f97316', scoreB: '0',
    time: 'ملعب بن عبد المالك • مباشر'
  }
};

function updateGfxActiveBadge() {
  const active = [];
  if (state.gfxScoreEnabled) active.push('النتيجة');
  if (state.gfxTickerEnabled) active.push('شريط الأخبار');
  if (state.gfxL3Enabled) active.push('بطاقة المقدم');
  const badge = $('gfxActiveBadge');
  if (!badge) return;
  if (active.length) {
    badge.textContent = `مفعّل: ${active.join(' + ')}`;
    badge.className = 'badge local';
  } else {
    badge.textContent = 'معطّل';
    badge.className = 'badge';
  }
}

function drawFitTeamName(ctx, name, cx, cy, maxW, fontMode) {
  let sz = 36;
  ctx.font = getStudioFont(fontMode, sz, 700);
  while (sz > 22 && ctx.measureText(name).width > maxW) {
    sz -= 2;
    ctx.font = getStudioFont(fontMode, sz, 700);
  }
  ctx.fillText(name, cx, cy);
}

function drawScoreboard(ctx) {
  if (!state.gfxScoreEnabled) return;
  const isWide = OUT_W > OUT_H;
  const barW = isWide ? 980 : 948;
  const barH = isWide ? 84 : 104;
  const bx = Math.round((OUT_W - barW) / 2);
  const by = Math.round((state.gfxScoreY / 100) * OUT_H - barH / 2);
  const centerW = 196;
  const centerX = Math.round((OUT_W - centerW) / 2);
  const fontMode = state.captionFont || 'amiri';

  const colA = hexToRgb(state.gfxColorA);
  const colB = hexToRgb(state.gfxColorB);

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  // Main glossy obsidian scoreboard shell
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = 'rgba(7, 12, 24, 0.92)';
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip inner team color glows
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 22);
  ctx.clip();

  // Team A (Right side) subtle glow + solid vertical stripe
  const gradA = ctx.createLinearGradient(bx + barW, by, centerX + centerW, by);
  gradA.addColorStop(0, `rgba(${colA.r}, ${colA.g}, ${colA.b}, 0.34)`);
  gradA.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradA;
  ctx.fillRect(centerX + centerW, by, (bx + barW) - (centerX + centerW), barH);
  ctx.fillStyle = state.gfxColorA;
  ctx.fillRect(bx + barW - 14, by, 14, barH);

  // Team B (Left side) subtle glow + solid vertical stripe
  const gradB = ctx.createLinearGradient(bx, by, centerX, by);
  gradB.addColorStop(0, `rgba(${colB.r}, ${colB.g}, ${colB.b}, 0.34)`);
  gradB.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradB;
  ctx.fillRect(bx, by, centerX - bx, barH);
  ctx.fillStyle = state.gfxColorB;
  ctx.fillRect(bx, by, 14, barH);

  // Center metallic score capsule
  const scGrad = ctx.createLinearGradient(centerX, by, centerX, by + barH);
  scGrad.addColorStop(0, '#1e293b');
  scGrad.addColorStop(0.5, '#0f172a');
  scGrad.addColorStop(1, '#070b14');
  ctx.fillStyle = scGrad;
  ctx.fillRect(centerX, by, centerW, barH);
  ctx.restore();

  // Crisp outer metallic hairline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 22);
  ctx.stroke();

  // Team A & Team B names
  ctx.fillStyle = '#fdfcf7';
  const sideW = (barW - centerW) / 2 - 36;
  const teamACx = centerX + centerW + (barW - centerW) / 4 - 4;
  const teamBCx = bx + (barW - centerW) / 4 + 4;
  drawFitTeamName(ctx, state.gfxTeamA || 'الفريق 1', teamACx, by + barH / 2 + 2, sideW, fontMode);
  drawFitTeamName(ctx, state.gfxTeamB || 'الفريق 2', teamBCx, by + barH / 2 + 2, sideW, fontMode);

  // Center score numbers (RTL: Team A score on right, Team B score on left)
  ctx.font = "900 54px 'Segoe UI', Tahoma, Arial, sans-serif";
  ctx.direction = 'ltr';
  ctx.fillStyle = '#facc15';
  ctx.shadowColor = 'rgba(250, 204, 21, 0.45)';
  ctx.shadowBlur = 14;
  const scoreStr = `${state.gfxScoreB || '0'}  -  ${state.gfxScoreA || '0'}`;
  ctx.fillText(scoreStr, OUT_W / 2, by + barH / 2 + 3);
  ctx.shadowBlur = 0;

  // Match status / clock sub-pill directly attached underneath
  const mTime = (state.gfxMatchTime || '').trim();
  if (mTime) {
    ctx.direction = 'rtl';
    ctx.font = getStudioFont(fontMode, 25, 700);
    const pw = Math.min(540, ctx.measureText(mTime).width + 54);
    const ph = 42;
    const px = Math.round((OUT_W - pw) / 2);
    const py = by + barH - 4;
    ctx.fillStyle = 'rgba(12, 20, 38, 0.95)';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, [0, 0, 14, 14]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.48)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(mTime, OUT_W / 2, py + ph / 2 + 1);
  }

  ctx.restore();
}

function drawNewsTicker(ctx, nowMs) {
  if (!state.gfxTickerEnabled) return;
  if (!state.gfxTickerLastMs) state.gfxTickerLastMs = nowMs;
  const dt = Math.min(0.1, Math.max(0, (nowMs - state.gfxTickerLastMs) / 1000));
  state.gfxTickerLastMs = nowMs;

  const barH = OUT_W > OUT_H ? 68 : 82;
  const by = Math.round((state.gfxTickerY / 100) * OUT_H - barH / 2);
  const tagText = (state.gfxTickerTag || 'عاجل').trim();
  const rawNews = (state.gfxTickerText || '').trim() || 'CIRTA SPORT • تغطية رياضية مستمرة';
  const fontMode = state.captionFont || 'amiri';

  const { r, g, b } = hexToRgb(state.gfxTickerColor);
  const isLight = (r * 0.299 + g * 0.587 + b * 0.114) > 160;

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';

  // Full-width dark frosted broadcast bar
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = 'rgba(6, 11, 22, 0.92)';
  ctx.fillRect(0, by, OUT_W, barH);
  ctx.shadowBlur = 0;

  // Top glowing broadcast accent line
  ctx.fillStyle = state.gfxTickerColor;
  ctx.fillRect(0, by, OUT_W, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(0, by + barH - 2, OUT_W, 2);

  // Measure right-side badge width
  ctx.font = getStudioFont(fontMode, 30, 700);
  const tagW = Math.min(340, Math.max(170, ctx.measureText(tagText).width + 52));
  const tagX = OUT_W - tagW;

  // Draw continuously looping Arabic RTL news marquee (enters from LEFT and glides RIGHT so first word leads!)
  const clipW = tagX - 8;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, by + 4, clipW, barH - 6);
  ctx.clip();

  ctx.font = getStudioFont(fontMode, 33, 700);
  const segment = `${rawNews}    ✦    `;
  const segW = Math.max(240, ctx.measureText(segment).width);
  state.gfxTickerOffset = (state.gfxTickerOffset + state.gfxTickerSpeed * dt) % segW;

  ctx.fillStyle = '#fdfcf7';
  ctx.textAlign = 'right';
  // Tile seamlessly across the visible scrolling strip
  let x = state.gfxTickerOffset;
  while (x - segW > 0) x -= segW;
  while (x < clipW + segW) {
    ctx.fillText(segment, x, by + barH / 2 + 2);
    x += segW;
  }
  ctx.restore();

  // Right-side solid colored badge (drawn over marquee seam cleanly)
  ctx.fillStyle = state.gfxTickerColor;
  ctx.beginPath();
  ctx.moveTo(tagX + 18, by);
  ctx.lineTo(OUT_W, by);
  ctx.lineTo(OUT_W, by + barH);
  ctx.lineTo(tagX, by + barH);
  ctx.closePath();
  ctx.fill();

  ctx.font = getStudioFont(fontMode, 30, 700);
  ctx.fillStyle = isLight ? '#070b14' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(tagText, tagX + tagW / 2 + 4, by + barH / 2 + 2);

  ctx.restore();
}

function drawLowerThird(ctx, nowMs) {
  const isPinned = state.gfxL3Enabled;
  const isPopped = nowMs < state.gfxL3PopUntil;
  if (!isPinned && !isPopped) return;

  const title = (state.gfxL3Title || '').trim();
  const sub = (state.gfxL3Sub || '').trim();
  if (!title && !sub) return;

  // Smooth slide-in from right edge (0.38s) + slide-out on timed pop (0.4s)
  let progress = 1;
  if (!isPinned && isPopped) {
    const elapsed = Math.max(0, (nowMs - state.gfxL3PopAt) / 1000);
    const remain = Math.max(0, (state.gfxL3PopUntil - nowMs) / 1000);
    if (elapsed < 0.38) {
      const t = elapsed / 0.38;
      progress = 1 - Math.pow(1 - t, 3);
    } else if (remain < 0.4) {
      const t = remain / 0.4;
      progress = 1 - Math.pow(1 - t, 2);
    }
  }

  const fontMode = state.captionFont || 'amiri';
  const { r, g, b } = hexToRgb(state.gfxL3Color);

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = Math.max(0, Math.min(1, progress));

  ctx.font = getStudioFont(fontMode, 42, 700);
  const tw = title ? ctx.measureText(title).width : 0;
  ctx.font = getStudioFont(fontMode, 28, 700);
  const sw = sub ? ctx.measureText(sub).width : 0;

  const cardW = Math.min(OUT_W - 96, Math.max(380, Math.max(tw, sw) + 104));
  const cardH = sub ? 132 : 86;
  const slideOffset = (1 - progress) * 140;
  const cx = Math.round(OUT_W - 48 - cardW + slideOffset);
  const cy = Math.round((state.gfxL3Y / 100) * OUT_H - cardH / 2);

  // Dark velvet broadcast plate
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  const bg = ctx.createLinearGradient(cx + cardW, cy, cx, cy);
  bg.addColorStop(0, 'rgba(9, 14, 28, 0.94)');
  bg.addColorStop(1, 'rgba(6, 10, 20, 0.84)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cardW, cardH, 20);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.55)`;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Glowing vertical accent bar on the right edge
  ctx.fillStyle = state.gfxL3Color;
  ctx.shadowColor = state.gfxL3Color;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.roundRect(cx + cardW - 20, cy + 14, 10, cardH - 28, 5);
  ctx.fill();
  ctx.shadowBlur = 0;

  const textRightX = cx + cardW - 42;
  if (title) {
    ctx.font = getStudioFont(fontMode, 42, 700);
    ctx.fillStyle = '#fdfcf7';
    ctx.fillText(title, textRightX, sub ? (cy + 46) : (cy + cardH / 2 + 2));
  }
  if (sub) {
    ctx.font = getStudioFont(fontMode, 28, 700);
    ctx.fillStyle = state.gfxL3Color;
    ctx.fillText(sub, textRightX, cy + 96);
  }

  ctx.restore();
}

function drawBroadcastGraphics(ctx, nowMs) {
  drawScoreboard(ctx);
  drawLowerThird(ctx, nowMs);
  drawNewsTicker(ctx, nowMs);
}

// Broadcast Graphics Event Wiring
$('gfxScoreCheck').addEventListener('change', (e) => {
  state.gfxScoreEnabled = e.target.checked;
  updateGfxActiveBadge();
});
$('gfxTeamA').addEventListener('input', (e) => { state.gfxTeamA = e.target.value; });
$('gfxTeamB').addEventListener('input', (e) => { state.gfxTeamB = e.target.value; });
$('gfxColorA').addEventListener('input', (e) => { state.gfxColorA = e.target.value; });
$('gfxColorB').addEventListener('input', (e) => { state.gfxColorB = e.target.value; });
$('gfxScoreA').addEventListener('input', (e) => { state.gfxScoreA = e.target.value; });
$('gfxScoreB').addEventListener('input', (e) => { state.gfxScoreB = e.target.value; });
$('gfxMatchTime').addEventListener('input', (e) => { state.gfxMatchTime = e.target.value; });
$('gfxScoreYSlider').addEventListener('input', (e) => {
  state.gfxScoreY = Number(e.target.value);
  $('valGfxScoreY').textContent = `${state.gfxScoreY}%`;
});

document.querySelectorAll('.gfx-match-preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = MATCH_PRESETS[btn.dataset.mpreset];
    if (!p) return;
    state.gfxTeamA = p.teamA;
    state.gfxColorA = p.colorA;
    state.gfxScoreA = p.scoreA;
    state.gfxTeamB = p.teamB;
    state.gfxColorB = p.colorB;
    state.gfxScoreB = p.scoreB;
    state.gfxMatchTime = p.time;
    state.gfxScoreEnabled = true;

    $('gfxScoreCheck').checked = true;
    $('gfxTeamA').value = p.teamA;
    $('gfxColorA').value = p.colorA;
    $('gfxScoreA').value = p.scoreA;
    $('gfxTeamB').value = p.teamB;
    $('gfxColorB').value = p.colorB;
    $('gfxScoreB').value = p.scoreB;
    $('gfxMatchTime').value = p.time;
    updateGfxActiveBadge();
    showToast(`تم تفعيل لوحة النتيجة: ${p.teamA} × ${p.teamB} ⚽`);
  });
});

$('gfxTickerCheck').addEventListener('change', (e) => {
  state.gfxTickerEnabled = e.target.checked;
  state.gfxTickerLastMs = performance.now();
  updateGfxActiveBadge();
});
$('gfxTickerTag').addEventListener('input', (e) => { state.gfxTickerTag = e.target.value; });
$('gfxTickerColor').addEventListener('input', (e) => { state.gfxTickerColor = e.target.value; });
$('gfxTickerText').addEventListener('input', (e) => { state.gfxTickerText = e.target.value; });
$('gfxTickerSpeedSlider').addEventListener('input', (e) => {
  state.gfxTickerSpeed = Number(e.target.value);
  $('valGfxTickerSpeed').textContent = String(state.gfxTickerSpeed);
});
$('gfxTickerYSlider').addEventListener('input', (e) => {
  state.gfxTickerY = Number(e.target.value);
  $('valGfxTickerY').textContent = `${state.gfxTickerY}%`;
});

$('gfxL3Check').addEventListener('change', (e) => {
  state.gfxL3Enabled = e.target.checked;
  if (!state.gfxL3Enabled) state.gfxL3PopUntil = 0;
  updateGfxActiveBadge();
});
$('gfxL3Title').addEventListener('input', (e) => { state.gfxL3Title = e.target.value; });
$('gfxL3Sub').addEventListener('input', (e) => { state.gfxL3Sub = e.target.value; });
$('gfxL3Color').addEventListener('input', (e) => { state.gfxL3Color = e.target.value; });
$('gfxL3YSlider').addEventListener('input', (e) => {
  state.gfxL3Y = Number(e.target.value);
  $('valGfxL3Y').textContent = `${state.gfxL3Y}%`;
});
$('gfxL3PopBtn').addEventListener('click', () => {
  const now = performance.now();
  state.gfxL3PopAt = now;
  state.gfxL3PopUntil = now + 6000;
  showToast('ظهرت بطاقة التعريف بشكل أنيق لـ 6 ثوانٍ 🎙️');
});

// =========================================================================
// 1-Click Studio Club Presets & Automatic Settings Persistence (localStorage)
// =========================================================================
const SETTINGS_STORAGE_KEY = 'cirta_studio_settings_v1';
const CUSTOM_PRESET_KEY = 'cirta_studio_custom_preset_v1';

const PERSIST_KEYS = [
  'aspectRatio',
  'bgMode', 'bgCatFilter', 'selectedBgId', 'blur',
  'bgVideoFit', 'bgVideoY', 'bgVideoDim', 'bgVideoLoop', 'bgVideoSync', 'bgVideoSpeed',
  'showLogo', 'logoStyle', 'logoPos', 'logoSize', 'logoAlpha',
  'lightColor', 'glow', 'tint',
  'scale', 'posX', 'posY', 'mirror', 'useMic',
  'modelType', 'threshold', 'feather', 'smooth', 'keepObjects',
  'denoise', 'enhanceVoice', 'denoiseStrength', 'voiceBoost',
  'captionLang', 'captionFont', 'captionStyle', 'captionSize', 'captionY', 'captionColor', 'captionHoldSec',
  'hookMode', 'hookCatFilter', 'selectedHookId', 'hookBadge', 'hookText', 'hookFont', 'hookStyle', 'hookSfx', 'hookDuration', 'hookY', 'hookSize', 'hookColor',
  'fxGrade', 'fxIntensity', 'fxVignette', 'fxParticles', 'fxLightLeaks', 'fxLiveBadge', 'fxLiveText', 'fxSpeedLines', 'fxCinemaBars', 'fxFocus',
  'tpSpeed', 'tpFontSize', 'tpOpacity', 'tpHeight', 'tpSyncRec', 'tpMirror',
  'gfxTeamA', 'gfxColorA', 'gfxScoreA', 'gfxTeamB', 'gfxColorB', 'gfxScoreB', 'gfxMatchTime', 'gfxScoreY',
  'gfxTickerTag', 'gfxTickerColor', 'gfxTickerText', 'gfxTickerSpeed', 'gfxTickerY',
  'gfxL3Title', 'gfxL3Sub', 'gfxL3Color', 'gfxL3Y',
  'bgmSource', 'bgmVolume', 'bgmDuckEnabled', 'bgmDuckStrength', 'bgmSyncRec', 'sfxVolume'
];

const STUDIO_PRESETS = {
  madrid: {
    name: '👑 قالب ريال مدريد',
    bgMode: 'gallery', bgCatFilter: 'madrid', selectedBgId: 'rm_studio', blur: 1,
    lightColor: '#facc15', glow: 1.1, tint: 0.18,
    scale: 1.0, posX: 0, posY: 0,
    fxGrade: 'golden_hour', fxIntensity: 0.65, fxVignette: 0.28, fxParticles: true, fxLightLeaks: false, fxSpeedLines: false, fxCinemaBars: false,
    captionFont: 'amiri', captionStyle: 'amiri_royal', captionColor: '#facc15',
    hookCatFilter: 'madrid', selectedHookId: 'rm_1', hookBadge: '👑 ريال مدريد • الأبطال', hookText: '👑 لماذا لا يموت ريال مدريد أبدًا في ليالي الأبطال؟', hookFont: 'amiri', hookStyle: 'amiri_royal', hookColor: '#facc15',
    gfxL3Color: '#facc15', gfxTickerColor: '#facc15', gfxTickerTag: '👑 أخبار ريال مدريد'
  },
  csc: {
    name: '💚 قالب قسنطينة CSC',
    bgMode: 'gallery', bgCatFilter: 'csc', selectedBgId: 'csc_bridges', blur: 1,
    lightColor: '#10b981', glow: 1.15, tint: 0.18,
    scale: 1.0, posX: 0, posY: 0,
    fxGrade: 'emerald_pro', fxIntensity: 0.65, fxVignette: 0.28, fxParticles: true, fxLightLeaks: false, fxSpeedLines: false, fxCinemaBars: false,
    captionFont: 'amiri', captionStyle: 'amiri_royal', captionColor: '#10b981',
    hookCatFilter: 'csc', selectedHookId: 'csc_1', hookBadge: '💚 أخبار CSC', hookText: '💚 آخر أخبار الخضورة والكهلاء قبل المواجهة المرتقبة!', hookFont: 'amiri', hookStyle: 'amiri_royal', hookColor: '#10b981',
    gfxL3Color: '#10b981', gfxTickerColor: '#10b981', gfxTickerTag: '💚 أخبار الخضورة CSC'
  },
  moc: {
    name: '💙 قالب الموك MOC',
    bgMode: 'gallery', bgCatFilter: 'moc', selectedBgId: 'moc_bridges', blur: 1,
    lightColor: '#38bdf8', glow: 1.15, tint: 0.18,
    scale: 1.0, posX: 0, posY: 0,
    fxGrade: 'ucl_night', fxIntensity: 0.55, fxVignette: 0.26, fxParticles: true, fxLightLeaks: false, fxSpeedLines: false, fxCinemaBars: false,
    captionFont: 'amiri', captionStyle: 'amiri_royal', captionColor: '#38bdf8',
    hookCatFilter: 'moc', selectedHookId: 'moc_1', hookBadge: '💙 أخبار الموك MOC', hookText: '💙 مستجدات عاجلة من بيت مولودية قسنطينة (الموك)!', hookFont: 'amiri', hookStyle: 'amiri_royal', hookColor: '#38bdf8',
    gfxL3Color: '#38bdf8', gfxTickerColor: '#38bdf8', gfxTickerTag: '💙 أخبار الموك MOC'
  },
  cirta: {
    name: '🔴 قالب سيرتا الرسمي',
    bgMode: 'gallery', bgCatFilter: 'studio', selectedBgId: 'crimson', blur: 2,
    lightColor: '#ef4444', glow: 1.05, tint: 0.16,
    scale: 1.0, posX: 0, posY: 0,
    fxGrade: 'cinema_hdr', fxIntensity: 0.70, fxVignette: 0.25, fxParticles: false, fxLightLeaks: false, fxSpeedLines: false, fxCinemaBars: false,
    captionFont: 'amiri', captionStyle: 'amiri_royal', captionColor: '#facc15',
    hookCatFilter: 'general', selectedHookId: 'gen_1', hookBadge: '🚨 عاجل • CIRTA SPORT', hookText: '🚨 خبر عاجل يهزّ عالم كرة القدم اليوم!', hookFont: 'amiri', hookStyle: 'amiri_royal', hookColor: '#e11d48',
    gfxL3Color: '#e11d48', gfxTickerColor: '#e11d48', gfxTickerTag: 'عاجل • سيرتا سبور'
  },
  reaction: {
    name: '🎬 قالب ريأكشن مباريات',
    bgMode: 'video', blur: 0,
    lightColor: '#f97316', glow: 1.0, tint: 0.12,
    scale: 0.68, posX: 0, posY: 40,
    fxGrade: 'vivid_reels', fxIntensity: 0.55, fxVignette: 0.15, fxParticles: false, fxLightLeaks: false, fxSpeedLines: false, fxCinemaBars: false,
    captionFont: 'amiri', captionStyle: 'reels', captionColor: '#facc15',
    hookCatFilter: 'general', selectedHookId: 'gen_2', hookBadge: '🔍 لقطة خفية', hookText: '🤯 هل لاحظت هذه اللقطة التي غفل عنها الجميع؟', hookColor: '#f97316',
    gfxL3Color: '#f97316', gfxTickerColor: '#f97316', gfxTickerTag: '⚽ تحليل اللقطات'
  }
};

function snapshotSettings() {
  const out = {};
  for (const k of PERSIST_KEYS) {
    out[k] = state[k];
  }
  return out;
}

function syncControlsFromState() {
  // Aspect ratio (9:16 Reels vs 16:9 YouTube)
  setAspectRatio(state.aspectRatio || '9:16', false);

  // Background & category chips
  document.querySelectorAll('#bgCatChips [data-bgcat]').forEach((b) => {
    b.classList.toggle('active', b.dataset.bgcat === state.bgCatFilter);
  });
  setBgTab(state.bgMode);
  $('blurSlider').value = state.blur;
  $('valBlur').textContent = `${state.blur} px`;
  $('bgVidFitSelect').value = state.bgVideoFit;
  updateBgVidFitUI();
  $('bgVidYSlider').value = state.bgVideoY;
  $('valBgVidY').textContent = `${state.bgVideoY}%`;
  $('bgVidDimSlider').value = Math.round(state.bgVideoDim * 100);
  $('valBgVidDim').textContent = `${Math.round(state.bgVideoDim * 100)}%`;
  $('bgVidLoopCheck').checked = state.bgVideoLoop;
  $('bgVidSyncCheck').checked = state.bgVideoSync;
  $('bgVidSpeedSelect').value = String(state.bgVideoSpeed);

  // Logo
  $('showLogoCheck').checked = state.showLogo;
  $('logoBadgeBtn').classList.toggle('active', state.logoStyle === 'badge');
  $('logoWordBtn').classList.toggle('active', state.logoStyle === 'wordmark');
  $('logoPosSelect').value = state.logoPos;
  $('logoSizeSlider').value = state.logoSize;
  $('valLogoSize').textContent = `${state.logoSize} px`;
  $('logoAlphaSlider').value = Math.round(state.logoAlpha * 100);
  $('valLogoAlpha').textContent = `${Math.round(state.logoAlpha * 100)}%`;

  // Lighting
  $('lightColor').value = state.lightColor;
  $('valColor').textContent = state.lightColor;
  $('glowSlider').value = Math.round(state.glow * 100);
  $('valGlow').textContent = `${Math.round(state.glow * 100)}%`;
  $('tintSlider').value = Math.round(state.tint * 100);
  $('valTint').textContent = `${Math.round(state.tint * 100)}%`;

  // Presenter
  const scPct = Math.round(state.scale * 100);
  $('scaleSlider').value = scPct;
  $('valScale').textContent = `${scPct}%`;
  $('posXSlider').value = state.posX;
  $('valPosX').textContent = `${state.posX} px`;
  $('posYSlider').value = state.posY;
  $('valPosY').textContent = `${state.posY} px`;
  $('mirrorCheck').checked = state.mirror;
  $('micCheck').checked = state.useMic;

  // Segmentation
  $('modelSelect').value = state.modelType;
  $('threshSlider').value = state.threshold;
  $('valThresh').textContent = Number(state.threshold).toFixed(2);
  $('featherSlider').value = state.feather;
  $('valFeather').textContent = `${state.feather} px`;
  $('smoothSlider').value = Math.round(state.smooth * 100);
  $('valSmooth').textContent = `${Math.round(state.smooth * 100)}%`;
  $('keepObjectsCheck').checked = state.keepObjects;

  // Audio
  $('denoiseCheck').checked = state.denoise;
  $('enhanceVoiceCheck').checked = state.enhanceVoice;
  $('denoiseSlider').value = state.denoiseStrength;
  $('valDenoise').textContent = `${state.denoiseStrength}%`;
  $('boostSlider').value = state.voiceBoost;
  $('valBoost').textContent = `${state.voiceBoost}%`;
  applyDspParams();

  // Captions
  $('captionLangSelect').value = state.captionLang;
  $('captionFontSelect').value = state.captionFont;
  $('captionStyleSelect').value = state.captionStyle;
  $('capSizeSlider').value = state.captionSize;
  $('valCapSize').textContent = `${state.captionSize} px`;
  $('capYSlider').value = state.captionY;
  $('valCapY').textContent = `${state.captionY}%`;
  $('capColorInput').value = state.captionColor;
  $('valCapColor').textContent = state.captionColor;
  $('capHoldSlider').value = state.captionHoldSec;
  $('valCapHold').textContent = `${state.captionHoldSec} ث`;

  // Hooks
  document.querySelectorAll('#hookCatChips [data-hookcat]').forEach((b) => {
    b.classList.toggle('active', b.dataset.hookcat === state.hookCatFilter);
  });
  $('hookBadgeInput').value = state.hookBadge;
  $('hookTextInput').value = state.hookText;
  $('hookFontSelect').value = state.hookFont;
  $('hookStyleSelect').value = state.hookStyle;
  $('hookSfxSelect').value = state.hookSfx;
  $('hookDurSlider').value = state.hookDuration;
  $('valHookDur').textContent = `${Number(state.hookDuration).toFixed(1)} ث`;
  $('hookYSlider').value = state.hookY;
  $('valHookY').textContent = `${state.hookY}%`;
  $('hookSizeSlider').value = state.hookSize;
  $('valHookSize').textContent = `${state.hookSize} px`;
  $('hookColorInput').value = state.hookColor;
  $('valHookColor').textContent = state.hookColor;
  renderHookLibrary();
  updateHookUI();

  // Video FX
  document.querySelectorAll('#fxGradeGrid [data-fxgrade]').forEach((b) => {
    b.classList.toggle('active', b.dataset.fxgrade === state.fxGrade);
  });
  $('fxIntensitySlider').value = Math.round(state.fxIntensity * 100);
  $('valFxIntensity').textContent = `${Math.round(state.fxIntensity * 100)}%`;
  $('fxVigSlider').value = Math.round(state.fxVignette * 100);
  $('valFxVig').textContent = `${Math.round(state.fxVignette * 100)}%`;
  $('fxParticlesCheck').checked = state.fxParticles;
  $('fxLeakCheck').checked = state.fxLightLeaks;
  $('fxLiveBadgeCheck').checked = state.fxLiveBadge;
  $('fxLiveTextInput').value = state.fxLiveText;
  $('fxSpeedLinesCheck').checked = state.fxSpeedLines;
  $('fxCinemaBarsCheck').checked = state.fxCinemaBars;
  $('fxFocusCheck').checked = state.fxFocus;

  // Teleprompter
  $('tpSpeedSlider').value = state.tpSpeed;
  $('valTpSpeed').textContent = String(state.tpSpeed);
  $('tpFontSizeSlider').value = state.tpFontSize;
  $('valTpFontSize').textContent = `${state.tpFontSize} px`;
  $('tpOpacitySlider').value = Math.round(state.tpOpacity * 100);
  $('valTpOpacity').textContent = `${Math.round(state.tpOpacity * 100)}%`;
  $('tpHeightSlider').value = state.tpHeight;
  $('valTpHeight').textContent = `${state.tpHeight}%`;
  $('tpSyncRecCheck').checked = state.tpSyncRec;
  $('tpMirrorCheck').checked = state.tpMirror;
  applyTeleprompterStyles();

  // Broadcast Graphics
  $('gfxTeamA').value = state.gfxTeamA;
  $('gfxColorA').value = state.gfxColorA;
  $('gfxScoreA').value = state.gfxScoreA;
  $('gfxTeamB').value = state.gfxTeamB;
  $('gfxColorB').value = state.gfxColorB;
  $('gfxScoreB').value = state.gfxScoreB;
  $('gfxMatchTime').value = state.gfxMatchTime;
  $('gfxScoreYSlider').value = state.gfxScoreY;
  $('valGfxScoreY').textContent = `${state.gfxScoreY}%`;
  $('gfxTickerTag').value = state.gfxTickerTag;
  $('gfxTickerColor').value = state.gfxTickerColor;
  $('gfxTickerText').value = state.gfxTickerText;
  $('gfxTickerSpeedSlider').value = state.gfxTickerSpeed;
  $('valGfxTickerSpeed').textContent = String(state.gfxTickerSpeed);
  $('gfxTickerYSlider').value = state.gfxTickerY;
  $('valGfxTickerY').textContent = `${state.gfxTickerY}%`;
  $('gfxL3Title').value = state.gfxL3Title;
  $('gfxL3Sub').value = state.gfxL3Sub;
  $('gfxL3Color').value = state.gfxL3Color;
  $('gfxL3YSlider').value = state.gfxL3Y;
  $('valGfxL3Y').textContent = `${state.gfxL3Y}%`;
  updateGfxActiveBadge();

  // BGM & Soundboard
  $('bgmSourceSelect').value = state.bgmSource;
  $('bgmUploadBox').style.display = state.bgmSource === 'upload' ? 'block' : 'none';
  $('bgmVolSlider').value = Math.round(state.bgmVolume * 100);
  $('valBgmVol').textContent = `${Math.round(state.bgmVolume * 100)}%`;
  $('bgmDuckSlider').value = Math.round(state.bgmDuckStrength * 100);
  $('valBgmDuck').textContent = `${Math.round(state.bgmDuckStrength * 100)}%`;
  $('bgmDuckCheck').checked = state.bgmDuckEnabled;
  $('bgmSyncRecCheck').checked = state.bgmSyncRec;
  $('sfxVolSlider').value = Math.round(state.sfxVolume * 100);
  $('valSfxVol').textContent = `${Math.round(state.sfxVolume * 100)}%`;

  state.bgDirty = true;
}

let autoSaveTimer = 0;
function scheduleAutoSave() {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(snapshotSettings()));
      const b = $('autoSaveBadge');
      if (b) {
        b.textContent = '✅ تم حفظ الإعدادات تلقائيًا';
        clearTimeout(scheduleAutoSave._bt);
        scheduleAutoSave._bt = setTimeout(() => {
          b.textContent = '💾 الحفظ التلقائي مفعّل';
        }, 1600);
      }
    } catch {}
  }, 320);
}

function restoreSavedSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      for (const k of PERSIST_KEYS) {
        if (Object.prototype.hasOwnProperty.call(saved, k) && saved[k] !== undefined) {
          state[k] = saved[k];
        }
      }
      // On fresh reload, never stay stuck on empty uploaded image/video bg
      if ((state.bgMode === 'image' && !state.bgImage) || (state.bgMode === 'video' && !state.bgVideoReady)) {
        state.bgMode = 'gallery';
      }
      syncControlsFromState();
    }
    const hasCustom = Boolean(localStorage.getItem(CUSTOM_PRESET_KEY));
    $('loadCustomPresetBtn').disabled = !hasCustom;
  } catch {}
}

function applyStudioPreset(key) {
  const p = STUDIO_PRESETS[key];
  if (!p) return;
  for (const [k, v] of Object.entries(p)) {
    if (k === 'name') continue;
    state[k] = v;
  }
  document.querySelectorAll('#studioPresetsGrid [data-spreset]').forEach((b) => {
    b.classList.toggle('active', b.dataset.spreset === key);
  });
  syncControlsFromState();
  scheduleAutoSave();
  showToast(`تم تطبيق ${p.name} بنجاح ⚡`);
}

document.querySelectorAll('#studioPresetsGrid [data-spreset]').forEach((btn) => {
  btn.addEventListener('click', () => applyStudioPreset(btn.dataset.spreset));
});

$('saveCustomPresetBtn').addEventListener('click', () => {
  try {
    localStorage.setItem(CUSTOM_PRESET_KEY, JSON.stringify(snapshotSettings()));
    $('loadCustomPresetBtn').disabled = false;
    showToast('تم حفظ ضبطك الحالي كقالبك الشخصي ⭐');
  } catch {
    showToast('تعذّر حفظ القالب الشخصي');
  }
});

$('loadCustomPresetBtn').addEventListener('click', () => {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESET_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    for (const k of PERSIST_KEYS) {
      if (Object.prototype.hasOwnProperty.call(saved, k) && saved[k] !== undefined) {
        state[k] = saved[k];
      }
    }
    if ((state.bgMode === 'image' && !state.bgImage) || (state.bgMode === 'video' && !state.bgVideoReady)) {
      state.bgMode = 'gallery';
    }
    document.querySelectorAll('#studioPresetsGrid [data-spreset]').forEach((b) => b.classList.remove('active'));
    syncControlsFromState();
    scheduleAutoSave();
    showToast('تم تفعيل قالبك الشخصي المحفوظ ⭐');
  } catch {
    showToast('تعذّر استرجاع القالب الشخصي');
  }
});

$('resetAllSettingsBtn').addEventListener('click', () => {
  try {
    localStorage.removeItem(SETTINGS_STORAGE_KEY);
  } catch {}
  showToast('جاري إعادة ضبط الاستوديو للإعدادات الافتراضية...');
  setTimeout(() => window.location.reload(), 350);
});

// Auto-save whenever any control inside the controls column is changed or clicked
const controlsColEl = document.querySelector('.controls-col');
if (controlsColEl) {
  controlsColEl.addEventListener('input', scheduleAutoSave);
  controlsColEl.addEventListener('change', scheduleAutoSave);
  controlsColEl.addEventListener('click', (e) => {
    if (e.target.closest('button')) scheduleAutoSave();
  });
}

// =========================================================================
// Smart Background Music (Built-in Royalty-Free Beds + Upload + Auto-Ducking)
// =========================================================================
function ensureBgmBus() {
  const ctx = ensureAudioCtx();
  if (!ctx) return null;
  if (!state.bgmMasterGain) {
    state.bgmMasterGain = ctx.createGain();
    state.bgmMasterGain.gain.value = state.bgmVolume;
    state.bgmMasterGain.connect(ctx.destination);
    state.bgmMasterGain.connect(state.recordMixDest);
  }
  return state.bgmMasterGain;
}

function ensureBgmFileSource() {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  const bus = ensureBgmBus();
  if (!state.bgmAudioSource) {
    state.bgmAudioSource = ctx.createMediaElementSource(bgmAudio);
    state.bgmAudioSource.connect(bus);
  }
}

function playSynthBedStep() {
  if (!state.bgmPlaying || state.bgmSource === 'upload') return;
  const ctx = ensureAudioCtx();
  const bus = ensureBgmBus();
  if (!ctx || !bus) return;
  const now = ctx.currentTime;
  const step = state.bgmSynthStep++;

  if (state.bgmSource === 'tension') {
    // Deep modern tactical analysis pulse (D minor: D2, A1, Bb1, C2)
    const roots = [73.42, 73.42, 55.0, 58.27];
    const root = roots[Math.floor(step / 8) % roots.length];
    if (step % 2 === 0) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(root, now);
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.42, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(lp); lp.connect(g); g.connect(bus);
      osc.start(now); osc.stop(now + 0.48);
    }
    if (step % 8 === 0) {
      [root * 2, root * 3, root * 3.56].forEach((f) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.45);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.3);
        osc.connect(lp); lp.connect(g); g.connect(bus);
        osc.start(now); osc.stop(now + 2.4);
      });
    }
  } else if (state.bgmSource === 'hype') {
    // Upbeat sports news rhythm
    const bassLine = [82.41, 82.41, 98.0, 110.0];
    const f = bassLine[Math.floor(step / 4) % bassLine.length];
    if (step % 2 === 0) {
      // Soft kick thump
      const k = ctx.createOscillator();
      const kg = ctx.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(115, now);
      k.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      kg.gain.setValueAtTime(0.48, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      k.connect(kg); kg.connect(bus);
      k.start(now); k.stop(now + 0.2);
    }
    const arp = [f * 2, f * 3, f * 2.5, f * 4][step % 4];
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(arp, now);
    lp.type = 'lowpass';
    lp.frequency.value = 820;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    osc.connect(lp); lp.connect(g); g.connect(bus);
    osc.start(now); osc.stop(now + 0.22);
  } else if (state.bgmSource === 'epic') {
    // Champions League royal warm orchestral-style chord pad
    if (step % 8 === 0) {
      const chords = [
        [146.83, 220.0, 293.66, 369.99],
        [110.0, 220.0, 277.18, 329.63],
        [123.47, 246.94, 293.66, 369.99],
        [98.0, 196.0, 246.94, 293.66]
      ];
      const chord = chords[Math.floor(step / 8) % chords.length];
      chord.forEach((f) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        lp.type = 'lowpass';
        lp.frequency.value = 1100;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.13, now + 0.55);
        g.gain.setValueAtTime(0.11, now + 1.85);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.55);
        osc.connect(lp); lp.connect(g); g.connect(bus);
        osc.start(now); osc.stop(now + 2.6);
      });
    }
  }
}

function updateBgmUI() {
  const btn = $('bgmToggleBtn');
  const badge = $('bgmStatusBadge');
  if (btn) {
    btn.textContent = state.bgmPlaying ? '⏹ إيقاف الموسيقى' : '▶ تشغيل الموسيقى';
  }
  if (badge) {
    if (!state.bgmPlaying) {
      badge.textContent = 'متوقفة';
      badge.className = 'badge';
    } else {
      badge.textContent = state.bgmDuckEnabled ? '🎵 تعمل • Auto-Ducking نشط' : '🎵 تعمل في الخلفية';
      badge.className = 'badge local';
    }
  }
}

function startBgm(byRecording = false) {
  const bus = ensureBgmBus();
  if (!bus) return;
  clearInterval(state.bgmSynthTimer);
  state.bgmPlaying = true;
  state.bgmStartedByRec = byRecording;
  state.bgmCurrentGain = state.bgmVolume;
  bus.gain.setValueAtTime(state.bgmVolume, state.audioCtx.currentTime);

  if (state.bgmSource === 'upload') {
    if (!state.bgmFileUrl) {
      state.bgmPlaying = false;
      updateBgmUI();
      showToast('ارفع ملف موسيقى من جهازك أولاً أو اختر لحنًا مدمجًا');
      return;
    }
    ensureBgmFileSource();
    bgmAudio.play().catch(() => {});
  } else {
    bgmAudio.pause();
    state.bgmSynthStep = 0;
    const stepMs = state.bgmSource === 'hype' ? 255 : 300;
    playSynthBedStep();
    state.bgmSynthTimer = setInterval(playSynthBedStep, stepMs);
  }
  updateBgmUI();
}

function stopBgm() {
  state.bgmPlaying = false;
  state.bgmStartedByRec = false;
  clearInterval(state.bgmSynthTimer);
  bgmAudio.pause();
  if (state.bgmMasterGain && state.audioCtx) {
    state.bgmMasterGain.gain.setTargetAtTime(0.0001, state.audioCtx.currentTime, 0.08);
  }
  updateBgmUI();
}

function updateBgmDucking(nowMs) {
  if (!state.bgmPlaying || !state.bgmMasterGain || !state.audioCtx) return;
  const speaking = (state.liveAudioPeak > 0.045) || (state.speechListening && (nowMs - state.captionUpdatedAt) < 600);
  if (speaking) state.bgmLastVoiceMs = nowMs;

  const isDucked = state.bgmDuckEnabled && ((nowMs - state.bgmLastVoiceMs) < 550);
  const target = isDucked
    ? Math.max(0.015, state.bgmVolume * (1 - state.bgmDuckStrength))
    : state.bgmVolume;
  const rate = isDucked ? 0.18 : 0.045; // Fast attack on voice, silky smooth swell on pause!
  state.bgmCurrentGain += (target - state.bgmCurrentGain) * rate;
  state.bgmMasterGain.gain.setTargetAtTime(state.bgmCurrentGain, state.audioCtx.currentTime, 0.04);
}

// BGM & Soundboard Event Wiring
$('bgmToggleBtn').addEventListener('click', () => {
  if (state.bgmPlaying) {
    stopBgm();
    showToast('تم إيقاف الموسيقى الخلفية');
  } else {
    startBgm(false);
    if (state.bgmPlaying) showToast('تعمل الموسيقى الخلفية الآن 🎵');
  }
});

$('bgmSourceSelect').addEventListener('change', (e) => {
  state.bgmSource = e.target.value;
  $('bgmUploadBox').style.display = state.bgmSource === 'upload' ? 'block' : 'none';
  if (state.bgmPlaying) {
    stopBgm();
    if (state.bgmSource !== 'upload' || state.bgmFileUrl) startBgm(false);
  }
});

$('bgmFileInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (state.bgmFileUrl) URL.revokeObjectURL(state.bgmFileUrl);
  state.bgmFileUrl = URL.createObjectURL(file);
  bgmAudio.src = state.bgmFileUrl;
  $('bgmFileInfo').textContent = `✅ ${file.name}`;
  state.bgmSource = 'upload';
  $('bgmSourceSelect').value = 'upload';
  startBgm(false);
  showToast('تم تشغيل ملف الموسيقى الخلفية بنجاح 🎵');
});

$('bgmVolSlider').addEventListener('input', (e) => {
  state.bgmVolume = Number(e.target.value) / 100;
  $('valBgmVol').textContent = `${e.target.value}%`;
});
$('bgmDuckSlider').addEventListener('input', (e) => {
  state.bgmDuckStrength = Number(e.target.value) / 100;
  $('valBgmDuck').textContent = `${e.target.value}%`;
});
$('bgmDuckCheck').addEventListener('change', (e) => {
  state.bgmDuckEnabled = e.target.checked;
  updateBgmUI();
});
$('bgmSyncRecCheck').addEventListener('change', (e) => {
  state.bgmSyncRec = e.target.checked;
});

$('sfxVolSlider').addEventListener('input', (e) => {
  state.sfxVolume = Number(e.target.value) / 100;
  $('valSfxVol').textContent = `${e.target.value}%`;
});

document.querySelectorAll('#sfxBoardGrid [data-sfx]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sfx = btn.dataset.sfx;
    playSportSfx(sfx, state.sfxVolume);
    btn.classList.add('fired');
    setTimeout(() => btn.classList.remove('fired'), 260);
  });
});

// =========================================================================
// Aspect Ratio Switcher: 9:16 Vertical (Reels/TikTok) vs 16:9 Horizontal (YouTube)
// =========================================================================
function setAspectRatio(ratio, notify = false) {
  const isWide = ratio === '16:9';
  state.aspectRatio = isWide ? '16:9' : '9:16';
  OUT_W = isWide ? 1920 : 1080;
  OUT_H = isWide ? 1080 : 1920;

  if (outputCanvas.width !== OUT_W || outputCanvas.height !== OUT_H) {
    outputCanvas.width = OUT_W;
    outputCanvas.height = OUT_H;
    bgCanvas.width = OUT_W;
    bgCanvas.height = OUT_H;
    bgRawCanvas.width = OUT_W;
    bgRawCanvas.height = OUT_H;
  }

  canvasFrame.classList.toggle('landscape', isWide);
  document.body.classList.toggle('mode-16x9', isWide);
  document.querySelectorAll('#aspectRatioToggle [data-ratio]').forEach((b) => {
    b.classList.toggle('active', b.dataset.ratio === state.aspectRatio);
  });

  const resBadge = $('resBadge');
  if (resBadge) resBadge.textContent = `${OUT_W}×${OUT_H} • ${state.aspectRatio}`;
  const autoBtn = $('autoExportBtn');
  if (autoBtn && !state.autoExportActive) {
    autoBtn.textContent = `⚡ تصدير الفيديو المرفوع بالكامل تلقائيًا (${OUT_W}×${OUT_H} MP4)`;
  }

  // Expand horizontal presenter range in 16:9 YouTube mode
  const maxX = isWide ? 680 : 420;
  $('posXSlider').min = String(-maxX);
  $('posXSlider').max = String(maxX);
  state.posX = Math.max(-maxX, Math.min(maxX, state.posX));
  $('posXSlider').value = state.posX;
  $('valPosX').textContent = `${state.posX} px`;

  // Re-spread arena particles across active canvas dimensions
  for (const p of FX_PARTICLES) {
    p.x = p.x % OUT_W;
    p.y = p.y % OUT_H;
  }

  state.bgDirty = true;
  if (notify) {
    showToast(isWide
      ? 'تم التحويل إلى مقاس يوتيوب الأفقي 16:9 (1920×1080) 📺'
      : 'تم التحويل إلى المقاس العمودي 9:16 (1080×1920) 📱');
    scheduleAutoSave();
  }
}

document.querySelectorAll('#aspectRatioToggle [data-ratio]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (state.recorder && state.recorder.state === 'recording') {
      showToast('أوقف التسجيل أولاً قبل تغيير مقاس الفيديو');
      return;
    }
    setAspectRatio(btn.dataset.ratio, true);
  });
});

// ---- Preload Local Amiri Font for Instant Sharp Canvas Rendering ----
if (document.fonts && typeof document.fonts.load === 'function') {
  Promise.all([
    document.fonts.load('700 64px "Amiri"'),
    document.fonts.load('400 48px "Amiri"')
  ]).catch(() => {});
}

// ---- Boot ----
renderBgGallery();
renderHookLibrary();
updateHookUI();
updateCaptionUI();
updateExtractCapBtnVisibility();
updateTpMeta();
applyTeleprompterStyles();
updateTeleprompterUI();
updateGfxActiveBadge();
restoreSavedSettings();
state.running = true;
rebuildBackground();
requestAnimationFrame(renderFrame);
checkServerHealth();
initSegmenter(state.modelType || 'multiclass');
