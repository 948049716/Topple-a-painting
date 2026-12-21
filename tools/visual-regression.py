#!/usr/bin/env python3
"""
Headless Chromium visual UI regression runner for 《推出一幅画》.
Captures deterministic canvas screenshots across all 4 skins, 4 overlays,
splash/gallery/play/win screens, and 3 viewport classes (360x640, 390x844, 768x1024),
and compares them pixel-by-pixel against `design/visual-baselines/`.

Usage (typically invoked via `node tools/visual-regression.mjs`):
  python3 tools/visual-regression.py --url http://127.0.0.1:<port>/preview/index.html [--update]
"""
import argparse
import os
import sys
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASELINE_DIR = os.path.join(ROOT, 'design', 'visual-baselines')
DIFF_DIR = os.path.join(ROOT, 'tmp-visual-diffs')

# Tolerate sub-pixel font rasterization drift across OS/Chrome updates (max 0.15% pixels > channel delta 4)
MAX_DIFF_RATIO = 0.0015
CHANNEL_TOLERANCE = 4

SCENARIOS = [
    {'name': '01_splash_390x844', 'vw': 390, 'vh': 844, 'mode': 'splash'},
    {'name': '02_gallery_warm_wood_360x640', 'vw': 360, 'vh': 640, 'mode': 'gallery', 'skin': 'warm_wood'},
    {'name': '03_gallery_warm_wood_390x844', 'vw': 390, 'vh': 844, 'mode': 'gallery', 'skin': 'warm_wood'},
    {'name': '04_play_warm_wood_360x640', 'vw': 360, 'vh': 640, 'mode': 'play', 'skin': 'warm_wood', 'levelId': 14},
    {'name': '05_play_warm_wood_390x844', 'vw': 390, 'vh': 844, 'mode': 'play', 'skin': 'warm_wood', 'levelId': 1},
    {'name': '06_play_starlight_whale_390x844', 'vw': 390, 'vh': 844, 'mode': 'play', 'skin': 'starlight_whale', 'levelId': 55},
    {'name': '07_play_sakura_cat_390x844', 'vw': 390, 'vh': 844, 'mode': 'play', 'skin': 'sakura_cat', 'levelId': 75},
    {'name': '08_play_bamboo_panda_390x844', 'vw': 390, 'vh': 844, 'mode': 'play', 'skin': 'bamboo_panda', 'levelId': 91},
    {'name': '09_play_win_framed_390x844', 'vw': 390, 'vh': 844, 'mode': 'win', 'skin': 'warm_wood', 'levelId': 13},
    {'name': '10_overlay_skins_390x844', 'vw': 390, 'vh': 844, 'mode': 'overlay', 'overlay': 'skins', 'skin': 'warm_wood'},
    {'name': '11_overlay_leaderboard_390x844', 'vw': 390, 'vh': 844, 'mode': 'overlay', 'overlay': 'leaderboard', 'skin': 'warm_wood'},
    {'name': '12_overlay_info_390x844', 'vw': 390, 'vh': 844, 'mode': 'overlay', 'overlay': 'info', 'skin': 'warm_wood'},
    {'name': '13_overlay_collage_390x844', 'vw': 390, 'vh': 844, 'mode': 'overlay', 'overlay': 'collage', 'skin': 'warm_wood'},
    {'name': '14_play_wide_768x1024', 'vw': 768, 'vh': 1024, 'mode': 'play', 'skin': 'starlight_whale', 'levelId': 14},
]

FREEZE_SCRIPT = """
(() => {
  window.__VISUAL_PAUSE_RAF__ = false;
  const origRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    if (window.__VISUAL_PAUSE_RAF__) return 0;
    return origRaf((ts) => {
      if (window.__VISUAL_PAUSE_RAF__) return;
      cb(ts);
    });
  };
  Math.random = () => 0.42;
})();
"""

