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
    /*
     * V4.1 LCD SLOPED ROOF
     *
     * 液晶上辺を平らな壁にせず、
     * 玉を左右のルートへ流す傾斜屋根にします。
     */
    { x1: 108, y1: 304, x2: 170, y2: 278 },
    { x1: 170, y1: 278, x2: 235, y2: 250 },
    { x1: 235, y1: 250, x2: 300, y2: 224 },
    { x1: 300, y1: 224, x2: 360, y2: 205 },

    { x1: 360, y1: 205, x2: 420, y2: 224 },
    { x1: 420, y1: 224, x2: 485, y2: 250 },
    { x1: 485, y1: 250, x2: 550, y2: 278 },
    { x1: 550, y1: 278, x2: 612, y2: 304 },

    /*
     * 遊技領域の左右。
     * 発射レールは別状態で処理します。
     */
    { x1: 58, y1: 270, x2: 58, y2: 1005 },
    { x1: 662, y1: 270, x2: 662, y2: 1005 },

    /*
     * 液晶左右の鎧部分。
     */
    { x1: 108, y1: 245, x2: 108, y2: 490 },
    { x1: 612, y1: 245, x2: 612, y2: 490 },

    { x1: 108, y1: 490, x2: 132, y2: 552 },
    { x1: 612, y1: 490, x2: 588, y2: 552 },

    /*
     * 液晶下部のステージ。
     */
    { x1: 138, y1: 570, x2: 205, y2: 605 },
    { x1: 205, y1: 605, x2: 270, y2: 628 },
    { x1: 270, y1: 628, x2: 322, y2: 640 },
    { x1: 322, y1: 640, x2: 360, y2: 649 },

    { x1: 360, y1: 649, x2: 398, y2: 640 },
    { x1: 398, y1: 640, x2: 450, y2: 628 },
    { x1: 450, y1: 628, x2: 515, y2: 605 },
    { x1: 515, y1: 605, x2: 582, y2: 570 },

    /*
     * 左右のこぼし経路。
     */
    { x1: 115, y1: 650, x2: 165, y2: 680 },
    { x1: 165, y1: 680, x2: 220, y2: 694 },

    { x1: 605, y1: 650, x2: 555, y2: 680 },
    { x1: 555, y1: 680, x2: 500, y2: 694 },

    /*
     * 道釘部分。
     */
    { x1: 215, y1: 700, x2: 285, y2: 725 },
    { x1: 285, y1: 725, x2: 330, y2: 742 },

    { x1: 505, y1: 704, x2: 438, y2: 728 },
    { x1: 438, y1: 728, x2: 390, y2: 744 },

    /*
     * ヘソ直前のジャンプ釘風誘導。
     */
    { x1: 300, y1: 770, x2: 337, y2: 784 },
    { x1: 420, y1: 770, x2: 383, y2: 784 },

    /*
     * 一般入賞口付近。
     */
    { x1: 75, y1: 805, x2: 105, y2: 825 },
    { x1: 645, y1: 805, x2: 615, y2: 825 }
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

      this.launchPower = launchPower;
      this.launchProgress = 0;

      /*
       * rail:
       *   発射レール内
       *
       * release:
       *   発射口から盤面へ移動中
       *
       * playfield:
       *   通常の物理演算
       */
      this.launchState =
        inLaunchLane ? "rail" : "playfield";

      this.releaseFrames = 0;
      this.usedWarp = false;

      /*
       * 詰まり検出用。
       */
      this.stuckX = x;
      this.stuckY = y;
      this.stuckFrames = 0;
    }

    update(step) {
      this.age += step;

      const power = clamp(
        Number(this.launchPower) || 0.65,
        0.05,
        1
      );

      /*
       * 左下から左側発射レールを上昇。
       * この間は通常の衝突判定を行いません。
       */
      if (this.launchState === "rail") {
        /*
         * 発射レール上の経路を複数の点で定義します。
         *
         * 曲線パラメーターを途中で切り替える方式ではなく、
         * 各点の間を実際の距離に基づいて移動するため、
         * レール途中で急加速しません。
         */
        const railPoints = [
          { x: 78, y: 995 },
          { x: 78, y: 900 },
          { x: 78, y: 800 },
          { x: 78, y: 700 },
          { x: 78, y: 600 },
          { x: 78, y: 500 },
          { x: 78, y: 400 },
          { x: 79, y: 315 },
          { x: 82, y: 260 },
          { x: 91, y: 220 },
          { x: 108, y: 184 },
          { x: 132, y: 174 }
        ];

        /*
         * 強度で速度を変化させます。
         * 65%の場合は約10px/フレームです。
         */
        const railSpeed =
          7.5 + power * 3.8;

        this.launchProgress +=
          railSpeed * step;

        let remainingDistance =
          this.launchProgress;

        let reachedEnd = false;
        let currentX =
          railPoints[0].x;

        let currentY =
          railPoints[0].y;

        /*
         * 進行距離が、どの線分上にあるか調べます。
         */
        for (
          let pointIndex = 0;
          pointIndex < railPoints.length - 1;
          pointIndex += 1
        ) {
          const startPoint =
            railPoints[pointIndex];

          const endPoint =
            railPoints[pointIndex + 1];

          const segmentX =
            endPoint.x - startPoint.x;

          const segmentY =
            endPoint.y - startPoint.y;

          const segmentLength =
            Math.hypot(
              segmentX,
              segmentY
            );

          if (remainingDistance <= segmentLength) {
            const segmentProgress =
              segmentLength > 0
                ? remainingDistance / segmentLength
                : 0;

            currentX =
              startPoint.x +
              segmentX * segmentProgress;

            currentY =
              startPoint.y +
              segmentY * segmentProgress;

            break;
          }

          remainingDistance -=
            segmentLength;

          currentX =
            endPoint.x;

          currentY =
            endPoint.y;

          if (
            pointIndex ===
            railPoints.length - 2
          ) {
            reachedEnd = true;
          }
        }

        this.x = currentX;
        this.y = currentY;

        /*
         * レール内は通常物理を停止します。
         */
        this.vx = 0;
        this.vy = 0;

        if (reachedEnd) {
          const previousPoint =
            railPoints[
              railPoints.length - 2
            ];

          const lastPoint =
            railPoints[
              railPoints.length - 1
            ];

          const tangentX =
            lastPoint.x -
            previousPoint.x;

          const tangentY =
            lastPoint.y -
            previousPoint.y;

          const tangentLength =
            Math.max(
              0.001,
              Math.hypot(
                tangentX,
                tangentY
              )
            );

          /*
           * レール最後の進行方向と同じ速度で放出します。
           * これにより、放出時の急加速も防止します。
           */
          this.vx =
            tangentX /
            tangentLength *
            railSpeed;

          this.vy =
            tangentY /
            tangentLength *
            railSpeed;

          this.x =
            lastPoint.x;

          this.y =
            lastPoint.y;

          this.launchState =
            "release";

          this.releaseFrames = 0;
        }

        return;
      }

      /*
       * 放出直後は一定時間だけ衝突を無効化します。
       */
      if (this.launchState === "release") {
        this.releaseFrames += step;

        this.vy +=
          config.gravity * 0.72 * step;

        this.x +=
          this.vx * step;

        this.y +=
          this.vy * step;

        this.vx *=
          Math.pow(0.9985, step);

        if (
          this.releaseFrames >= 11 ||
          this.x >= 205
        ) {
          this.launchState = "playfield";

          this.stuckX = this.x;
          this.stuckY = this.y;
          this.stuckFrames = 0;
        }

        return;
      }

      /*
       * 高速な玉が釘をすり抜けないように
       * 1フレームを細分化します。
       */
      const speed =
        Math.hypot(this.vx, this.vy);

      const subSteps = clamp(
        Math.ceil(
          Math.max(1, speed * step) /
          (this.radius * 0.55)
        ),
        1,
        8
      );

      const subStep =
        step / subSteps;

      for (
        let subIndex = 0;
        subIndex < subSteps;
        subIndex += 1
      ) {
        this.vy +=
          config.gravity * subStep;

        this.x +=
          this.vx * subStep;

        this.y +=
          this.vy * subStep;

        this.vx *=
          Math.pow(0.999, subStep);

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
          collideSegment(
            this,
            segment
          );
        }

        for (const windmill of windmills) {
          collideWindmill(
            this,
            windmill
          );
        }

        processWarpGate(this);
        processSidePockets(this);

        if (!this.alive) {
          return;
        }

        const gateDistance =
          Math.hypot(
            this.x - START_GATE.x,
            this.y - START_GATE.y
          );

        if (
          gateDistance < START_GATE.radius &&
          this.vy > 0 &&
          state.mode === "normal"
        ) {
          this.alive = false;
          state.balls += 1;
          registerStartEntry();
          return;
        }
      }

      /*
       * 低速で同じ場所に残った玉を検出します。
       */
      const movedDistance =
        Math.hypot(
          this.x - this.stuckX,
          this.y - this.stuckY
        );

      const currentSpeed =
        Math.hypot(
          this.vx,
          this.vy
        );

      if (
        movedDistance < 2.2 &&
        currentSpeed < 0.5
      ) {
        this.stuckFrames += step;
      }
      else {
        this.stuckFrames = 0;
        this.stuckX = this.x;
        this.stuckY = this.y;
      }

      /*
       * 約1.5秒停止した場合に弱く押し出します。
       */
      if (this.stuckFrames > 90) {
        this.vx +=
          (Math.random() - 0.5) * 1.2;

        this.vy =
          Math.max(this.vy, 1.25);

        this.x +=
          Math.random() < 0.5
            ? -0.35
            : 0.35;

        this.stuckFrames = 0;
        this.stuckX = this.x;
        this.stuckY = this.y;
      }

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

      gradient.addColorStop(
        0,
        "#ffffff"
      );

      gradient.addColorStop(
        0.35,
        "#dce7f3"
      );

      gradient.addColorStop(
        1,
        "#657282"
      );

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

      if (
        config.showDebug &&
        this.launchState !== "playfield"
      ) {
        ctx.fillStyle = "#ffdf62";
        ctx.font = "11px sans-serif";

        ctx.fillText(
          this.launchState,
          this.x + 10,
          this.y
        );
      }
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

    function addPeg(
      x,
      y,
      radius = 5
    ) {
      result.push({
        x,
        y,
        radius
      });
    }

    /*
     * 天釘。
     * 左上の発射口付近には空間を残します。
     */
    const topPegs = [
      [205, 162, 6],
      [248, 140, 6],
      [294, 126, 6],
      [342, 121, 6],
      [390, 124, 6],
      [438, 136, 6],
      [484, 154, 6],
      [528, 178, 6],
      [566, 205, 6]
    ];

    const upperScatter = [
      [174, 205],
      [226, 198],
      [278, 186],
      [330, 179],
      [380, 181],
      [430, 189],
      [478, 202],
      [520, 220]
    ];

    /*
     * 液晶左側。
     */
    const leftRoute = [
      [87, 270],
      [101, 302],
      [88, 338],
      [104, 374],
      [90, 410],
      [106, 446],
      [89, 480],
      [118, 505],
      [84, 545],
      [122, 560]
    ];

    /*
     * 液晶右側。
     */
    const rightRoute = [
      [630, 274],
      [616, 311],
      [635, 348],
      [614, 386],
      [630, 424],
      [610, 462],
      [632, 500],
      [600, 532],
      [638, 557]
    ];

    /*
     * ステージ上部。
     */
    const stageRoof = [
      [145, 570],
      [180, 588],
      [218, 603],
      [258, 616],
      [300, 626],
      [336, 632],
      [383, 631],
      [422, 624],
      [462, 614],
      [503, 601],
      [540, 583],
      [576, 564]
    ];

    /*
     * 左寄り釘。
     */
    const leftYori = [
      [93, 625],
      [121, 643],
      [151, 660],
      [183, 676],
      [214, 686],
      [126, 702],
      [169, 716],
      [218, 723],
      [255, 733]
    ];

    /*
     * 右寄り釘。
     */
    const rightYori = [
      [626, 620],
      [596, 642],
      [565, 657],
      [535, 677],
      [504, 691],
      [588, 703],
      [548, 718],
      [501, 727],
      [462, 737]
    ];

    /*
     * 道釘。
     */
    const roadPegs = [
      [235, 752],
      [274, 759],
      [309, 766],
      [341, 772],

      [485, 754],
      [447, 761],
      [412, 770],
      [380, 776],

      [260, 800],
      [300, 812],
      [420, 808],
      [463, 798]
    ];

    /*
     * ヘソ周辺。
     */
    const startPegs = [
      [326, 732, 5],
      [394, 732, 5],

      [338, 754, 5],
      [382, 754, 5],

      [341, 781, 5],
      [379, 781, 5],

      [326, 806, 5],
      [394, 806, 5]
    ];

    /*
     * 下部の非対称配置。
     */
    const lowerPegs = [
      [80, 770],
      [120, 775],
      [163, 782],
      [205, 792],

      [515, 790],
      [558, 781],
      [600, 774],
      [640, 768],

      [145, 830],
      [195, 842],
      [247, 850],
      [300, 862],

      [420, 858],
      [474, 848],
      [525, 838],
      [575, 826],

      [92, 884],
      [151, 897],
      [214, 907],
      [276, 919],

      [444, 918],
      [506, 906],
      [568, 894],
      [630, 882],

      [128, 944],
      [198, 954],
      [270, 962],
      [336, 970],
      [386, 970],
      [454, 960],
      [524, 950],
      [592, 940]
    ];

    const groups = [
      topPegs,
      upperScatter,
      leftRoute,
      rightRoute,
      stageRoof,
      leftYori,
      rightYori,
      roadPegs,
      startPegs,
      lowerPegs
    ];

    for (const group of groups) {
      for (const item of group) {
        addPeg(
          item[0],
          item[1],
          item[2] || 5
        );
      }
    }

    /*
     * 左右一般入賞口周辺。
     */
    const pocketPegs = [
      [77, 812],
      [100, 824],
      [124, 824],
      [147, 810],

      [573, 810],
      [596, 824],
      [620, 824],
      [643, 812]
    ];

    for (const item of pocketPegs) {
      addPeg(
        item[0],
        item[1],
        5
      );
    }

    return result;
  }

  function collideCanvasWalls(ball) {
    const left =
      58 + ball.radius;

    const right =
      662 - ball.radius;

    const top =
      52 + ball.radius;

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
    /*
     * 上部はguideSegmentsの傾斜屋根で処理します。
     * 液晶本体の当たり判定は、屋根より下から開始します。
     */
    const left =
      LCD.x - ball.radius;

    const right =
      LCD.x +
      LCD.width +
      ball.radius;

    const top =
      LCD.y +
      80 -
      ball.radius;

    const bottom =
      LCD.y +
      LCD.height +
      ball.radius;

    if (
      ball.x <= left ||
      ball.x >= right ||
      ball.y <= top ||
      ball.y >= bottom
    ) {
      return;
    }

    const distanceToLeft =
      Math.abs(ball.x - left);

    const distanceToRight =
      Math.abs(right - ball.x);

    const distanceToTop =
      Math.abs(ball.y - top);

    const distanceToBottom =
      Math.abs(bottom - ball.y);

    const minimumDistance =
      Math.min(
        distanceToLeft,
        distanceToRight,
        distanceToTop,
        distanceToBottom
      );

    if (minimumDistance === distanceToLeft) {
      ball.x = left;

      ball.vx =
        -Math.max(
          1.2,
          Math.abs(ball.vx) *
          config.restitution
        );

      return;
    }

    if (minimumDistance === distanceToRight) {
      ball.x = right;

      ball.vx =
        Math.max(
          1.2,
          Math.abs(ball.vx) *
          config.restitution
        );

      return;
    }

    if (minimumDistance === distanceToBottom) {
      ball.y = bottom;

      ball.vy =
        Math.max(
          0.8,
          Math.abs(ball.vy) *
          config.restitution
        );

      return;
    }

    /*
     * 万一、傾斜屋根を抜けて液晶上部へ入った場合です。
     *
     * 上方向へ跳ね返すと液晶上で往復し続けるため、
     * 中央位置に応じて左右どちらかへ流します。
     */
    ball.y = top;

    const lcdCenterX =
      LCD.x +
      LCD.width / 2;

    const direction =
      ball.x < lcdCenterX
        ? -1
        : 1;

    ball.vx =
      direction *
      Math.max(
        2.6,
        Math.abs(ball.vx) * 0.75
      );

    /*
     * 上へ跳ね返さず、ごく弱い下向き速度を維持します。
     * 横へ滑ったあと、液晶の左右から自然に落下します。
     */
    ball.vy =
      Math.max(
        0.35,
        ball.vy * 0.18
      );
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
        78,
        995,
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

    const railGradient =
      ctx.createLinearGradient(
        58,
        0,
        105,
        0
      );

    railGradient.addColorStop(
      0,
      "rgba(130,220,255,0.18)"
    );

    railGradient.addColorStop(
      0.5,
      "rgba(225,248,255,0.95)"
    );

    railGradient.addColorStop(
      1,
      "rgba(70,165,255,0.28)"
    );

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    /*
     * 外側レール。
     */
    ctx.strokeStyle =
      railGradient;

    ctx.lineWidth = 5;

    ctx.beginPath();
    ctx.moveTo(64, 1002);
    ctx.lineTo(64, 315);

    ctx.quadraticCurveTo(
      64,
      222,
      124,
      154
    );

    ctx.stroke();

    /*
     * 内側レール。
     */
    ctx.strokeStyle =
      "rgba(105,205,255,0.76)";

    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(92, 1002);
    ctx.lineTo(92, 315);

    ctx.quadraticCurveTo(
      93,
      236,
      143,
      184
    );

    ctx.stroke();

    /*
     * 発射装置。
     */
    const launcherGradient =
      ctx.createRadialGradient(
        78,
        989,
        3,
        78,
        989,
        18
      );

    launcherGradient.addColorStop(
      0,
      "#ffffff"
    );

    launcherGradient.addColorStop(
      0.35,
      "#83ecff"
    );

    launcherGradient.addColorStop(
      1,
      "#176cb3"
    );

    ctx.beginPath();

    ctx.arc(
      78,
      989,
      17,
      0,
      Math.PI * 2
    );

    ctx.fillStyle =
      launcherGradient;

    ctx.fill();

    ctx.strokeStyle =
      "rgba(220,250,255,0.95)";

    ctx.lineWidth = 3;
    ctx.stroke();

    /*
     * 発射口の方向表示。
     */
    ctx.strokeStyle =
      "rgba(255,220,95,0.78)";

    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(128, 176);

    ctx.quadraticCurveTo(
      158,
      160,
      190,
      165
    );

    ctx.stroke();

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
