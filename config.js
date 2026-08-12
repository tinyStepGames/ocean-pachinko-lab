"use strict";

/*
 * ここは初期設定です。
 * ゲーム内の設定画面で変更した値は、ブラウザへ自動保存されます。
 */
window.DEFAULT_CONFIG = {
  normalDenominator: 199,
  challengeDenominator: 199,
  challengeSpins: 100,

  rushDenominator: 82,
  rushSpins: 130,

  payout2R: 300,
  payout8R: 1200,

  right2RRate: 0.30,
  awakeningRate: 0.13,

  initialBalls: 2500,
  maxHold: 4,

  launchInterval: 600,
  gravity: 0.24,
  restitution: 0.72,

  animationSpeed: 1,

  /*
   * 実機風の先バレ機能
   * 赤発光時の信頼度は約40％になるよう計算します。
   */
  senBareEnabled: true,
  senBareReliability: 0.40,
  senBareHitCoverage: 0.80,

  showDebug: false
};

/*
 * 同名のファイルをassetsフォルダに入れると、自動的に使用されます。
 * ファイルがない場合は、Canvas上の仮画像で表示します。
 */
window.ASSETS = {
  boardBackground: "assets/board/background.png",
  boardFrame: "assets/board/frame.png",
  lcdFrame: "assets/board/lcd-frame.png",

  symbols: [
    "assets/symbols/symbol-1.png",
    "assets/symbols/symbol-2.png",
    "assets/symbols/symbol-3.png",
    "assets/symbols/symbol-4.png",
    "assets/symbols/symbol-5.png",
    "assets/symbols/symbol-6.png",
    "assets/symbols/symbol-7.png"
  ]
};
