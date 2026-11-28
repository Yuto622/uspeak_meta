// U-Speak Island conversation quests. Shared with the multiplayer server, which judges answers from this file.
// 1 ターン ＝ あいての ことば（say / ja）＋ ただしい へんじ（answer）＋ 意味が ちがう へんじ（wrong・2〜3 こ）。
// **まちがいは「文法は 正しいが、この 場面では 意味が ちがう」文**（ちがう 質問への 答え・ちがう 品／数／時間／場所・はんたいの 意味）。
// こわれた 英語や ばらばらの 単語は 入れない（えらぶ 理由が「英語らしさ」に なって しまう）。
// `{name}` は 子どもの なまえ（部屋の 名前・ページは ネットの 名前）。accept は マイクで 言った ときに 通す 言いかえ。
// ならべる 順は 部屋が 毎回 まぜる（`lesson:ask`）。ここでの 順（answer が 先）は 判定の ための もとの 順。
const S=(say,ja,answer,wrong,accept=[])=>({say,ja,answer,wrong,accept});
const A=(en,ja)=>({en,ja});
export const WILLOW_LESSONS=[
{name:'Emma',title:'はじめてのごあいさつ',place:'Village square',icon:'01',x:1,z:4,color:0xd9a25d,steps:[
 S('Hi there! What’s your name?','こんにちは！ おなまえは？',A('My name is {name}.','わたしの なまえは {name} です。'),
  [A('I’m ten years old.','わたしは 10さい です。'),A('I’m from Japan.','わたしは にほんから きました。'),A('I like apples.','わたしは りんごが すき です。')],
  ['I’m {name}.','I am {name}.','My name’s {name}.']),
 S('Nice to meet you, {name}! How are you?','はじめまして、{name}！ げんき？',A('I’m fine, thank you.','げんき です、ありがとう。'),
  [A('I’m at the park.','わたしは こうえんに います。'),A('It’s sunny today.','きょうは はれ です。'),A('I have two cats.','ねこを 2ひき かって います。')],
  ['Fine, thank you.','I’m good, thank you.','I’m fine, thanks.','I’m fine.']),
 S('Welcome to U-Speak Island!','U-Speak島へ ようこそ！',A('Thank you! I’m happy to be here.','ありがとう！ ここに こられて うれしい です。'),
  [A('You’re welcome. See you!','どういたしまして。 またね！'),A('Goodbye! I’m going home.','さようなら！ いえに かえります。'),A('No, thank you. I’m busy.','いいえ、けっこう です。 いそがしい です。')],
  ['Thank you! Happy to be here.','Thank you. I’m happy to be here.','Thanks! I’m happy to be here.'])]},
{name:'Oliver',title:'パン屋さんでお買いもの',place:'Sunny Bakery',icon:'02',x:-12,z:0,color:0xd6d9c0,steps:[
 S('Good morning, {name}! What would you like?','おはよう、{name}！ なにに しますか？',A('I’d like a croissant, please.','クロワッサンを ひとつ ください。'),
  [A('I like croissants.','わたしは クロワッサンが すき です。'),A('I’m from Japan.','わたしは にほんから きました。'),A('Good night!','おやすみなさい！')],
  ['A croissant, please.','I would like a croissant, please.','One croissant, please.']),
 S('Of course! Anything to drink?','もちろん！ のみものは いかが？',A('Orange juice, please.','オレンジジュースを ください。'),
  [A('Two pencils, please.','えんぴつを 2ほん ください。'),A('I’m ten years old.','わたしは 10さい です。'),A('It’s very hot today.','きょうは とても あつい です。')],
  ['I’d like orange juice, please.','An orange juice, please.','Orange juice.']),
 S('That’s five coins, please.','5コイン です。',A('Here you are.','はい、どうぞ。'),
  [A('It’s five o’clock.','5じ です。'),A('I have five brothers.','わたしには きょうだいが 5にん います。'),A('See you at five.','5じに またね。')],
  ['Here you are. Thank you.','Here you go.','Here you are, thank you.'])]},
{name:'Luna',title:'港までの道を聞こう',place:'Bluewater Harbor',icon:'03',x:12,z:10,color:0x649fb0,steps:[
 S('Hello, {name}! Are you looking for the harbor?','こんにちは、{name}！ みなとを さがして いるの？',A('Yes. How do I get there?','はい。 どうやって いけば いい ですか？'),
  [A('No, I’m not hungry.','いいえ、おなかは すいて いません。'),A('Yes. I like the bakery.','はい。 パンやさんが すき です。'),A('It’s on Sunday.','にちようび です。')],
  ['Yes. How can I get there?','Yes, how do I get there?','How do I get there?']),
 S('Go straight and turn right at the bridge.','まっすぐ いって、はしで みぎに まがってね。',A('OK. Go straight and turn right.','わかった。 まっすぐ いって みぎ ですね。'),
  [A('OK. Go straight and turn left.','わかった。 まっすぐ いって ひだり ですね。'),A('OK. Turn right at the bakery.','わかった。 パンやさんで みぎ ですね。'),A('OK. Go back to the park.','わかった。 こうえんに もどり ますね。')],
  ['Go straight and turn right.','OK, go straight and turn right at the bridge.','Straight and turn right. OK.']),
 S('The boat leaves at five.','ふねは 5じに でるよ。',A('At five o’clock? Thank you!','5じ ですね？ ありがとう！'),
  [A('At nine o’clock? Thank you!','9じ ですね？ ありがとう！'),A('Five coins? Thank you!','5コイン ですね？ ありがとう！'),A('Five boats? Thank you!','ふねが 5そう ですね？ ありがとう！')],
  ['At five? Thank you!','Five o’clock? Thank you!','At five o’clock. Thank you.'])]},
{name:'Finn',title:'森で見つけた新しい友だち',place:'Whispering Forest',icon:'04',x:5,z:-13,color:0x788b53,steps:[
 S('What do you like to do, {name}?','{name}は なにを するのが すき？',A('I like exploring!','たんけんするのが すき です！'),
  [A('I’m in the forest.','わたしは もりに います。'),A('Yes, I do.','はい、そうです。'),A('It’s my bag.','それは わたしの かばん です。')],
  ['I like to explore!','I like exploring.']),
 S('Look! There’s a little fox by the tree.','みて！ きの そばに ちいさな キツネが いるよ。',A('Wow! It’s so cute!','わあ！ とても かわいい！'),
  [A('Wow! It’s a little dog!','わあ！ ちいさな いぬ だね！'),A('Yes, it’s in the river.','うん、かわの なかに いるね。'),A('Yes, it’s my lunch.','うん、それは わたしの おひるごはん です。')],
  ['It’s so cute!','Wow, it is so cute!','Wow! So cute!']),
 S('Shall we explore together?','いっしょに たんけん しようか？',A('That sounds great! Let’s go!','いいね！ いこう！'),
  [A('Yes, it’s a fox.','うん、それは キツネ だね。'),A('Here you are.','はい、どうぞ。'),A('No, it’s not mine.','いいえ、それは わたしの じゃ ないよ。')],
  ['That sounds great!','Sounds great! Let’s go!','Yes, let’s go!'])]}];
