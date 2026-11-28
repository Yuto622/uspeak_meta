// Shared record shapes for every store backend.
// Append-only: new fields go on the end so an existing sheet keeps its column meanings.
export const PLAYER_COLUMNS = [
  'class', 'name', 'coins', 'correct', 'attempts', 'catches', 'space', 'x', 'z',
  'inventory_json', 'owned_json', 'wands_json', 'wand', 'progress_json', 'missions_json', 'updated_at', 'last_seen',
  'level', 'xp', 'total_xp', 'chats', 'dex_json', 'move', 'pet_json',
  'login_day', 'login_streak', 'week_key', 'week_xp',
  'cap_day', 'battle_coins', 'ghost_coins',
  'garage_json', 'riding', 'lap_best', 'course_coins',
  'blocks_json', 'room_json', 'role', 'props_json', 'eiken_coins', 'conv_coins',
  'voice_minutes', 'skills_json', 'study_ms', 'study_days', 'study_day',
  'wardrobe_json', 'worn_json',
  // 月ごとの学習記録（保護者レポートの「今月のまとめ」）。**ここに足さないと
  // Sheets 版では黙って落ちる**（recordToRow が列の名前で引くため）。
  'months_json',
  // 年度またぎ。`moved_to` は引っ越し先のクラス（去年のレポートのリンクを生かすため）、
  // `moved_from` は引き継いだ元（先生が「どこから来たか」を追えるように）。
  'moved_to', 'moved_from',
  // はじめてこのクラスで遊んだ日。**沈黙期（最初の3か月）の子を名指しで拾う**ために
  // 要る（`game/retention.js`）。月ごとの記録は13か月で落ちるので、そこからでは
  // 「1年以上まえから居る」ことしか分からない。
  'first_seen',
  // 英検の島の直近の正誤（級×技能で20問ずつ、'1'/'0' の文字列）。「練習で目安に届いたか」と
  // 英検の準会場の見込み（`game/eiken-ready.js`）。
  'eiken_json',
  // 先生のメモと声かけ（`game/notes.js`）。**教室がいちばん手放しにくい記録**なので、
  // CSV には全部出す。
  'notes_json',
  // ぼくじょう島（`game/farm.js`）：畑・動物・持ち物・ハート・つかった ことば。
  // `farm_coins` は きょう しゅっかで もらった コイン（1日の上限）。
  'farm_json', 'farm_coins',
  // きょう 英単語ハウスで もらった コイン・さかなを うって もらった コイン（1日の上限。入りなおしで 0 に もどさない）。
  'wordhouse_coins', 'sell_coins',
  // 土地島（`game/land.js`）：いま何段目の島か（`{tier}`）。
  'land_json',
  // つり島（`game/fishworld.js`）：図鑑・つれた魚の袋・釣った数。
  'fishworld_json',
  // おなか（`game/food.js`）：いまの おなか（0〜20）と かばんの 食べ物。
  'food_json',
  // 苦手の 復習（`game/review.js`）：1 日 1 回の「Review time!」カードを 出した 日（日本時間）。箱そのものは roblox_events から 計算する。
  'review_day',
  // タスク（`tasks/engine.js`）：すんだ タスクの ID と、数えている できごと。
  'tasks_json',
  // ランキング（`game/rankings.js`）：週ごとの XP（{ 週の 番号: XP }・さいきんの 12 週）。「先週の じぶん」「じこベスト」「のびた XP」。
  'week_hist_json',
  // 住民の おれい（`game/lesson-talk.js` の THANKS）：住民ごとに さいごに もらった 日（日本時間）。1 人 1 日 1 回。
  'thanks_json',
  // さいきん 出した 問題（`game/recent.js`）：同じ 問題を すぐ また 出さない・まちがえた ことばを 8 問 あとに。入りなおしても わすれない。
  'recent_json',
  // 英単語ハウスの ごほうび（`game/wordhouse-gifts.js`）：きょう もらった 単語・物の 数・テーマ家具（1 日の 上限。入りなおしで もどらない）。
  'whgift_json',
  // 住民との まいにちの 会話（`game/villager-talk.js`）：住民ごとの へんじの 日・見た ハートイベント・たんじょうび、おぼえた こと（すきな 色 など）。
  'villagers_json',
];
export const LEARNING_COLUMNS = ['timestamp', 'class', 'name', 'question_id', 'mode', 'choice', 'correct', 'xp', 'session_id'];
// The class register. A teacher keeps this: one row per child who is allowed in.
// pin：その 名前で 入る ときの あいことば（先生は 必須＝名前だけで 先生に なれない。子どもは あれば 必要）。
export const ROSTER_COLUMNS = ['class', 'name', 'note', 'teacher', 'premium', 'pin', 'stopped'];
export const COIN_COLUMNS = ['timestamp', 'class', 'name', 'op', 'item', 'quantity', 'delta', 'balance', 'session_id'];

