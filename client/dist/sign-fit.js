// 看板が カメラの 前で 画面を ふさがない（2026-11：「のみもの」「→ ユースピーク とう」が 画面の 下 半分を うめた）。
// 人気ゲーム（Roblox の 名札）と 同じく、画面の 上の 大きさに 上限を つける（FIT_REF より 近いと 小さく する）。
// ごく 近い（FIT_HIDE）ときは うすく 消す。遠くの 見え方は 前と 同じ。
// 看板を 作る ところが registerSign(sprite) を 呼び、game.js が 毎フレーム fitSigns(camera) を 呼ぶ。
import * as THREE from './three.module.js';

const FIT_REF = 16, FIT_HIDE = 5.5;
const signs = new Set();
const at = new THREE.Vector3(), me = new THREE.Vector3();

export function registerSign(s) {
  if (!s || s.userData.signScale) return s;
  s.userData.signScale = [s.scale.x, s.scale.y];
  signs.add(s);
  return s;
}

function shown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

export function fitSigns(camera, player = null) {
  if (!camera) return;
  // カメラが 高い（ズーム 32 など）と、カメラと じぶんの 間に ある 看板は 近く なくても 大きく 見える。
  // じぶんまでの きょりを 目安に：それより 手前の 看板は じぶんの 所に ある ときの 大きさまで。
  const toMe = player ? camera.position.distanceTo(player.getWorldPosition(me)) : 0;
  const ref = Math.max(FIT_REF, toMe * 0.8), hide = Math.max(FIT_HIDE, toMe * 0.42);
  for (const s of signs) {
    if (!s.parent) { signs.delete(s); continue; }
    if (!s.visible || !shown(s.parent)) continue;
    s.getWorldPosition(at);
    const d = at.distanceTo(camera.position);
    const k = Math.min(1, d / ref);
    const [w, h] = s.userData.signScale;
    s.scale.set(w * k, h * k, 1);
    s.material.opacity = Math.max(0, Math.min(1, (d - hide) / 4));
  }
}