APPLY_SCENARIO_JS = """
(cfg) => {
  const app = window.__APP__;
  const { engine, save, renderer } = app;
  window.__VISUAL_PAUSE_RAF__ = true;

  // Deterministic date key & save state so daily badges / gold pills never drift with wall clock
  renderer.getTodayDateKey = () => '2026-12-05';
  save.data.unlockedSkins = ['warm_wood', 'starlight_whale', 'sakura_cat', 'bamboo_panda'];
  save.data.highestUnlockedLevel = 100;
  save.data.globalBestChain = 194;
  save.data.clearedLevels = {
    1: { bestPushes: 1, bestChain: 22, perfect: true },
    2: { bestPushes: 2, bestChain: 24, perfect: true },
    3: { bestPushes: 2, bestChain: 40, perfect: false },
    4: { bestPushes: 2, bestChain: 58, perfect: true },
    5: { bestPushes: 1, bestChain: 80, perfect: true },
  };
  save.data.profile = { nickname: '暖心画师', avatarUrl: '' };
  save.data.dailyRecords = {};
  save.data.skinTrial = null;
  save.data.equippedSkinId = cfg.skin || 'warm_wood';
  if (save.getActiveSkinId() !== save.data.equippedSkinId) throw Error('Unexpected preview skin');

  const nowMs = 5000;
  renderer.canvas.style.width = `${cfg.vw}px`;
  renderer.canvas.style.height = `${cfg.vh}px`;
  renderer.resize({
    width: cfg.vw,
    height: cfg.vh,
    dpr: 1,
    safeTop: 8,
    safeBottom: 6,
    capsuleRect: null
  });
  renderer.overlay = 'none';
  renderer._prevOverlay = 'none';
  renderer.overlayOpenMs = -9999;
  renderer.endPanelOpenMs = -9999;
  renderer.toastMsg = '';
  renderer.toastHideAtMs = 0;
  renderer.comboLabel = '';
  renderer.comboHideAtMs = 0;
  renderer.particles.clear();

  if (cfg.mode === 'splash') {
    renderer.screen = 'splash';
    renderer.splashStartMs = nowMs - 950;
  } else if (cfg.mode === 'gallery') {
    renderer.screen = 'select';
    renderer.galleryNeedsAutoScroll = false;
    renderer.galleryScroll.jumpTo(0);
    renderer.galleryScrollY = 0;
  } else if (cfg.mode === 'play') {
    engine.loadLevelById(cfg.levelId || 1, false);
    renderer.screen = 'play';
    renderer.syncLevelVisuals(-1);
    renderer.boardIntroStartMs = -9999;
  } else if (cfg.mode === 'win') {
    engine.loadLevelById(cfg.levelId || 13, false);
    const lv = engine.currentLevel();
    for (let i = 0; i < lv.present.length; i++) {
      if (lv.present[i] && lv.types[i] !== '=') engine.fallen[i] = 1;
    }
    engine.ended = 'won';
    engine.used = lv.def.limit;
    engine.bestChainInLevel = lv.total;
    renderer.screen = 'play';
    renderer.syncLevelVisuals(-1);
    renderer.winWaveStartMs = 0;
    renderer.winFusionComplete = true;
    renderer._prevEnded = 'won';
    renderer.endPanelOpenMs = -9999;
  } else if (cfg.mode === 'overlay') {
    renderer.screen = 'select';
    renderer.galleryNeedsAutoScroll = false;
    renderer.galleryScroll.jumpTo(0);
    renderer.galleryScrollY = 0;
    if (cfg.overlay === 'leaderboard') {
      renderer.openLeaderboard('progress');
    } else if (cfg.overlay === 'collage') {
      renderer.openCollage(0, false);
    } else {
      renderer.overlay = cfg.overlay;
    }
    renderer._prevOverlay = renderer.overlay;
    renderer.overlayOpenMs = -9999;
  }

  renderer.render(nowMs, 0);
  return {
    w: renderer.canvas.width,
    h: renderer.canvas.height,
    atlasLoaded: app.atlas.loaded,
    screen: renderer.screen,
    overlay: renderer.overlay
  };
}
"""


def find_chrome():
    for p in ('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'):
        if os.path.exists(p):
            return p
    return None