// 島の クエスト（4 つ）の ほかの 会話。id は 名前で よぶ（`lesson:cafe:0`）。テーマパークの カフェ Sweet Cloud。
export const INDOOR_TALKS={
cafe:{name:'Mia',title:'カフェで ちゅうもん',place:'Sweet Cloud',icon:'☕',steps:[
 S('Welcome to Sweet Cloud, {name}! We have cake and tea. What would you like?','Sweet Cloud へ ようこそ、{name}！ ケーキと こうちゃが あるよ。 なにに する？',A('I’d like a piece of cake, please.','ケーキを ひとつ ください。'),
  [A('I’d like a hamburger, please.','ハンバーガーを ください。'),A('I like cake.','わたしは ケーキが すき です。'),A('I have a cat.','わたしは ねこを かって います。')],
  ['A piece of cake, please.','Cake, please.','I would like a piece of cake, please.','I’d like some cake, please.']),
 S('Sure! Would you like something to drink?','いいよ！ なにか のむ？',A('Yes. A cup of tea, please.','はい。 こうちゃを 1ぱい ください。'),
  [A('Yes. A piece of bread, please.','はい。 パンを ひとつ ください。'),A('Yes. A pair of shoes, please.','はい。 くつを 1そく ください。'),A('It’s three o’clock.','3じ です。')],
  ['A cup of tea, please.','Yes, tea, please.','Tea, please.','Yes. Some tea, please.']),
 S('That’s six coins. Thank you!','6コイン です。 ありがとう！',A('Here you are. Thank you!','はい、どうぞ。 ありがとう！'),
  [A('It’s six o’clock.','6じ です。'),A('I’m six years old.','わたしは 6さい です。'),A('Six cats, please.','ねこを 6ぴき ください。')],
  ['Here you are.','Here you go. Thank you!','Here you are, thanks!'])]}};