// Names and class codes are sanitized so they never contain '|'.
export const playerKey = (classCode, name) => `${classCode}|${name}`;

export function blankPlayerRecord(classCode, name) {
  return {
    class: classCode, name, coins: 0, correct: 0, attempts: 0, catches: 0,
    space: '', x: 0, z: 0, inventory_json: '{}', owned_json: '[]', wands_json: '[]', wand: '',
    progress_json: '', missions_json: '[]', updated_at: '', last_seen: '',
    level: 1, xp: 0, total_xp: 0, chats: 0, dex_json: '[]', move: '', pet_json: '',
    login_day: 0, login_streak: 0, week_key: 0, week_xp: 0,
    cap_day: 0, battle_coins: 0, ghost_coins: 0,
    garage_json: '[]', riding: '', lap_best: 0, course_coins: 0,
    blocks_json: '[]', room_json: '', role: 'student', props_json: '[]', eiken_coins: 0, conv_coins: 0,
    voice_minutes: 0, skills_json: '', study_ms: 0, study_days: 0, study_day: 0,
    wardrobe_json: '[]', worn_json: '[]', months_json: '{}', moved_to: '', moved_from: '', first_seen: '',
    eiken_json: '', notes_json: '[]', farm_json: '', farm_coins: 0, wordhouse_coins: 0, sell_coins: 0, land_json: '', fishworld_json: '', food_json: '', review_day: '', tasks_json: '', week_hist_json: '', recent_json: '', whgift_json: '', thanks_json: '', villagers_json: '',
  };
}

export function recordToRow(record, columns) {
  return columns.map((c) => {
    const v = record[c];
    return v === undefined || v === null ? '' : v;
  });
}

export function rowToRecord(row, columns) {
  const record = {};
  columns.forEach((c, i) => { record[c] = row[i] ?? ''; });
  if (record.level === '' || Number(record.level) < 1) record.level = 1;   // rows written before levels existed
  for (const key of ['coins', 'correct', 'attempts', 'catches', 'x', 'z', 'level', 'xp', 'total_xp', 'chats',
    'login_day', 'login_streak', 'week_key', 'week_xp', 'cap_day', 'battle_coins', 'ghost_coins', 'lap_best', 'course_coins', 'eiken_coins', 'conv_coins', 'voice_minutes', 'study_ms', 'study_days', 'study_day', 'farm_coins']) {
    const n = Number(record[key]);
    record[key] = Number.isFinite(n) ? n : 0;
  }
  return record;
}

// ---- Roblox 連携（docs/ROBLOX_SYNC.md）-------------------------------------------
// Roblox 版が送ってくる学習の記録。**消さない**（指標は毎回ここから計算する）。
// `data_json` は Roblox が付けた中身そのまま（型は検査しない：新しい type が来ても落とさず貯める）。
// source ＝ どこで といたか（web / roblox）。あとから 足した 列なので、空の 古い 行は data_json の source と place_id で 決める。
export const ROBLOX_EVENT_COLUMNS = ['id', 'ts', 'type', 'world', 'place_id', 'username', 'user_id', 'class_code', 'data_json', 'received_at', 'source'];
// Web で動いたコイン（±）。Roblox が取りに来て `delivered_at` を書くまで「未配達」。
export const WALLET_ENTRY_COLUMNS = ['id', 'username', 'amount', 'reason', 'created_at', 'delivered_at'];
// Roblox 側の残高の最新値（username につき1行、新しいほうが勝つ）。
export const WALLET_SNAPSHOT_COLUMNS = ['username', 'balance', 'at'];
// 画面に出す指標の定義。**行を足すだけで保護者ページと先生ページに出る**。
export const METRIC_COLUMNS = ['key', 'label_ja', 'label_en', 'kind', 'event_type', 'expr_json', 'enabled', 'order', 'unit'];
// Roblox のアカウント名 ⇔ Web の子（クラス・名前）。空なら「同じ名前」とみなす。
export const ROBLOX_LINK_COLUMNS = ['username', 'class', 'name', 'note'];