def compare_images(actual_path, baseline_path, diff_path):
    img_a = Image.open(actual_path).convert('RGBA')
    img_b = Image.open(baseline_path).convert('RGBA')
    if img_a.size != img_b.size:
        return 1.0, f'size mismatch: actual={img_a.size} baseline={img_b.size}'
    diff = ImageChops.difference(img_a, img_b)
    px = diff.get_flattened_data() if hasattr(diff, 'get_flattened_data') else diff.getdata()
    total = img_a.size[0] * img_a.size[1]
    bad = 0
    for r, g, b, a in px:
        if r > CHANNEL_TOLERANCE or g > CHANNEL_TOLERANCE or b > CHANNEL_TOLERANCE or a > CHANNEL_TOLERANCE:
            bad += 1
    ratio = bad / max(1, total)
    if ratio > MAX_DIFF_RATIO:
        os.makedirs(os.path.dirname(diff_path), exist_ok=True)
        # Amplify diff for instant human/AI visual diagnosis
        vis = Image.new('RGBA', img_a.size, (0, 0, 0, 255))
        vis_px = vis.load()
        a_px = img_a.load()
        b_px = img_b.load()
        w, h = img_a.size
        for y in range(h):
            for x in range(w):
                ra, ga, ba, aa = a_px[x, y]
                rb, gb, bb, ab = b_px[x, y]
                if (
                    abs(ra - rb) > CHANNEL_TOLERANCE
                    or abs(ga - gb) > CHANNEL_TOLERANCE
                    or abs(ba - bb) > CHANNEL_TOLERANCE
                    or abs(aa - ab) > CHANNEL_TOLERANCE
                ):
                    vis_px[x, y] = (255, 48, 96, 255)
                else:
                    vis_px[x, y] = (ra // 3, ga // 3, ba // 3, 255)
        vis.save(diff_path, optimize=True)
    return ratio, f'{bad}/{total} px ({ratio * 100:.4f}%)'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url', required=True)
    parser.add_argument('--update', action='store_true')
    args = parser.parse_args()

    os.makedirs(BASELINE_DIR, exist_ok=True)
    chrome_path = find_chrome()
    launch_kwargs = {
        'headless': True,
        'args': ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
    }
    if chrome_path:
        launch_kwargs['executable_path'] = chrome_path

    failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_kwargs)
        context = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
        context.add_init_script(FREEZE_SCRIPT)
        page = context.new_page()
        page.goto(args.url, wait_until='networkidle')
        page.wait_for_function(
            "() => window.__APP__ && window.__APP__.atlas && window.__APP__.atlas.loaded",
            timeout=15000
        )
        page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")

        for sc in SCENARIOS:
            name = sc['name']
            page.set_viewport_size({'width': sc['vw'], 'height': sc['vh']})
            page.wait_for_function(
                "(s) => window.innerWidth === s.vw && window.innerHeight === s.vh",
                arg={'vw': sc['vw'], 'vh': sc['vh']},
                timeout=3000
            )
            page.wait_for_timeout(30)
            info = page.evaluate(APPLY_SCENARIO_JS, sc)
            if not info.get('atlasLoaded'):
                failures.append((name, 'UI atlas failed to load'))
                continue

            baseline_path = os.path.join(BASELINE_DIR, f'{name}.png')
            if args.update:
                page.locator('#gameCanvas').screenshot(path=baseline_path)
                # Optimize PNG size cleanly (lossless)
                im = Image.open(baseline_path)
                im.save(baseline_path, optimize=True, compress_level=9)
                sz_kb = os.path.getsize(baseline_path) / 1024.0
                print(f'  UPDATED {name}.png ({sc["vw"]}x{sc["vh"]}, {sz_kb:.1f} KB)')
            else:
                if not os.path.exists(baseline_path):
                    failures.append((name, f'missing baseline {baseline_path} (run npm run test:visual:update)'))
                    continue
                os.makedirs(DIFF_DIR, exist_ok=True)
                actual_path = os.path.join(DIFF_DIR, f'{name}.actual.png')
                diff_path = os.path.join(DIFF_DIR, f'{name}.diff.png')
                page.locator('#gameCanvas').screenshot(path=actual_path)
                ratio, detail = compare_images(actual_path, baseline_path, diff_path)
                if ratio > MAX_DIFF_RATIO:
                    failures.append((name, f'visual diff {detail} > {MAX_DIFF_RATIO * 100:.2f}% (see {diff_path})'))
                    print(f'  FAIL {name}: {detail}')
                else:
                    os.remove(actual_path)
                    print(f'  OK   {name}: {detail}')

        browser.close()

    if not failures and os.path.isdir(DIFF_DIR) and not os.listdir(DIFF_DIR):
        os.rmdir(DIFF_DIR)

    if failures:
        print(f'\nVISUAL REGRESSION FAILED ({len(failures)}/{len(SCENARIOS)}):', file=sys.stderr)
        for name, msg in failures:
            print(f'  - {name}: {msg}', file=sys.stderr)
        sys.exit(1)

    action = 'UPDATED' if args.update else 'PASSED'
    print(f'VISUAL REGRESSION {action}: {len(SCENARIOS)}/{len(SCENARIOS)} scenarios clean')


if __name__ == '__main__':
    main()