// lesson:<id>:<step> の id。数字は 島の クエスト、名前は INDOOR_TALKS。
export function lessonOf(id){const s=String(id??'');if(/^\d{1,2}$/.test(s))return WILLOW_LESSONS[+s]||null;return Object.prototype.hasOwnProperty.call(INDOOR_TALKS,s)?INDOOR_TALKS[s]:null}
// 子どもの なまえ。部屋と ページが 同じ きまりで そろえる。かっこ・山かっこ・制御文字は 入れない（{name} の 入れかわりと HTML の ため）。
// 画面に 出すときは それでも かならず esc する。
export const NAME_FALLBACK='Ken';
export function cleanName(name){const s=String(name??'').normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>{}`\\]/g,'').replace(/\s+/g,' ').trim().slice(0,16).trim();return s||NAME_FALLBACK}
// `{name}` を なまえに。String.replace は `$&` などを とくべつに よむので split/join で（なまえが `$&` でも こわれない）。
export const fillName=(text,name)=>String(text??'').split('{name}').join(cleanName(name));
// もとの 順の えらぶ もの（0 が ただしい へんじ）。
export const stepOptions=(step,name)=>[step.answer,...step.wrong].map(o=>({en:fillName(o.en,name),ja:fillName(o.ja,name)}));
// ならべる 順（並べた 位置 → もとの 番号）。
export function shuffleOrder(n,random=Math.random){const o=Array.from({length:n},(_,i)=>i);for(let i=n-1;i>0;i--){const j=Math.floor(random()*(i+1));[o[i],o[j]]=[o[j],o[i]]}return o}
// データの 検査（部屋の 起動・テストが 使う）。まちがいは 答えと ちがう・おわりに . ! ? の ある 文・大文字で はじまる・訳が ある。
const flat=s=>String(s).toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9' {}]+/g,' ').replace(/\s+/g,' ').trim();
export function checkLessons(list=[...WILLOW_LESSONS.map((l,i)=>[String(i),l]),...Object.entries(INDOOR_TALKS)]){
 const bad=[];
 for(const [id,l] of list){if(!l?.name||!Array.isArray(l.steps)||!l.steps.length){bad.push(`${id}: no steps`);continue}
  l.steps.forEach((s,i)=>{const at=`${id}:${i}`;
   if(!s?.say||!s?.ja)bad.push(`${at}: prompt or ja missing`);
   if(!s?.answer?.en||!s?.answer?.ja)bad.push(`${at}: answer or ja missing`);
   if(!Array.isArray(s?.wrong)||s.wrong.length<2||s.wrong.length>3){bad.push(`${at}: needs 2-3 distractors`);return}
   const seen=new Set([flat(s.answer.en)]);
   for(const w of s.wrong){if(!w?.en||!w?.ja){bad.push(`${at}: distractor or ja missing`);continue}
    if(!/^[A-Z]/.test(w.en)||!/[.!?]$/.test(w.en))bad.push(`${at}: "${w.en}" is not a complete sentence`);
    if(seen.has(flat(w.en)))bad.push(`${at}: "${w.en}" repeats another option`);seen.add(flat(w.en))}
   if(!/^[A-Z{]/.test(s.answer.en)||!/[.!?]$/.test(s.answer.en))bad.push(`${at}: answer is not a complete sentence`);
   for(const a of s.accept||[])if(s.wrong.some(w=>flat(w.en)===flat(a)))bad.push(`${at}: accept "${a}" is also a distractor`);
  })}
 return bad}
