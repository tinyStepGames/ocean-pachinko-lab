"use strict";

(() => {
  const STORAGE_KEY = "pachinko-simulator-config-v1";
  const MIGRATION_KEY = "pachinko-realism-complete-v3";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const modeDisplay = document.getElementById("modeDisplay");
  const ballCountDisplay = document.getElementById("ballCountDisplay");
  const holdDisplay = document.getElementById("holdDisplay");
  const remainingDisplay = document.getElementById("remainingDisplay");
  const totalSpinDisplay = document.getElementById("totalSpinDisplay");
  const balanceDisplay = document.getElementById("balanceDisplay");

  const powerSlider = document.getElementById("powerSlider");
  const powerOutput = document.getElementById("powerOutput");
  const launchButton = document.getElementById("launchButton");
  const pushButton = document.getElementById("pushButton");

  const forceHitButton = document.getElementById("forceHitButton");
  const addBallsButton = document.getElementById("addBallsButton");
  const gameLog = document.getElementById("gameLog");

  const messageOverlay = document.getElementById("messageOverlay");
  const messageTitle = document.getElementById("messageTitle");
  const messageText = document.getElementById("messageText");

  const settingsDialog = document.getElementById("settingsDialog");
  const settingsForm = document.getElementById("settingsForm");

  const openSettingsButton =
    document.getElementById("openSettingsButton");

  const closeSettingsButton =
    document.getElementById("closeSettingsButton");

  const resetSettingsButton =
    document.getElementById("resetSettingsButton");

  const exportSettingsButton =
    document.getElementById("exportSettingsButton");

  const importSettingsInput =
    document.getElementById("importSettingsInput");

  const W = canvas.width;
  const H = canvas.height;

  const FALLBACK_CONFIG = {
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

    senBareEnabled: true,
    senBareReliability: 0.40,
    senBareHitCoverage: 0.80,

    showDebug: false
  };

  const BASE_CONFIG = {
    ...FALLBACK_CONFIG,
    ...(window.DEFAULT_CONFIG || {})
  };

  const ASSET_CONFIG = window.ASSETS || {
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

  /*
   * 大型液晶。
   * 左右へ玉の通り道を残します。
   */
  const LCD = {
    x: 118,
    y: 220,
    width: 484,
    height: 330
  };

  const START_GATE = {
    x: 360,
    y: 752,
    radius: 23
  };

  const WARP_GATE = {
    x: 94,
    y: 515,
    radius: 20
  };

  const SIDE_POCKETS = [
    {
      x: 112,
      y: 845,
      radius: 20,
      award: 3,
      label: "左入賞"
    },
    {
      x: 608,
      y: 845,
      radius: 20,
      award: 3,
      label: "右入賞"
    }
  ];

  const windmills = [
    {
      x: 145,
      y: 610,
      radius: 31,
      direction: 1
    },
    {
      x: 575,
      y: 610,
      radius: 31,
      direction: -1
    }
  ];

  const MODE_LABELS = {
    normal: "通常時",
    challenge: "SS RUSHチャレンジ",
    rush: "SS RUSH"
  };

  const PRESETS = {
    real: {
      normalDenominator: 199,
      challengeDenominator: 199,
      challengeSpins: 100,
      rushDenominator: 82,
      rushSpins: 130,
      launchInterval: 600,
      animationSpeed: 1,
      senBareEnabled: true,
      senBareReliability: 0.40,
      senBareHitCoverage: 0.80
    },

    easy: {
      normalDenominator: 20,
      challengeDenominator: 20,
      challengeSpins: 100,
      rushDenominator: 12,
      rushSpins: 130,
      launchInterval: 450,
      animationSpeed: 2,
      senBareEnabled: true,
      senBareReliability: 0.40,
      senBareHitCoverage: 0.80
    },

    debug: {
      normalDenominator: 3,
      challengeDenominator: 3,
      challengeSpins: 10,
      rushDenominator: 3,
      rushSpins: 20,
      launchInterval: 220,
      animationSpeed: 4,
      senBareEnabled: true,
      senBareReliability: 0.50,
      senBareHitCoverage: 1
    }
  };

  let config = loadConfig();

  /*
   * 旧版の180ミリ秒設定を、実機風の600ミリ秒へ移行します。
   */
  if (
    localStorage.getItem(MIGRATION_KEY) !== "yes" &&
    config.launchInterval === 180
  ) {
    config.launchInterval = 600;
    saveConfig();

    localStorage.setItem(
      MIGRATION_KEY,
      "yes"
    );
  }

  const state = {
    mode: "normal",

    balls: config.initialBalls,
    initialBalls: config.initialBalls,

    holds: [],
    currentSpin: null,
    displayedSymbols: [1, 2, 3],

    totalSpins: 0,
    remainingSpins: 0,

    physicalBalls: [],

    launchHeld: false,
    lastLaunchTime: 0,

    forceNextHit: false,
    busy: false,
    autoTimer: null,

    flash: 0,
    senBareFlash: 0,

    lastTimestamp: performance.now()
  };

  const images = {
    boardBackground: loadImage(
      ASSET_CONFIG.boardBackground
    ),

    boardFrame: loadImage(
      ASSET_CONFIG.boardFrame
    ),

    lcdFrame: loadImage(
      ASSET_CONFIG.lcdFrame
    ),

    symbols: (ASSET_CONFIG.symbols || []).map(
      loadImage
    )
  };

  /*
   * 外周、液晶脇、ステージ、ヘソ周辺の誘導板。
   */
  const guideSegments = [
    { x1: 61, y1: 1010, x2: 61, y2: 285 },
    { x1: 61, y1: 285, x2: 73, y2: 210 },
    { x1: 73, y1: 210, x2: 105, y2: 150 },
    { x1: 105, y1: 150, x2: 155, y2: 105 },
    { x1: 155, y1: 105, x2: 225, y2: 75 },
    { x1: 225, y1: 75, x2: 305, y2: 58 },
    { x1: 305, y1: 58, x2: 390, y2: 58 },

    { x1: 390, y1: 58, x2: 475, y2: 72 },
    { x1: 475, y1: 72, x2: 545, y2: 98 },
    { x1: 545, y1: 98, x2: 600, y2: 140 },
    { x1: 600, y1: 140, x2: 635, y2: 190 },
    { x1: 635, y1: 190, x2: 659, y2: 265 },
    { x1: 659, y1: 265, x2: 659, y2: 1010 },

    /*
     * 液晶左右の玉ルート
     */
    { x1: 105, y1: 245, x2: 105, y2: 500 },
    { x1: 615, y1: 245, x2: 615, y2: 500 },

    { x1: 105, y1: 500, x2: 135, y2: 565 },
    { x1: 615, y1: 500, x2: 585, y2: 565 },

    /*
     * 液晶下のステージ
     */
    { x1: 142, y1: 580, x2: 225, y2: 625 },
    { x1: 225, y1: 625, x2: 282, y2: 648 },
    { x1: 282, y1: 648, x2: 325, y2: 660 },

    { x1: 395, y1: 660, x2: 438, y2: 648 },
    { x1: 438, y1: 648, x2: 495, y2: 625 },
    { x1: 495, y1: 625, x2: 578, y2: 580 },

    /*
     * ステージ中央の谷
     */
    { x1: 325, y1: 660, x2: 360, y2: 668 },
    { x1: 360, y1: 668, x2: 395, y2: 660 },

    /*
     * ヘソへ寄せる誘導板
     */
    { x1: 280, y1: 700, x2: 330, y2: 735 },
    { x1: 440, y1: 700, x2: 390, y2: 735 },

    { x1: 315, y1: 772, x2: 345, y2: 790 },
    { x1: 405, y1: 772, x2: 375, y2: 790 },

    /*
     * 一般入賞口への誘導
     */
    { x1: 88, y1: 790, x2: 125, y2: 815 },
    { x1: 632, y1: 790, x2: 595, y2: 815 }
  ];

  const pegs = createPegs();

  class PachinkoBall {
    constructor(
      x,
      y,
      vx,
      vy,
      inLaunchLane = false,
      launchPower = 0.65
    ) {
      this.x = x;
      this.y = y;

      this.vx = vx;
      this.vy = vy;

      this.radius = 7;
      this.alive = true;
      this.age = 0;

      this.inLaunchLane = inLaunchLane;
      this.launchPower = launchPower;

      // 発射レール内での進行度（0～1）
      this.launchProgress = 0;

      this.usedWarp = false;
    }

    update(step) {
      this.age += step;

      /*
       * 右側の発射レールを上昇。
       */
      if (this.inLaunchLane) {
        /*
         * 発射中は通常の釘・外周レール衝突を行わず、
         * 発射レールに沿って盤面上部まで誘導する。
         *
         * これにより、右上の外周レールに挟まって
         * 玉がスタックする現象を防止する。
         */

        const power = Math.max(
          0.05,
          Math.min(1, Number(this.launchPower) || 0.65)
        );

        if (!Number.isFinite(this.launchProgress)) {
          this.launchProgress = 0;
        }

        // 強いほど少し速くレールを通過する
        this.launchProgress += 0.014 + power * 0.012;

        const progress = Math.min(1, this.launchProgress);

        if (progress < 0.76) {
          /*
           * 第1区間:
           * 右下から右上へ、発射レール内を直線的に上昇。
           */
          const t = progress / 0.76;
          const eased = 1 - Math.pow(1 - t, 2);

          this.x = 641 + Math.sin(t * Math.PI * 5) * 0.45;
          this.y = 990 + (225 - 990) * eased;
        } else {
          /*
           * 第2区間:
           * 右上からカーブし、外周レールより内側へ移動。
           *
           * 二次ベジェ曲線
           * P0 = 右側レール上端
           * P1 = 発射レールの頂点
           * P2 = 盤面内の安全な放出口
           */
          const t = (progress - 0.76) / 0.24;
          const u = 1 - t;

          const p0x = 641;
          const p0y = 225;

          const p1x = 654;
          const p1y = 112;

          const p2x = 570;
          const p2y = 165;

          this.x =
            u * u * p0x +
            2 * u * t * p1x +
            t * t * p2x;

          this.y =
            u * u * p0y +
            2 * u * t * p1y +
            t * t * p2y;
        }

        // レール通過中は速度による移動を停止
        this.vx = 0;
        this.vy = 0;

        if (progress >= 1) {
          /*
           * 盤面内へ放出。
           * 左方向へ進ませつつ、少しだけ下向きにする。
           * 上向きにすると外周へ再衝突しやすいため、
           * vyは正の値（下方向）を使用する。
           */
          this.inLaunchLane = false;
          this.launchProgress = 1;

          this.x = 570;
          this.y = 165;

          this.vx = -(3.2 + power * 3.6);
          this.vy = 0.45 + (1 - power) * 0.75;
        }

        /*
         * 重要:
         * 発射レール中および放出した瞬間は、
         * 後続の釘・レール衝突処理を実行しない。
         */
        return;
      }

      this.vy += config.gravity * step;

      this.x += this.vx * step;
      this.y += this.vy * step;

      this.vx *= Math.pow(0.999, step);

      collideCanvasWalls(this);
      collideLcd(this);

      for (const peg of pegs) {
        collideCircle(
          this,
          peg.x,
          peg.y,
          peg.radius
        );
      }

      for (const segment of guideSegments) {
        collideSegment(this, segment);
      }

      for (const windmill of windmills) {
        collideWindmill(this, windmill);
      }

      processWarpGate(this);

      if (processSidePockets(this)) {
        return;
      }

      /*
       * ヘソ入賞判定
       */
      const dx =
        this.x - START_GATE.x;

      const dy =
        this.y - START_GATE.y;

      const gateDistance =
        Math.hypot(dx, dy);

      if (
        gateDistance < START_GATE.radius &&
        this.vy > 0 &&
        state.mode === "normal"
      ) {
        this.alive = false;

        /*
         * ヘソ賞球の簡易再現。
         */
        state.balls += 1;

        registerStartEntry();
        return;
      }

      /*
       * 画面下部のアウト穴。
       */
      if (
        this.y > H + 50 ||
        this.x < -50 ||
        this.x > W + 50 ||
        this.age > 1800
      ) {
        this.alive = false;
      }
    }

    draw() {
      const gradient =
        ctx.createRadialGradient(
          this.x - 2,
          this.y - 3,
          1,
          this.x,
          this.y,
          this.radius
        );

      gradient.addColorStop(0, "#ffffff");
      gradient.addColorStop(0.35, "#dce7f3");
      gradient.addColorStop(1, "#657282");

      ctx.beginPath();

      ctx.arc(
        this.x,
        this.y,
        this.radius,
        0,
        Math.PI * 2
      );

      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.strokeStyle =
        "rgba(255,255,255,0.72)";

      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function clamp(value, minimum, maximum) {
    return Math.min(
      maximum,
      Math.max(minimum, value)
    );
  }

  function randomInteger(minimum, maximum) {
    return Math.floor(
      Math.random() *
      (maximum - minimum + 1)
    ) + minimum;
  }

  function loadConfig() {
    try {
      const savedText =
        localStorage.getItem(STORAGE_KEY);

      if (savedText) {
        const saved =
          JSON.parse(savedText);

        return sanitizeConfig({
          ...BASE_CONFIG,
          ...saved
        });
      }
    }
    catch (error) {
      console.warn(
        "設定の読み込みに失敗しました。",
        error
      );
    }

    return sanitizeConfig({
      ...BASE_CONFIG
    });
  }

  function sanitizeConfig(source) {
    const output = {
      ...BASE_CONFIG
    };

    const integerKeys = [
      "normalDenominator",
      "challengeDenominator",
      "challengeSpins",
      "rushDenominator",
      "rushSpins",
      "payout2R",
      "payout8R",
      "initialBalls",
      "maxHold",
      "launchInterval"
    ];

    const decimalKeys = [
      "right2RRate",
      "awakeningRate",
      "gravity",
      "restitution",
      "animationSpeed",
      "senBareReliability",
      "senBareHitCoverage"
    ];

    for (const key of integerKeys) {
      const value =
        Number.parseInt(source[key], 10);

      if (Number.isFinite(value)) {
        output[key] = value;
      }
    }

    for (const key of decimalKeys) {
      const value =
        Number.parseFloat(source[key]);

      if (Number.isFinite(value)) {
        output[key] = value;
      }
    }

    output.normalDenominator = clamp(
      output.normalDenominator,
      1,
      99999
    );

    output.challengeDenominator = clamp(
      output.challengeDenominator,
      1,
      99999
    );

    output.challengeSpins = clamp(
      output.challengeSpins,
      1,
      10000
    );

    output.rushDenominator = clamp(
      output.rushDenominator,
      1,
      99999
    );

    output.rushSpins = clamp(
      output.rushSpins,
      1,
      10000
    );

    output.payout2R = clamp(
      output.payout2R,
      0,
      999999
    );

    output.payout8R = clamp(
      output.payout8R,
      0,
      999999
    );

    output.initialBalls = clamp(
      output.initialBalls,
      0,
      9999999
    );

    output.maxHold = clamp(
      output.maxHold,
      1,
      20
    );

    output.launchInterval = clamp(
      output.launchInterval,
      50,
      2000
    );

    output.right2RRate = clamp(
      output.right2RRate,
      0,
      1
    );

    output.awakeningRate = clamp(
      output.awakeningRate,
      0,
      1
    );

    if (
      output.right2RRate +
      output.awakeningRate >
      1
    ) {
      output.awakeningRate =
        1 - output.right2RRate;
    }

    output.gravity = clamp(
      output.gravity,
      0.01,
      2
    );

    output.restitution = clamp(
      output.restitution,
      0.1,
      1
    );

    output.animationSpeed = clamp(
      output.animationSpeed,
      0.25,
      10
    );

    output.senBareReliability = clamp(
      output.senBareReliability,
      0.01,
      1
    );

    output.senBareHitCoverage = clamp(
      output.senBareHitCoverage,
      0,
      1
    );

    output.senBareEnabled =
      Boolean(source.senBareEnabled);

    output.showDebug =
      Boolean(source.showDebug);

    return output;
  }

  function saveConfig() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(config)
    );
  }

  function loadImage(path) {
    const image = new Image();

    if (path) {
      image.src = path;
    }

    return image;
  }

  function imageAvailable(image) {
    return Boolean(
      image &&
      image.complete &&
      image.naturalWidth > 0
    );
  }

  function lottery(denominator) {
    if (state.forceNextHit) {
      state.forceNextHit = false;
      return true;
    }

    return Math.random() <
      1 / denominator;
  }

  function createPegs() {
    const result = [];

    function addPeg(x, y, radius = 5) {
      result.push({
        x,
        y,
        radius
      });
    }

    /*
     * 天井の円弧に沿った釘。
     */
    const topArcPegs = [
      [105, 205],
      [125, 158],
      [165, 120],
      [215, 94],
      [275, 78],
      [335, 72],
      [395, 73],
      [455, 82],
      [515, 102],
      [560, 130],
      [598, 170],
      [622, 215]
    ];

    for (const [x, y] of topArcPegs) {
      addPeg(x, y, 6);
    }

    /*
     * 液晶左側の釘。
     */
    const leftSidePegs = [
      [88, 270],
      [104, 315],
      [91, 360],
      [108, 405],
      [92, 450],
      [112, 490],
      [82, 545],
      [118, 560]
    ];

    const rightSidePegs =
      leftSidePegs.map(
        ([x, y]) => [720 - x, y]
      );

    for (const [x, y] of leftSidePegs) {
      addPeg(x, y);
    }

    for (const [x, y] of rightSidePegs) {
      addPeg(x, y);
    }

    /*
     * 液晶下の屋根釘。
     */
    const roofPegs = [
      [150, 570],
      [185, 588],
      [220, 603],
      [258, 618],
      [300, 628],
      [335, 634],
      [385, 634],
      [420, 628],
      [462, 618],
      [500, 603],
      [535, 588],
      [570, 570]
    ];

    for (const [x, y] of roofPegs) {
      addPeg(x, y);
    }

    /*
     * 下部の釘。
     * 均一格子ではなく、複数の抜け道を作ります。
     */
    const lowerRows = [
      {
        y: 680,
        xs: [
          105, 165, 225, 275,
          445, 495, 555, 615
        ]
      },
      {
        y: 720,
        xs: [
          125, 190, 248, 302,
          418, 472, 530, 595
        ]
      },
      {
        y: 760,
        xs: [
          92, 150, 210, 270,
          450, 510, 570, 628
        ]
      },
      {
        y: 800,
        xs: [
          130, 185, 245, 300,
          420, 475, 535, 590
        ]
      },
      {
        y: 840,
        xs: [
          82, 165, 225, 285,
          435, 495, 555, 638
        ]
      },
      {
        y: 880,
        xs: [
          135, 195, 255, 315,
          405, 465, 525, 585
        ]
      },
      {
        y: 920,
        xs: [
          95, 155, 218, 278,
          342, 378, 442, 505,
          565, 625
        ]
      },
      {
        y: 960,
        xs: [
          125, 185, 245, 305,
          360, 415, 475, 535,
          595
        ]
      }
    ];

    for (const row of lowerRows) {
      for (const x of row.xs) {
        const nearStart =
          Math.hypot(
            x - START_GATE.x,
            row.y - START_GATE.y
          ) < 52;

        const nearSidePocket =
          SIDE_POCKETS.some(
            pocket =>
              Math.hypot(
                x - pocket.x,
                row.y - pocket.y
              ) < 42
          );

        if (
          !nearStart &&
          !nearSidePocket
        ) {
          addPeg(x, row.y);
        }
      }
    }

    /*
     * ヘソへ寄せる命釘風の配置。
     */
    const startPegs = [
      [320, 700],
      [400, 700],
      [332, 720],
      [388, 720],
      [338, 740],
      [382, 740],
      [333, 770],
      [387, 770],
      [320, 798],
      [400, 798]
    ];

    for (const [x, y] of startPegs) {
      addPeg(x, y);
    }

    /*
     * 一般入賞口周辺。
     */
    const pocketPegs = [
      [76, 800],
      [96, 815],
      [128, 815],
      [148, 800],

      [572, 800],
      [592, 815],
      [624, 815],
      [644, 800]
    ];

    for (const [x, y] of pocketPegs) {
      addPeg(x, y);
    }

    return result;
  }

  function collideCanvasWalls(ball) {
    const left =
      58 + ball.radius;

    const right =
      662 - ball.radius;

    const top =
      55 + ball.radius;

    if (ball.x < left) {
      ball.x = left;

      ball.vx =
        Math.abs(ball.vx) *
        config.restitution;
    }

    if (ball.x > right) {
      ball.x = right;

      ball.vx =
        -Math.abs(ball.vx) *
        config.restitution;
    }

    if (ball.y < top) {
      ball.y = top;

      ball.vy =
        Math.abs(ball.vy) *
        config.restitution;
    }
  }

  function collideCircle(
    ball,
    x,
    y,
    radius
  ) {
    const dx = ball.x - x;
    const dy = ball.y - y;

    const minimumDistance =
      ball.radius + radius;

    const distanceSquared =
      dx * dx + dy * dy;

    if (
      distanceSquared === 0 ||
      distanceSquared >=
      minimumDistance * minimumDistance
    ) {
      return false;
    }

    const distance =
      Math.sqrt(distanceSquared);

    const nx =
      dx / distance;

    const ny =
      dy / distance;

    const overlap =
      minimumDistance - distance;

    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const velocityAlongNormal =
      ball.vx * nx +
      ball.vy * ny;

    if (velocityAlongNormal < 0) {
      const impulse =
        -(1 + config.restitution) *
        velocityAlongNormal;

      ball.vx += impulse * nx;
      ball.vy += impulse * ny;

      ball.vx +=
        (Math.random() - 0.5) * 0.14;
    }

    return true;
  }

  function collideSegment(ball, segment) {
    const abx =
      segment.x2 - segment.x1;

    const aby =
      segment.y2 - segment.y1;

    const apx =
      ball.x - segment.x1;

    const apy =
      ball.y - segment.y1;

    const lengthSquared =
      abx * abx +
      aby * aby;

    if (lengthSquared === 0) {
      return false;
    }

    const t = clamp(
      (
        apx * abx +
        apy * aby
      ) / lengthSquared,
      0,
      1
    );

    const closestX =
      segment.x1 + abx * t;

    const closestY =
      segment.y1 + aby * t;

    return collideCircle(
      ball,
      closestX,
      closestY,
      3
    );
  }

  function collideLcd(ball) {
    const margin = ball.radius;

    const left =
      LCD.x - margin;

    const right =
      LCD.x + LCD.width + margin;

    const top =
      LCD.y - margin;

    const bottom =
      LCD.y + LCD.height + margin;

    if (
      ball.x <= left ||
      ball.x >= right ||
      ball.y <= top ||
      ball.y >= bottom
    ) {
      return;
    }

    const distances = [
      {
        side: "left",
        value: Math.abs(ball.x - left)
      },
      {
        side: "right",
        value: Math.abs(right - ball.x)
      },
      {
        side: "top",
        value: Math.abs(ball.y - top)
      },
      {
        side: "bottom",
        value: Math.abs(bottom - ball.y)
      }
    ];

    distances.sort(
      (a, b) => a.value - b.value
    );

    switch (distances[0].side) {
      case "left":
        ball.x = left;

        ball.vx =
          -Math.abs(ball.vx) *
          config.restitution;
        break;

      case "right":
        ball.x = right;

        ball.vx =
          Math.abs(ball.vx) *
          config.restitution;
        break;

      case "top":
        ball.y = top;

        ball.vy =
          -Math.abs(ball.vy) *
          config.restitution;
        break;

      case "bottom":
        ball.y = bottom;

        ball.vy =
          Math.abs(ball.vy) *
          config.restitution;
        break;
    }
  }

  function collideWindmill(ball, windmill) {
    const time =
      performance.now() / 650;

    const baseAngle =
      time * windmill.direction;

    let contacted = false;

    for (
      let index = 0;
      index < 4;
      index += 1
    ) {
      const angle =
        baseAngle +
        index * Math.PI / 2;

      const segment = {
        x1: windmill.x,
        y1: windmill.y,

        x2:
          windmill.x +
          Math.cos(angle) *
          windmill.radius,

        y2:
          windmill.y +
          Math.sin(angle) *
          windmill.radius
      };

      if (collideSegment(ball, segment)) {
        contacted = true;
      }
    }

    collideCircle(
      ball,
      windmill.x,
      windmill.y,
      8
    );

    /*
     * 風車が回転しているような横方向の力を加えます。
     */
    if (contacted) {
      ball.vx +=
        windmill.direction * 0.12;

      ball.vy -= 0.04;
    }
  }

  function processWarpGate(ball) {
    if (ball.usedWarp) {
      return;
    }

    const distance =
      Math.hypot(
        ball.x - WARP_GATE.x,
        ball.y - WARP_GATE.y
      );

    if (
      distance >= WARP_GATE.radius ||
      ball.vy <= 0
    ) {
      return;
    }

    ball.usedWarp = true;

    /*
     * 液晶下ステージへ移動。
     */
    ball.x = 265;
    ball.y = 625;

    ball.vx =
      1.1 +
      Math.random() * 1.3;

    ball.vy =
      -0.8 +
      Math.random() * 0.6;

    state.flash = 0.5;

    log("ワープ入口からステージへ移動");
  }

  function processSidePockets(ball) {
    for (const pocket of SIDE_POCKETS) {
      const distance =
        Math.hypot(
          ball.x - pocket.x,
          ball.y - pocket.y
        );

      if (
        distance <
        pocket.radius + 2 &&
        ball.vy > 0
      ) {
        ball.alive = false;

        state.balls +=
          pocket.award;

        log(
          `${pocket.label}：` +
          `${pocket.award}個払い出し`
        );

        return true;
      }
    }

    return false;
  }

  function launchBall(timestamp) {
    if (
      !state.launchHeld ||
      state.mode !== "normal"
    ) {
      return;
    }

    if (state.balls <= 0) {
      state.launchHeld = false;

      log("持ち玉がありません。");
      return;
    }

    if (
      timestamp - state.lastLaunchTime <
      config.launchInterval
    ) {
      return;
    }

    state.lastLaunchTime = timestamp;
    state.balls -= 1;

    const power =
      Number(powerSlider.value) / 100;

    state.physicalBalls.push(
      new PachinkoBall(
        641,
        990,
        0,
        0,
        true,
        power
      )
    );

    if (
      state.physicalBalls.length > 120
    ) {
      state.physicalBalls.shift();
    }
  }

  function shouldTriggerSenBare(
    hit,
    denominator
  ) {
    if (!config.senBareEnabled) {
      return false;
    }

    const hitProbability =
      1 / denominator;

    const reliability =
      config.senBareReliability;

    const hitCoverage =
      config.senBareHitCoverage;

    if (hit) {
      return Math.random() <
        hitCoverage;
    }

    const numerator =
      hitProbability *
      hitCoverage *
      (1 - reliability);

    const denominatorPart =
      reliability *
      (1 - hitProbability);

    if (denominatorPart <= 0) {
      return false;
    }

    const missNoticeProbability = clamp(
      numerator / denominatorPart,
      0,
      1
    );

    return Math.random() <
      missNoticeProbability;
  }

  function determineHoldType(
    hit,
    notice
  ) {
    if (hit && notice) {
      const roll = Math.random();

      if (roll < 0.12) {
        return "rainbow";
      }

      if (roll < 0.42) {
        return "enterprise";
      }

      return "red";
    }

    if (notice) {
      return "red";
    }

    if (hit) {
      return Math.random() < 0.45
        ? "cube"
        : "normal";
    }

    const roll = Math.random();

    if (roll < 0.025) {
      return "cube";
    }

    if (roll < 0.08) {
      return "blue";
    }

    return "normal";
  }

  function activateSenBare() {
    state.senBareFlash = 1;

    pushButton.classList.add(
      "sen-bare-active"
    );

    pushButton.textContent =
      "CHANCE";

    log(
      `先バレ発生：信頼度約` +
      `${Math.round(
        config.senBareReliability * 100
      )}％`
    );

    setTimeout(() => {
      pushButton.classList.remove(
        "sen-bare-active"
      );

      pushButton.textContent =
        "PUSH";
    }, Math.max(
      900,
      2200 / config.animationSpeed
    ));
  }

  function registerStartEntry() {
    if (state.mode !== "normal") {
      return;
    }

    if (
      state.holds.length >=
      config.maxHold
    ) {
      log(
        "保留が満杯のため、抽選されませんでした。"
      );

      return;
    }

    const hit =
      lottery(config.normalDenominator);

    const notice =
      shouldTriggerSenBare(
        hit,
        config.normalDenominator
      );

    const holdType =
      determineHoldType(
        hit,
        notice
      );

    state.holds.push({
      hit,
      notice,
      holdType,
      source: "normal"
    });

    state.flash = 1;

    if (notice) {
      activateSenBare();
    }

    log(
      `スタート入賞：保留` +
      `${state.holds.length}`
    );

    startNextNormalSpin();
  }

  function startNextNormalSpin() {
    if (
      state.mode !== "normal" ||
      state.currentSpin ||
      state.busy ||
      state.holds.length === 0
    ) {
      return;
    }

    const item =
      state.holds.shift();

    beginSpin(
      item.hit,
      "normal",
      item.notice,
      item.holdType
    );
  }

  function determineSpinKind(
    hit,
    notice,
    source
  ) {
    if (source !== "normal") {
      return hit
        ? "rush-hit"
        : "rush-normal";
    }

    if (hit && notice) {
      return "spsp";
    }

    if (hit) {
      return Math.random() < 0.65
        ? "spsp"
        : "reach";
    }

    if (notice) {
      return Math.random() < 0.55
        ? "spsp"
        : "reach";
    }

    const roll = Math.random();

    if (roll < 0.03) {
      return "reach";
    }

    if (roll < 0.11) {
      return "next";
    }

    return "normal";
  }

  function getSpinDuration(spinKind) {
    const durationTable = {
      normal: 1400,
      next: 2600,
      reach: 4300,
      spsp: 6800,
      "rush-normal": 850,
      "rush-hit": 2300
    };

    return Math.max(
      220,
      durationTable[spinKind] /
      config.animationSpeed
    );
  }

  function beginSpin(
    hit,
    source,
    notice = false,
    holdType = "normal"
  ) {
    state.totalSpins += 1;

    const spinKind =
      determineSpinKind(
        hit,
        notice,
        source
      );

    const duration =
      getSpinDuration(spinKind);

    state.currentSpin = {
      hit,
      source,
      notice,
      holdType,
      spinKind,

      startTime:
        performance.now(),

      duration,

      finalSymbols:
        makeFinalSymbols(hit)
    };

    if (spinKind === "spsp") {
      log(
        "期待度の高い変動が開始しました。"
      );
    }
    else if (spinKind === "reach") {
      log(
        "リーチ変動が開始しました。"
      );
    }
  }

  function makeFinalSymbols(hit) {
    if (hit) {
      return [7, 7, 7];
    }

    const symbols = [
      randomInteger(1, 7),
      randomInteger(1, 7),
      randomInteger(1, 7)
    ];

    if (
      symbols[0] === symbols[1] &&
      symbols[1] === symbols[2]
    ) {
      symbols[2] =
        symbols[2] === 7
          ? 6
          : symbols[2] + 1;
    }

    return symbols;
  }

  function completeSpin() {
    if (!state.currentSpin) {
      return;
    }

    const completed =
      state.currentSpin;

    state.displayedSymbols =
      completed.finalSymbols;

    state.currentSpin = null;

    if (completed.hit) {
      state.flash = 1;
    }

    resolveSpin(
      completed.source,
      completed.hit
    );
  }

  function resolveSpin(source, hit) {
    if (source === "normal") {
      if (hit) {
        log("通常時大当たり！");
        awardNormalJackpot();
      }
      else {
        startNextNormalSpin();
      }

      return;
    }

    if (source === "challenge") {
      if (hit) {
        log(
          "SS RUSHチャレンジ成功！"
        );

        awardRightJackpot(() => {
          enterRush();
        });
      }
      else if (state.remainingSpins > 0) {
        scheduleAutomaticSpin();
      }
      else {
        exitToNormal(
          "チャレンジ終了"
        );
      }

      return;
    }

    if (source === "rush") {
      if (hit) {
        log("SS RUSH大当たり！");

        awardRightJackpot(() => {
          state.remainingSpins =
            config.rushSpins;

          scheduleAutomaticSpin();
        });
      }
      else if (state.remainingSpins > 0) {
        scheduleAutomaticSpin();
      }
      else {
        exitToNormal(
          "SS RUSH終了"
        );
      }
    }
  }

  function awardNormalJackpot() {
    state.busy = true;

    state.balls +=
      config.payout2R;

    showMessage(
      "BONUS",
      `2R・約${config.payout2R.toLocaleString()}個`
    );

    setTimeout(() => {
      hideMessage();
      enterChallenge();
    }, bonusDelay());
  }

  function awardRightJackpot(afterBonus) {
    state.busy = true;

    const roll = Math.random();

    if (roll < config.awakeningRate) {
      const payout =
        determineAwakeningPayout();

      state.balls += payout;

      showMessage(
        "覚醒BONUS",
        `約${payout.toLocaleString()}個獲得`
      );

      log(
        `覚醒BONUS：` +
        `約${payout.toLocaleString()}個`
      );

      setTimeout(() => {
        hideMessage();
        state.busy = false;
        afterBonus();
      }, bonusDelay() * 1.4);

      return;
    }

    if (
      roll <
      config.awakeningRate +
      config.right2RRate
    ) {
      state.balls +=
        config.payout2R;

      showMessage(
        "BONUS",
        `2R・約${config.payout2R.toLocaleString()}個`
      );

      setTimeout(() => {
        hideMessage();
        state.busy = false;
        afterBonus();
      }, bonusDelay());

      return;
    }

    state.balls +=
      config.payout8R;

    showMessage(
      "HYPER BONUS",
      `8R・約${config.payout8R.toLocaleString()}個`
    );

    setTimeout(() => {
      hideMessage();
      state.busy = false;
      afterBonus();
    }, bonusDelay());
  }

  function determineAwakeningPayout() {
    const roll = Math.random();

    if (roll < 0.008) {
      return 2000;
    }

    if (roll < 0.080) {
      return 3000;
    }

    if (roll < 0.320) {
      return 4000;
    }

    if (roll < 0.675) {
      return 5000;
    }

    return 6000 +
      randomInteger(0, 4) *
      config.payout8R;
  }

  function enterChallenge() {
    clearAutomaticTimer();

    state.mode = "challenge";
    state.remainingSpins =
      config.challengeSpins;

    state.busy = false;

    showTemporaryMessage(
      "SS RUSHチャレンジ",
      `${config.challengeSpins}回転で大当たりを目指します`
    );

    log(
      `SS RUSHチャレンジ開始：` +
      `${config.challengeSpins}回`
    );

    scheduleAutomaticSpin(900);
  }

  function enterRush() {
    clearAutomaticTimer();

    state.mode = "rush";
    state.remainingSpins =
      config.rushSpins;

    state.busy = false;

    showTemporaryMessage(
      "SS RUSH",
      `ST ${config.rushSpins}回転`
    );

    log(
      `SS RUSH突入：` +
      `ST ${config.rushSpins}回`
    );

    scheduleAutomaticSpin(900);
  }

  function scheduleAutomaticSpin(
    delay = null
  ) {
    clearAutomaticTimer();

    if (
      state.mode === "normal" ||
      state.currentSpin ||
      state.busy
    ) {
      return;
    }

    if (state.remainingSpins <= 0) {
      exitToNormal(
        state.mode === "rush"
          ? "SS RUSH終了"
          : "チャレンジ終了"
      );

      return;
    }

    const actualDelay =
      delay ??
      Math.max(
        100,
        330 / config.animationSpeed
      );

    state.autoTimer =
      setTimeout(() => {
        state.autoTimer = null;

        if (
          state.mode === "normal" ||
          state.currentSpin ||
          state.busy
        ) {
          return;
        }

        const denominator =
          state.mode === "challenge"
            ? config.challengeDenominator
            : config.rushDenominator;

        const source =
          state.mode;

        state.remainingSpins -= 1;

        beginSpin(
          lottery(denominator),
          source
        );
      }, actualDelay);
  }

  function exitToNormal(reason) {
    clearAutomaticTimer();

    state.mode = "normal";
    state.remainingSpins = 0;
    state.busy = false;
    state.currentSpin = null;

    showTemporaryMessage(
      reason,
      "通常時へ戻ります"
    );

    log(reason);

    setTimeout(() => {
      startNextNormalSpin();
    }, 500);
  }

  function clearAutomaticTimer() {
    if (state.autoTimer !== null) {
      clearTimeout(state.autoTimer);
      state.autoTimer = null;
    }
  }

  function bonusDelay() {
    return Math.max(
      450,
      1800 / config.animationSpeed
    );
  }

  function showMessage(title, text) {
    messageTitle.textContent = title;
    messageText.textContent = text;

    messageOverlay.classList.remove(
      "hidden"
    );
  }

  function hideMessage() {
    messageOverlay.classList.add(
      "hidden"
    );
  }

  function showTemporaryMessage(
    title,
    text
  ) {
    showMessage(title, text);

    setTimeout(() => {
      hideMessage();
    }, Math.max(
      600,
      1500 / config.animationSpeed
    ));
  }

  function log(text) {
    const row =
      document.createElement("div");

    const time =
      new Date().toLocaleTimeString(
        "ja-JP"
      );

    row.textContent =
      `${time}　${text}`;

    gameLog.prepend(row);

    while (
      gameLog.children.length > 60
    ) {
      gameLog.lastElementChild.remove();
    }
  }

  function update(timestamp) {
    const elapsed =
      timestamp - state.lastTimestamp;

    state.lastTimestamp = timestamp;

    const step = clamp(
      elapsed / 16.6667,
      0.2,
      2.5
    );

    launchBall(timestamp);

    for (
      const ball of state.physicalBalls
    ) {
      ball.update(step);
    }

    state.physicalBalls =
      state.physicalBalls.filter(
        ball => ball.alive
      );

    if (state.currentSpin) {
      const progress =
        (
          timestamp -
          state.currentSpin.startTime
        ) /
        state.currentSpin.duration;

      if (progress >= 1) {
        completeSpin();
      }
    }

    state.flash = Math.max(
      0,
      state.flash - 0.025 * step
    );

    state.senBareFlash = Math.max(
      0,
      state.senBareFlash -
      0.012 * step
    );
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    drawBoardBackground();
    drawBoardDecorations();
    drawSenBareFlash();

    drawLcd();
    drawSpinEffect();

    drawPegs();
    drawStageDecoration();

    drawWindmills();
    drawWarpGate();
    drawSidePockets();

    drawStartGate();
    drawHoldTray();

    for (
      const ball of state.physicalBalls
    ) {
      ball.draw();
    }

    drawLaunchChannel();
    drawFrame();
    drawDebug();
  }

  function drawBoardBackground() {
    if (
      imageAvailable(
        images.boardBackground
      )
    ) {
      ctx.drawImage(
        images.boardBackground,
        0,
        0,
        W,
        H
      );

      return;
    }

    const gradient =
      ctx.createLinearGradient(
        0,
        0,
        0,
        H
      );

    gradient.addColorStop(
      0,
      "#152754"
    );

    gradient.addColorStop(
      0.45,
      "#17224b"
    );

    gradient.addColorStop(
      1,
      "#080d20"
    );

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle =
      "rgba(73,224,255,0.07)";

    for (
      let index = 0;
      index < 18;
      index += 1
    ) {
      ctx.beginPath();

      ctx.arc(
        60 + index * 40,
        100 + (index % 3) * 35,
        90,
        0,
        Math.PI * 2
      );

      ctx.fill();
    }
  }

  function drawBoardDecorations() {
    ctx.save();

    const playfieldGradient =
      ctx.createRadialGradient(
        360,
        500,
        100,
        360,
        520,
        500
      );

    playfieldGradient.addColorStop(
      0,
      "rgba(18,49,96,0.72)"
    );

    playfieldGradient.addColorStop(
      0.72,
      "rgba(9,25,58,0.88)"
    );

    playfieldGradient.addColorStop(
      1,
      "rgba(1,8,25,0.97)"
    );

    ctx.beginPath();
    ctx.moveTo(360, 48);

    ctx.bezierCurveTo(
      540,
      48,
      658,
      145,
      661,
      310
    );

    ctx.lineTo(661, 960);

    ctx.bezierCurveTo(
      620,
      1020,
      100,
      1020,
      59,
      960
    );

    ctx.lineTo(59, 310);

    ctx.bezierCurveTo(
      62,
      145,
      180,
      48,
      360,
      48
    );

    ctx.closePath();

    ctx.fillStyle =
      playfieldGradient;

    ctx.fill();

    ctx.strokeStyle =
      "rgba(190,231,255,0.82)";

    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.strokeStyle =
      "rgba(255,211,78,0.48)";

    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(360, 62);

    ctx.bezierCurveTo(
      525,
      62,
      642,
      155,
      645,
      305
    );

    ctx.lineTo(645, 950);
    ctx.stroke();

    /*
     * 左右の装飾板。
     */
    drawSideDecoration(false);
    drawSideDecoration(true);

    /*
     * 海面風ライン。
     */
    ctx.strokeStyle =
      "rgba(62,218,255,0.16)";

    ctx.lineWidth = 2;

    for (
      let line = 0;
      line < 4;
      line += 1
    ) {
      ctx.beginPath();

      for (
        let x = 75;
        x <= 645;
        x += 12
      ) {
        const y =
          885 +
          line * 27 +
          Math.sin(
            x * 0.025 + line
          ) * 8;

        if (x === 75) {
          ctx.moveTo(x, y);
        }
        else {
          ctx.lineTo(x, y);
        }
      }

      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSideDecoration(mirrored) {
    ctx.save();

    if (mirrored) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }

    const gradient =
      ctx.createLinearGradient(
        60,
        300,
        150,
        760
      );

    gradient.addColorStop(
      0,
      "rgba(0,201,255,0.28)"
    );

    gradient.addColorStop(
      1,
      "rgba(31,65,142,0.08)"
    );

    ctx.fillStyle = gradient;

    ctx.beginPath();

    ctx.moveTo(65, 315);
    ctx.lineTo(110, 270);
    ctx.lineTo(135, 555);
    ctx.lineTo(90, 700);
    ctx.lineTo(65, 650);

    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawSenBareFlash() {
    if (state.senBareFlash <= 0) {
      return;
    }

    ctx.save();

    const alpha =
      state.senBareFlash * 0.34;

    const gradient =
      ctx.createRadialGradient(
        W / 2,
        H / 2,
        80,
        W / 2,
        H / 2,
        520
      );

    gradient.addColorStop(
      0,
      `rgba(255,40,70,${alpha * 0.35})`
    );

    gradient.addColorStop(
      0.68,
      `rgba(255,15,45,${alpha})`
    );

    gradient.addColorStop(
      1,
      "rgba(255,0,30,0)"
    );

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle =
      `rgba(255,70,90,${state.senBareFlash})`;

    ctx.lineWidth = 18;

    ctx.strokeRect(
      22,
      22,
      W - 44,
      H - 44
    );

    ctx.restore();
  }

  function drawLcd() {
    ctx.save();

    ctx.fillStyle = "#02050c";

    ctx.fillRect(
      LCD.x,
      LCD.y,
      LCD.width,
      LCD.height
    );

    const lcdGradient =
      ctx.createLinearGradient(
        LCD.x,
        LCD.y,
        LCD.x,
        LCD.y + LCD.height
      );

    lcdGradient.addColorStop(
      0,
      "#183b76"
    );

    lcdGradient.addColorStop(
      0.6,
      "#071329"
    );

    lcdGradient.addColorStop(
      1,
      "#020611"
    );

    ctx.fillStyle = lcdGradient;

    ctx.fillRect(
      LCD.x + 8,
      LCD.y + 8,
      LCD.width - 16,
      LCD.height - 16
    );

    if (state.flash > 0) {
      ctx.fillStyle =
        `rgba(255,235,120,${state.flash * 0.6})`;

      ctx.fillRect(
        LCD.x + 8,
        LCD.y + 8,
        LCD.width - 16,
        LCD.height - 16
      );
    }

    const symbols =
      getDisplayedSymbols();

    const cellWidth = 136;
    const cellHeight = 165;
    const gap = 13;

    const totalWidth =
      cellWidth * 3 +
      gap * 2;

    const startX =
      LCD.x +
      (LCD.width - totalWidth) / 2;

    const symbolY =
      LCD.y + 82;

    for (
      let index = 0;
      index < 3;
      index += 1
    ) {
      drawSymbol(
        symbols[index],
        startX +
        index * (cellWidth + gap),
        symbolY,
        cellWidth,
        cellHeight
      );
    }

    ctx.fillStyle = "#bfeaff";
    ctx.textAlign = "center";
    ctx.font = "700 19px sans-serif";

    const lcdText =
      state.currentSpin
        ? "変動中"
        : MODE_LABELS[state.mode];

    ctx.fillText(
      lcdText,
      LCD.x + LCD.width / 2,
      LCD.y + 42
    );

    if (
      imageAvailable(images.lcdFrame)
    ) {
      ctx.drawImage(
        images.lcdFrame,
        LCD.x - 18,
        LCD.y - 18,
        LCD.width + 36,
        LCD.height + 36
      );
    }
    else {
      ctx.strokeStyle = "#6bdfff";
      ctx.lineWidth = 8;

      ctx.strokeRect(
        LCD.x - 5,
        LCD.y - 5,
        LCD.width + 10,
        LCD.height + 10
      );

      ctx.strokeStyle = "#ffcf57";
      ctx.lineWidth = 2;

      ctx.strokeRect(
        LCD.x + 5,
        LCD.y + 5,
        LCD.width - 10,
        LCD.height - 10
      );
    }

    ctx.restore();
  }

  function getDisplayedSymbols() {
    if (!state.currentSpin) {
      return state.displayedSymbols;
    }

    const elapsed =
      performance.now() -
      state.currentSpin.startTime;

    const progress =
      elapsed /
      state.currentSpin.duration;

    if (progress > 0.84) {
      return state.currentSpin
        .finalSymbols;
    }

    return [
      randomInteger(1, 7),
      randomInteger(1, 7),
      randomInteger(1, 7)
    ];
  }

  function drawSymbol(
    symbolNumber,
    x,
    y,
    width,
    height
  ) {
    const image =
      images.symbols[
        symbolNumber - 1
      ];

    ctx.save();

    ctx.fillStyle =
      "rgba(0,0,0,0.62)";

    ctx.fillRect(
      x,
      y,
      width,
      height
    );

    if (imageAvailable(image)) {
      ctx.drawImage(
        image,
        x,
        y,
        width,
        height
      );
    }
    else {
      const colors = [
        "#57d9ff",
        "#69ffbd",
        "#ff86c8",
        "#bc8bff",
        "#ff965a",
        "#fff078",
        "#ff405f"
      ];

      ctx.fillStyle =
        colors[symbolNumber - 1];

      ctx.font =
        "900 94px sans-serif";

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.shadowColor =
        colors[symbolNumber - 1];

      ctx.shadowBlur = 18;

      ctx.fillText(
        String(symbolNumber),
        x + width / 2,
        y + height / 2
      );
    }

    ctx.strokeStyle =
      symbolNumber === 7
        ? "#ffe36c"
        : "#6ccfff";

    ctx.lineWidth = 3;

    ctx.strokeRect(
      x,
      y,
      width,
      height
    );

    ctx.restore();
  }

  function drawSpinEffect() {
    if (!state.currentSpin) {
      return;
    }

    const spin =
      state.currentSpin;

    const progress = clamp(
      (
        performance.now() -
        spin.startTime
      ) / spin.duration,
      0,
      1
    );

    let effectText = "";
    let effectColor = "#68dcff";

    if (spin.spinKind === "next") {
      if (
        progress > 0.28 &&
        progress < 0.72
      ) {
        effectText = "NEXT";
        effectColor = "#ff4f71";
      }
    }

    if (spin.spinKind === "reach") {
      if (
        progress > 0.32 &&
        progress < 0.58
      ) {
        effectText = "NEXT";
        effectColor = "#ff546f";
      }
      else if (progress >= 0.58) {
        effectText = "REACH";
        effectColor = "#ffcf5b";
      }
    }

    if (spin.spinKind === "spsp") {
      if (
        progress > 0.18 &&
        progress < 0.38
      ) {
        effectText = "NEXT";
        effectColor = "#ff4f70";
      }
      else if (
        progress >= 0.38 &&
        progress < 0.64
      ) {
        effectText = "海戦チャージ";
        effectColor = "#ffcf5d";
      }
      else if (progress >= 0.64) {
        effectText = spin.hit
          ? "大海戦 SPSP"
          : "SPSP REACH";

        effectColor = spin.hit
          ? "#fff083"
          : "#ff6b80";
      }
    }

    if (
      spin.source !== "normal" &&
      spin.hit &&
      progress > 0.55
    ) {
      effectText = "CHANCE";
      effectColor = "#fff27c";
    }

    if (!effectText) {
      return;
    }

    ctx.save();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.font =
      effectText.length > 8
        ? "900 38px sans-serif"
        : "900 58px sans-serif";

    ctx.shadowColor = effectColor;
    ctx.shadowBlur = 24;

    ctx.lineWidth = 8;
    ctx.strokeStyle =
      "rgba(0,0,0,0.85)";

    const x =
      LCD.x + LCD.width / 2;

    const y =
      LCD.y + LCD.height - 40;

    ctx.strokeText(
      effectText,
      x,
      y
    );

    ctx.fillStyle = effectColor;

    ctx.fillText(
      effectText,
      x,
      y
    );

    ctx.restore();
  }

  function drawPegs() {
    ctx.save();

    for (const peg of pegs) {
      const gradient =
        ctx.createRadialGradient(
          peg.x - 2,
          peg.y - 2,
          1,
          peg.x,
          peg.y,
          peg.radius + 2
        );

      gradient.addColorStop(
        0,
        "#ffffff"
      );

      gradient.addColorStop(
        0.5,
        "#b4c5d6"
      );

      gradient.addColorStop(
        1,
        "#455464"
      );

      ctx.beginPath();

      ctx.arc(
        peg.x,
        peg.y,
        peg.radius,
        0,
        Math.PI * 2
      );

      ctx.fillStyle = gradient;
      ctx.fill();
    }

    ctx.strokeStyle = "#bdcddd";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";

    for (
      const segment of guideSegments
    ) {
      ctx.beginPath();

      ctx.moveTo(
        segment.x1,
        segment.y1
      );

      ctx.lineTo(
        segment.x2,
        segment.y2
      );

      ctx.stroke();
    }

    ctx.restore();
  }

  function drawStageDecoration() {
    ctx.save();

    ctx.fillStyle =
      "rgba(20,175,235,0.15)";

    ctx.beginPath();

    ctx.moveTo(145, 578);
    ctx.lineTo(225, 625);
    ctx.lineTo(300, 660);
    ctx.lineTo(360, 671);
    ctx.lineTo(420, 660);
    ctx.lineTo(495, 625);
    ctx.lineTo(575, 578);
    ctx.lineTo(545, 650);
    ctx.lineTo(445, 700);
    ctx.lineTo(275, 700);
    ctx.lineTo(175, 650);

    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle =
      "rgba(95,225,255,0.58)";

    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle =
      "rgba(217,250,255,0.85)";

    ctx.font = "700 11px sans-serif";
    ctx.textAlign = "center";

    ctx.fillText(
      "OCEAN STAGE",
      360,
      692
    );

    ctx.restore();
  }

  function drawWindmills() {
    const time =
      performance.now() / 650;

    ctx.save();

    for (const windmill of windmills) {
      const baseAngle =
        time * windmill.direction;

      ctx.strokeStyle =
        "rgba(171,234,255,0.95)";

      ctx.lineWidth = 7;
      ctx.lineCap = "round";

      ctx.shadowColor = "#5adfff";
      ctx.shadowBlur = 8;

      for (
        let index = 0;
        index < 4;
        index += 1
      ) {
        const angle =
          baseAngle +
          index * Math.PI / 2;

        ctx.beginPath();

        ctx.moveTo(
          windmill.x,
          windmill.y
        );

        ctx.lineTo(
          windmill.x +
          Math.cos(angle) *
          windmill.radius,

          windmill.y +
          Math.sin(angle) *
          windmill.radius
        );

        ctx.stroke();
      }

      ctx.beginPath();

      ctx.arc(
        windmill.x,
        windmill.y,
        9,
        0,
        Math.PI * 2
      );

      ctx.fillStyle = "#ffcf55";
      ctx.fill();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawWarpGate() {
    ctx.save();

    const pulse =
      0.65 +
      Math.sin(
        performance.now() / 180
      ) * 0.18;

    ctx.beginPath();

    ctx.arc(
      WARP_GATE.x,
      WARP_GATE.y,
      WARP_GATE.radius,
      0,
      Math.PI * 2
    );

    ctx.fillStyle =
      `rgba(117,72,255,${pulse * 0.45})`;

    ctx.fill();

    ctx.strokeStyle =
      `rgba(181,148,255,${pulse})`;

    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
      "WARP",
      WARP_GATE.x,
      WARP_GATE.y
    );

    ctx.restore();
  }

  function drawSidePockets() {
    ctx.save();

    for (
      const pocket of SIDE_POCKETS
    ) {
      const gradient =
        ctx.createRadialGradient(
          pocket.x,
          pocket.y - 5,
          2,
          pocket.x,
          pocket.y,
          pocket.radius
        );

      gradient.addColorStop(
        0,
        "#fff7ab"
      );

      gradient.addColorStop(
        0.45,
        "#ffb83e"
      );

      gradient.addColorStop(
        1,
        "#752400"
      );

      ctx.beginPath();

      ctx.arc(
        pocket.x,
        pocket.y,
        pocket.radius,
        0,
        Math.PI * 2
      );

      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.strokeStyle = "#fff1a6";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = "#1a0900";
      ctx.font = "900 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillText(
        `+${pocket.award}`,
        pocket.x,
        pocket.y + 1
      );
    }

    ctx.restore();
  }

  function drawStartGate() {
    ctx.save();

    ctx.beginPath();

    ctx.arc(
      START_GATE.x,
      START_GATE.y,
      START_GATE.radius,
      0,
      Math.PI * 2
    );

    ctx.fillStyle =
      "rgba(22,240,255,0.2)";

    ctx.fill();

    ctx.strokeStyle = "#69edff";
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = "#eaffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 11px sans-serif";

    ctx.fillText(
      "START",
      START_GATE.x,
      START_GATE.y
    );

    ctx.restore();
  }

  function getHoldColor(hold) {
    switch (hold.holdType) {
      case "blue":
        return "#5fcfff";

      case "cube":
        return "#9c72ff";

      case "red":
        return "#ff3559";

      case "enterprise":
        return "#ffd85a";

      case "rainbow":
        return `hsl(${
          Date.now() / 7 % 360
        },90%,65%)`;

      default:
        return "#5ee9ff";
    }
  }

  function drawHoldTray() {
    const trayY =
      LCD.y + LCD.height + 20;

    const iconRadius = 12;
    const spacing = 37;

    const visibleMaximum =
      Math.min(config.maxHold, 8);

    const totalWidth =
      (visibleMaximum - 1) *
      spacing;

    const startX =
      LCD.x +
      LCD.width / 2 -
      totalWidth / 2;

    ctx.save();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 10px sans-serif";

    for (
      let index = 0;
      index < visibleMaximum;
      index += 1
    ) {
      const x =
        startX + index * spacing;

      const hold =
        state.holds[index];

      ctx.beginPath();

      ctx.arc(
        x,
        trayY,
        iconRadius,
        0,
        Math.PI * 2
      );

      if (hold) {
        const color =
          getHoldColor(hold);

        ctx.fillStyle = color;
        ctx.shadowColor = color;

        ctx.shadowBlur =
          hold.notice ? 20 : 8;

        ctx.fill();

        ctx.fillStyle = "#07101b";

        ctx.fillText(
          hold.holdType === "enterprise"
            ? "E"
            : String(index + 1),
          x,
          trayY + 1
        );
      }
      else {
        ctx.fillStyle =
          "rgba(100,180,220,0.13)";

        ctx.fill();

        ctx.strokeStyle =
          "rgba(120,220,255,0.45)";

        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawLaunchChannel() {
    ctx.save();

    ctx.strokeStyle =
      "rgba(190,238,255,0.78)";

    ctx.lineWidth = 4;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(626, 1015);
    ctx.lineTo(626, 205);

    ctx.bezierCurveTo(
      618,
      145,
      575,
      102,
      510,
      78
    );

    ctx.stroke();

    ctx.strokeStyle =
      "rgba(87,188,255,0.5)";

    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(660, 1015);
    ctx.lineTo(660, 260);

    ctx.bezierCurveTo(
      655,
      165,
      595,
      92,
      505,
      62
    );

    ctx.stroke();

    const gradient =
      ctx.createRadialGradient(
        641,
        995,
        2,
        641,
        995,
        22
      );

    gradient.addColorStop(
      0,
      "#ffffff"
    );

    gradient.addColorStop(
      0.35,
      "#64ddff"
    );

    gradient.addColorStop(
      1,
      "#102c66"
    );

    ctx.beginPath();

    ctx.arc(
      641,
      995,
      18,
      0,
      Math.PI * 2
    );

    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.strokeStyle = "#cbf5ff";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
      "発射",
      641,
      995
    );

    ctx.restore();
  }

  function drawFrame() {
    if (
      imageAvailable(images.boardFrame)
    ) {
      ctx.drawImage(
        images.boardFrame,
        0,
        0,
        W,
        H
      );

      return;
    }

    ctx.save();

    ctx.strokeStyle = "#60d9ff";
    ctx.lineWidth = 14;

    ctx.strokeRect(
      12,
      12,
      W - 24,
      H - 24
    );

    ctx.strokeStyle = "#ffcf56";
    ctx.lineWidth = 3;

    ctx.strokeRect(
      25,
      25,
      W - 50,
      H - 50
    );

    ctx.restore();
  }

  function drawDebug() {
    if (!config.showDebug) {
      return;
    }

    ctx.save();

    ctx.fillStyle =
      "rgba(0,0,0,0.76)";

    ctx.fillRect(
      15,
      15,
      330,
      137
    );

    ctx.fillStyle = "#8fffd8";
    ctx.font = "14px monospace";
    ctx.textAlign = "left";

    const currentResult =
      state.currentSpin
        ? state.currentSpin.hit
          ? "HIT"
          : "MISS"
        : "NONE";

    const lines = [
      `MODE: ${state.mode}`,
      `BALLS: ${state.physicalBalls.length}`,
      `SPIN: ${currentResult}`,
      `FORCE: ${state.forceNextHit}`,
      `NORMAL: 1/${config.normalDenominator}`,
      `INTERVAL: ${config.launchInterval}ms`
    ];

    lines.forEach(
      (line, index) => {
        ctx.fillText(
          line,
          25,
          38 + index * 20
        );
      }
    );

    ctx.restore();
  }

  function updateUi() {
    modeDisplay.textContent =
      MODE_LABELS[state.mode];

    ballCountDisplay.textContent =
      state.balls.toLocaleString();

    holdDisplay.textContent =
      `${state.holds.length} / ` +
      `${config.maxHold}`;

    remainingDisplay.textContent =
      state.mode === "normal"
        ? "―"
        : state.remainingSpins
          .toLocaleString();

    totalSpinDisplay.textContent =
      state.totalSpins
        .toLocaleString();

    const balance =
      state.balls -
      state.initialBalls;

    balanceDisplay.textContent =
      balance > 0
        ? `+${balance.toLocaleString()}`
        : balance.toLocaleString();

    balanceDisplay.style.color =
      balance >= 0
        ? "#7effbb"
        : "#ff7d96";
  }

  function loop(timestamp) {
    update(timestamp);
    draw();
    updateUi();

    requestAnimationFrame(loop);
  }

  function setLaunchHeld(held) {
    state.launchHeld = held;

    launchButton.textContent = held
      ? "発射中…"
      : "押している間 発射";
  }

  function fillSettingsForm() {
    for (
      const [key, value]
      of Object.entries(config)
    ) {
      const input =
        settingsForm.elements
          .namedItem(key);

      if (!input) {
        continue;
      }

      if (input.type === "checkbox") {
        input.checked =
          Boolean(value);
      }
      else {
        input.value = value;
      }
    }
  }

  function readSettingsForm() {
    const values = {};

    for (
      const key of Object.keys(
        BASE_CONFIG
      )
    ) {
      const input =
        settingsForm.elements
          .namedItem(key);

      if (!input) {
        values[key] = config[key];
        continue;
      }

      if (input.type === "checkbox") {
        values[key] = input.checked;
      }
      else {
        values[key] = input.value;
      }
    }

    return sanitizeConfig({
      ...config,
      ...values
    });
  }

  function applyPreset(name) {
    const preset =
      PRESETS[name];

    if (!preset) {
      return;
    }

    config = sanitizeConfig({
      ...config,
      ...preset
    });

    fillSettingsForm();
  }

  powerSlider.addEventListener(
    "input",
    () => {
      powerOutput.textContent =
        `${powerSlider.value}%`;
    }
  );

  launchButton.addEventListener(
    "pointerdown",
    event => {
      event.preventDefault();

      try {
        launchButton.setPointerCapture(
          event.pointerId
        );
      }
      catch {
        /*
         * Pointer Capture非対応時は無視。
         */
      }

      setLaunchHeld(true);
    }
  );

  launchButton.addEventListener(
    "pointerup",
    () => {
      setLaunchHeld(false);
    }
  );

  launchButton.addEventListener(
    "pointercancel",
    () => {
      setLaunchHeld(false);
    }
  );

  launchButton.addEventListener(
    "pointerleave",
    event => {
      if (event.buttons === 0) {
        setLaunchHeld(false);
      }
    }
  );

  window.addEventListener(
    "pointerup",
    () => {
      setLaunchHeld(false);
    }
  );

  pushButton.addEventListener(
    "click",
    () => {
      if (!state.currentSpin) {
        log(
          "PUSH：現在は変動していません。"
        );

        return;
      }

      state.currentSpin.startTime =
        performance.now() -
        state.currentSpin.duration;

      log(
        "PUSH：演出を早送りしました。"
      );
    }
  );

  forceHitButton.addEventListener(
    "click",
    () => {
      state.forceNextHit = true;

      log(
        "次回抽選を大当たりに設定しました。"
      );
    }
  );

  addBallsButton.addEventListener(
    "click",
    () => {
      state.balls += 1000;

      log(
        "持ち玉を1000個追加しました。"
      );
    }
  );

  openSettingsButton.addEventListener(
    "click",
    () => {
      fillSettingsForm();

      if (
        typeof settingsDialog.showModal ===
        "function"
      ) {
        settingsDialog.showModal();
      }
      else {
        settingsDialog.setAttribute(
          "open",
          ""
        );
      }
    }
  );

  closeSettingsButton.addEventListener(
    "click",
    () => {
      settingsDialog.close();
    }
  );

  settingsForm.addEventListener(
    "submit",
    event => {
      event.preventDefault();

      config =
        readSettingsForm();

      saveConfig();

      settingsDialog.close();

      log(
        "設定を保存しました。"
      );
    }
  );

  settingsForm.addEventListener(
    "click",
    event => {
      const presetName =
        event.target.dataset.preset;

      if (presetName) {
        applyPreset(presetName);
      }
    }
  );

  resetSettingsButton.addEventListener(
    "click",
    () => {
      config = sanitizeConfig({
        ...BASE_CONFIG
      });

      fillSettingsForm();
    }
  );

  exportSettingsButton.addEventListener(
    "click",
    () => {
      const exportConfig =
        readSettingsForm();

      const json =
        JSON.stringify(
          exportConfig,
          null,
          2
        );

      const blob =
        new Blob(
          [json],
          {
            type: "application/json"
          }
        );

      const url =
        URL.createObjectURL(blob);

      const anchor =
        document.createElement("a");

      anchor.href = url;
      anchor.download =
        "pachinko-settings.json";

      anchor.click();

      URL.revokeObjectURL(url);
    }
  );

  importSettingsInput.addEventListener(
    "change",
    async event => {
      const file =
        event.target.files?.[0];

      if (!file) {
        return;
      }

      try {
        const text =
          await file.text();

        const imported =
          JSON.parse(text);

        config = sanitizeConfig({
          ...config,
          ...imported
        });

        fillSettingsForm();

        log(
          "JSON設定を読み込みました。"
        );
      }
      catch (error) {
        alert(
          "設定ファイルを読み込めませんでした。"
        );

        console.error(error);
      }
      finally {
        event.target.value = "";
      }
    }
  );

  log("ゲームを開始しました。");

  fillSettingsForm();
  updateUi();

  requestAnimationFrame(loop);
})();
