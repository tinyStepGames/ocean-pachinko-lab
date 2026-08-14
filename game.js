"use strict";

/* REAL_MACHINE_STRUCTURE_V5_20260814 */
/* ENTRY_BALANCE_V5_1_20260814 */
/* LAUNCH_CLEARANCE_V5_2_20260814 */
/* LAUNCH_DISTRIBUTION_V5_3D_20260814 */
/* REAL_MACHINE_NAILS_V5_4_20260814 */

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

  /*
   * PHYSICS_TEST_MODE_V5_5_A_20260814
   * AUTO_LAUNCH_DEBUG_V5_5_A2_20260814
   * TEST_POCKET_FIX_V5_5_A2_1_20260814
   *
   * 発射数と物理START入賞数を直接計測します。
   * TEST ONでは抽選、保留追加、賞球追加を行いません。
   *
   * AUTOはTEST ONの場合だけ動作します。
   * 物理速度は変更せず、発射間隔だけを変更します。
   */
  const physicsStats = {
    launched: 0,
    startEntries: 0,
    leftPocketEntries: 0,
    rightPocketEntries: 0,
    testMode: true,
    generation: 1,
    startLaunches: [],

    autoLaunch: false,
    autoSpeedIndex: 0,
    autoIntervals: [500, 200, 100],
    autoSpeedLabels: [
      "通常",
      "高速",
      "TURBO"
    ],
    autoMaxLiveBalls: 80
  };

  const physicsStatsPanel =
    document.createElement("div");

  physicsStatsPanel.id = "physicsStatsPanel";

  physicsStatsPanel.title =
    "左クリック: 計測リセット / " +
    "右クリック: TEST切替 / " +
    "Shift+左: AUTO切替 / " +
    "Shift+右: 速度切替";

  Object.assign(
    physicsStatsPanel.style,
    {
      position: "fixed",
      right: "12px",
      bottom: "12px",
      zIndex: "99999",
      minWidth: "230px",
      padding: "10px 12px",
      border: "1px solid rgba(100,220,255,0.85)",
      borderRadius: "8px",
      background: "rgba(4,12,24,0.92)",
      color: "#eafcff",
      fontFamily:
        "ui-monospace, SFMono-Regular, " +
        "Consolas, monospace",
      fontSize: "12px",
      lineHeight: "1.55",
      whiteSpace: "pre-line",
      cursor: "pointer",
      userSelect: "none",
      boxShadow:
        "0 0 14px rgba(30,180,255,0.24)"
    }
  );

  document.body.appendChild(
    physicsStatsPanel
  );

  function resetPhysicsStats() {
    physicsStats.generation += 1;
    physicsStats.launched = 0;
    physicsStats.startEntries = 0;
    physicsStats.leftPocketEntries = 0;
    physicsStats.rightPocketEntries = 0;
    physicsStats.startLaunches = [];

    updatePhysicsStatsPanel();
  }

  function stopPhysicsAutoLaunch() {
    physicsStats.autoLaunch = false;
    updatePhysicsStatsPanel();
  }

  function togglePhysicsAutoLaunch() {
    if (!physicsStats.testMode) {
      physicsStats.autoLaunch = false;
      updatePhysicsStatsPanel();
      return;
    }

    physicsStats.autoLaunch =
      !physicsStats.autoLaunch;

    /*
     * AUTO開始時、前回の発射待機時間を
     * 引き継がないようにします。
     */
    if (
      physicsStats.autoLaunch &&
      typeof state !== "undefined"
    ) {
      state.lastLaunchTime = 0;
    }

    updatePhysicsStatsPanel();
  }

  function cyclePhysicsAutoSpeed() {
    physicsStats.autoSpeedIndex =
      (
        physicsStats.autoSpeedIndex + 1
      ) %
      physicsStats.autoIntervals.length;

    if (
      typeof state !== "undefined"
    ) {
      state.lastLaunchTime = 0;
    }

    updatePhysicsStatsPanel();
  }

  function getPhysicsAutoInterval() {
    return physicsStats.autoIntervals[
      physicsStats.autoSpeedIndex
    ];
  }

  function recordPhysicsStart(ball) {
    if (
      !ball ||
      ball.physicsStatsGeneration !==
        physicsStats.generation
    ) {
      return;
    }

    physicsStats.startEntries += 1;

    physicsStats.startLaunches.push(
      ball.physicsLaunchNumber
    );

    if (physicsStats.startLaunches.length > 1000) {
      physicsStats.startLaunches =
        physicsStats.startLaunches.slice(-1000);
    }

    updatePhysicsStatsPanel();
  }

  function updatePhysicsStatsPanel() {
    const launched =
      physicsStats.launched;

    const started =
      physicsStats.startEntries;

    const overallRate =
      launched > 0
        ? started / launched * 100
        : 0;

    const recentDenominator =
      Math.min(100, launched);

    const recentStartLine =
      Math.max(0, launched - 100);

    const recentStarts =
      physicsStats.startLaunches.filter(
        launchNumber =>
          launchNumber > recentStartLine &&
          launchNumber <= launched
      ).length;

    const recentRate =
      recentDenominator > 0
        ? recentStarts /
          recentDenominator *
          100
        : 0;

    const autoInterval =
      getPhysicsAutoInterval();

    const autoLabel =
      physicsStats.autoSpeedLabels[
        physicsStats.autoSpeedIndex
      ];

    physicsStatsPanel.style.borderColor =
      physicsStats.autoLaunch
        ? "rgba(255,100,210,0.95)"
        : physicsStats.testMode
          ? "rgba(80,255,170,0.90)"
          : "rgba(255,190,70,0.90)";

    physicsStatsPanel.textContent =
      "物理計測 V5.5-A2\\n" +
      (
        physicsStats.testMode
          ? "TEST: ON（抽選停止）"
          : "TEST: OFF（通常抽選）"
      ) +
      "\n" +
      (
        physicsStats.autoLaunch
          ? "AUTO: ON"
          : "AUTO: OFF"
      ) +
      "\n" +
      "速度: " +
      autoLabel +
      " (" +
      autoInterval +
      "ms)\\n" +
      "発射数: " +
      launched +
      "\n" +
      "物理START: " +
      started +
      "\n" +
      "左右入賞: 左 " +
      physicsStats.leftPocketEntries +
      " / 右 " +
      physicsStats.rightPocketEntries +
      "\n" +
      "全体率: " +
      overallRate.toFixed(2) +
      "%\\n" +
      "直近100玉: " +
      recentStarts +
      " / " +
      recentDenominator +
      " (" +
      recentRate.toFixed(2) +
      "%)\\n" +
      "左: リセット / 右: TEST\\n" +
      "Shift+左: AUTO / Shift+右: 速度";
  }

  physicsStatsPanel.addEventListener(
    "click",
    event => {
      event.preventDefault();
      event.stopPropagation();

      if (event.shiftKey) {
        togglePhysicsAutoLaunch();
        return;
      }

      resetPhysicsStats();
    }
  );

  physicsStatsPanel.addEventListener(
    "contextmenu",
    event => {
      event.preventDefault();
      event.stopPropagation();

      if (event.shiftKey) {
        cyclePhysicsAutoSpeed();
        return;
      }

      physicsStats.testMode =
        !physicsStats.testMode;

      /*
       * TEST OFFではAUTOを必ず停止します。
       */
      if (!physicsStats.testMode) {
        physicsStats.autoLaunch = false;
      }

      /*
       * モード切替前の飛行中の玉を
       * 新しい計測へ混入させません。
       */
      resetPhysicsStats();
    }
  );

  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) {
        stopPhysicsAutoLaunch();

        if (
          typeof setLaunchHeld ===
          "function"
        ) {
          setLaunchHeld(false);
        }
      }
    }
  );

  updatePhysicsStatsPanel();

  setInterval(
    updatePhysicsStatsPanel,
    250
  );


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
    y: 811,
    radius: 10.5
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
      x: 163,
      y: 611,
      radius: 24,
      direction: 1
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
     * 外周の遊技領域。
     * 左下から上部を通り、右側へ続く外周形状です。
     * 発射レール上の玉は別処理なので、ここでは衝突しません。
     */
    { x1: 58, y1: 1010, x2: 58, y2: 300 },
    { x1: 58, y1: 300, x2: 68, y2: 230 },
    { x1: 68, y1: 230, x2: 92, y2: 165 },
    { x1: 92, y1: 165, x2: 130, y2: 115 },
    { x1: 130, y1: 115, x2: 185, y2: 82 },
    { x1: 185, y1: 82, x2: 255, y2: 62 },
    { x1: 255, y1: 62, x2: 335, y2: 54 },
    { x1: 335, y1: 54, x2: 415, y2: 60 },
    { x1: 415, y1: 60, x2: 490, y2: 78 },
    { x1: 490, y1: 78, x2: 550, y2: 108 },
    { x1: 550, y1: 108, x2: 600, y2: 150 },
    { x1: 600, y1: 150, x2: 634, y2: 205 },
    { x1: 634, y1: 205, x2: 655, y2: 275 },
    { x1: 655, y1: 275, x2: 655, y2: 1010 },

    /*
     * 大型中央ユニットの左右枠。
     * 液晶全体を長方形の壁にはしません。
     */
    { x1: 126, y1: 274, x2: 120, y2: 465 },
    { x1: 120, y1: 465, x2: 132, y2: 520 },
    { x1: 132, y1: 520, x2: 158, y2: 566 },

    { x1: 594, y1: 274, x2: 600, y2: 465 },
    { x1: 600, y1: 465, x2: 588, y2: 520 },
    { x1: 588, y1: 520, x2: 562, y2: 566 },

    /*
     * 液晶下部ステージ。
     * 中央に排出口を設け、巨大な三角屋根は置きません。
     */
    { x1: 235, y1: 600, x2: 290, y2: 625 },
    { x1: 290, y1: 625, x2: 330, y2: 640 },
    { x1: 330, y1: 640, x2: 350, y2: 646 },

    { x1: 370, y1: 646, x2: 390, y2: 640 },
    { x1: 390, y1: 640, x2: 430, y2: 625 },
    { x1: 430, y1: 625, x2: 485, y2: 600 },

    /*
     * ヘソ直前には強制誘導線を置きません。
     * 道釘からこぼれた玉は、そのまま下部へ落下します。
     */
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
      /*
       * 発射装置・玉・レールの僅かな差を再現します。
       */
      this.launchVariationX =
        (Math.random() - 0.5) * 0.70;

      this.launchVariationY =
        (Math.random() - 0.5) * 0.24;

      this.launchOffsetY =
        (Math.random() - 0.5) * 2.4;

      physicsStats.launched += 1;
      this.physicsLaunchNumber =
        physicsStats.launched;
      this.physicsStatsGeneration =
        physicsStats.generation;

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
         * 実機風発射レール。
         *
         * 左下から内外レール間を上昇し、
         * 左上の円弧を回って盤面へ入ります。
         *
         * launchProgressは0～1の割合ではなく、
         * レール上を進んだ実距離として扱います。
         */
        const power = clamp(
          Number(this.launchPower) || 0.65,
          0.05,
          1
        );

        const railPoints = [
          { x: 76, y: 995 },
          { x: 76, y: 900 },
          { x: 76, y: 800 },
          { x: 76, y: 700 },
          { x: 76, y: 600 },
          { x: 76, y: 500 },
          { x: 76, y: 400 },
          { x: 77, y: 315 },
          { x: 82, y: 250 },
          { x: 100, y: 180 },
          { x: 126, y: 143 },
          { x: 150, y: 128 },
          { x: 172, y: 128 }
        ];

        /*
         * stepの急増で発射速度が跳ねないように、
         * レール上の進行量にはフレーム倍率を直接掛けません。
         */
        const railSpeed = 8.0 + power * 0.8;

        if (!Number.isFinite(this.launchProgress)) {
          this.launchProgress = 0;
        }

        this.launchProgress += railSpeed;

        let remainingDistance = this.launchProgress;
        let currentX = railPoints[0].x;
        let currentY = railPoints[0].y;
        let reachedEnd = false;

        for (
          let index = 0;
          index < railPoints.length - 1;
          index += 1
        ) {
          const start = railPoints[index];
          const end = railPoints[index + 1];

          const segmentX = end.x - start.x;
          const segmentY = end.y - start.y;
          const segmentLength = Math.hypot(
            segmentX,
            segmentY
          );

          if (remainingDistance <= segmentLength) {
            const progress =
              segmentLength > 0
                ? remainingDistance / segmentLength
                : 0;

            currentX =
              start.x + segmentX * progress;

            currentY =
              start.y + segmentY * progress;

            break;
          }

          remainingDistance -= segmentLength;
          currentX = end.x;
          currentY = end.y;

          if (index === railPoints.length - 2) {
            reachedEnd = true;
          }
        }

        this.x = currentX;
        this.y = currentY;
        this.vx = 0;
        this.vy = 0;

        if (reachedEnd) {
          /*
           * レール終端の接線方向へ一度だけ速度を渡します。
           * 以後は座標を強制せず、重力と通常衝突だけで動きます。
           */
          this.inLaunchLane = false;
          this.x = 172;
          this.y = (128) + this.launchOffsetY;

          /*
           * 発射強度を水平飛距離へ明確に反映します。
           *
           * power 0.05: vx 約4.55
           * power 0.50: vx 約7.70
           * power 1.00: vx 約11.20
           */
          this.vx =
            4.6 +
            power * 5.4 +
            this.launchVariationX;

          /*
           * 少し上向きに放出します。
           * 強打ちほど上向き成分もわずかに増えます。
           */
          this.vy =
            -0.82 -
            power * 0.34 +
            this.launchVariationY;
        }

        return;
      }

      this.vy += config.gravity * step;

      this.x += this.vx * step;
      this.y += this.vy * step;

      this.vx *= Math.pow(0.999, step);

      collideCanvasWalls(this);
      collideLcd(this);

      for (const peg of pegs) {
        if (peg.collision === false) {
          continue;
        }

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
         * 物理START入賞を直接記録します。
         */
        recordPhysicsStart(this);

        /*
         * TEST ONでは賞球、保留追加、
         * 抽選、BINGO/RUSH遷移を実行しません。
         */
        if (!physicsStats.testMode) {
          state.balls += 1;
          registerStartEntry();
        }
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

    function addPeg(
      x,
      y,
      radius = 3.3,
      group = "scatter",
      drawRadius = 3.7,
      collision = true
    ) {
      /*
       * 座標から一定の描画角度を作ります。
       * 毎フレーム変わらないため、釘が揺れて見えません。
       */
      const angleSeed =
        ((Math.round(x) * 7 + Math.round(y) * 11) % 13) -
        6;

      result.push({
        x,
        y,
        radius,
        drawRadius,
        group,
        collision,
        angle: angleSeed * 0.018
      });
    }

    function addGroup(
      entries,
      group,
      defaultRadius = 3.3,
      defaultDrawRadius = 3.7
    ) {
      for (const entry of entries) {
        addPeg(
          entry[0],
          entry[1],
          entry[2] ?? defaultRadius,
          group,
          entry[3] ?? defaultDrawRadius,
          entry[4] ?? true
        );
      }
    }

    /*
     * 天釘・上部バラ釘。
     *
     * 外周に沿った連続壁にはせず、発射強度によって
     * 最初に接触する釘が変わる千鳥配置にします。
     */
    addGroup(
      [
        [226, 106, 3.5],
        [269, 88, 3.4],
        [317, 78, 3.5],
        [368, 80, 3.4],
        [419, 89, 3.5],
        [466, 106, 3.4],
        [508, 132, 3.5],
        [543, 163, 3.4],

        [244, 149, 3.3],
        [296, 130, 3.4],
        [351, 124, 3.3],
        [407, 132, 3.4],
        [458, 150, 3.3],
        [500, 180, 3.4],

        [220, 198, 3.4],
        [275, 181, 3.3],
        [333, 171, 3.4],
        [394, 178, 3.3],
        [447, 198, 3.4],
        [487, 225, 3.3]
      ],
      "ceilingScatter",
      3.4,
      3.8
    );

    /*
     * 左側通常ルート。
     *
     * 外周と液晶左枠の間をジグザグに落下させます。
     * 完全な左右二列にはせず、途中で外側・内側へ
     * こぼれる空間を残します。
     */
    addGroup(
      [
        [106, 245, 3.3],
        [148, 262, 3.2],

        [88, 287, 3.3],
        [136, 309, 3.4],

        [104, 337, 3.2],
        [151, 360, 3.4],

        [91, 391, 3.3],
        [142, 416, 3.2],

        [102, 449, 3.3],
        [151, 474, 3.4]
      ],
      "upperLeftScatter",
      3.3,
      3.7
    );

    /*
     * ワープ入口周辺。
     *
     * ワープへ直接流れ込む漏斗にはせず、
     * 外側落下・ワープ・風車上の3経路へ分けます。
     */
    addGroup(
      [
        [76, 487, 3.1],
        [112, 488, 3.3],
        [133, 510, 3.2],

        [82, 542, 3.2],
        [119, 548, 3.3],
        [151, 533, 3.3],

        [180, 548, 3.3],
        [201, 570, 3.2],

        [112, 574, 3.2],
        [126, 599, 3.3]
      ],
      "warpNails",
      3.2,
      3.6
    );

    /*
     * 風車周辺の寄り釘。
     *
     * 風車右側を通過した玉の一部だけを道釘へ送り、
     * 左側または下側へのこぼしを残します。
     */
    addGroup(
      [
        [130, 638, 3.2],
        [151, 651, 3.3],

        [185, 644, 3.4],
        [210, 657, 3.3],
        [235, 673, 3.4],
        [260, 691, 3.3],

        [171, 681, 3.2],
        [196, 698, 3.3],

        [220, 695, 3.2],
        [245, 711, 3.3]
      ],
      "yoriNails",
      3.3,
      3.7
    );

    /*
     * 下段こぼし。
     *
     * 道釘へ乗らず下へ落ちる経路を確保します。
     */
    addGroup(
      [
        [112, 681, 3.2],
        [140, 704, 3.3],
        [169, 724, 3.2],
        [198, 742, 3.3]
      ],
      "spillNails",
      3.2,
      3.6
    );

    /*
     * 道釘。
     *
     * 上下二列のレールにせず、途中に落下可能な
     * 隙間を設けた短い右下がりの配列にします。
     */
    addGroup(
      [
        [214, 708, 3.2],
        [239, 714, 3.2],
        [265, 721, 3.3],
        [291, 728, 3.2],
        [316, 736, 3.3],

        [228, 746, 3.1],
        [257, 753, 3.2],
        [286, 760, 3.1]
      ],
      "roadNails",
      3.2,
      3.6
    );

    /*
     * ジャンプ釘と命釘。
     *
     * START判定は命釘より下の(360,811)へ移動済みです。
     * 命釘間隔は20pxで、玉が必ず通過する幅にはしません。
     */
    addGroup(
      [
        [322, 749, 3.3],
        [398, 750, 3.3],

        [338, 771, 3.2],
        [383, 773, 3.2],

        [350, 795, 3.0],
        [370, 795, 3.0],

        [342, 826, 3.2],
        [378, 826, 3.2]
      ],
      "startNails",
      3.2,
      3.7
    );

    /*
     * 右打ち側。
     *
     * 通常ルートの鏡像にはせず、右側役物へ落下する
     * 疎な独立経路として残します。
     */
    addGroup(
      [
        [574, 242, 3.3],
        [617, 276, 3.3],
        [567, 314, 3.2],
        [620, 352, 3.3],
        [572, 394, 3.2],
        [618, 434, 3.3],
        [573, 475, 3.2],
        [614, 513, 3.3],
        [562, 549, 3.2],

        [605, 586, 3.3],
        [574, 622, 3.2],
        [614, 657, 3.3],
        [572, 694, 3.2],
        [619, 731, 3.3],
        [581, 767, 3.2]
      ],
      "rightRoute",
      3.25,
      3.65
    );

    /*
     * 下部散らし釘。
     *
     * 規則的なV字や格子にせず、OUT方向へ自然に
     * 落下させる最低限の釘だけを配置します。
     */
    addGroup(
      [
        [92, 720, 3.2],
        [126, 744, 3.3],
        [160, 773, 3.2],
        [201, 804, 3.3],
        [247, 838, 3.2],
        [295, 871, 3.3],

        [426, 867, 3.2],
        [475, 838, 3.3],
        [523, 807, 3.2],
        [568, 842, 3.3],
        [617, 883, 3.2],

        [145, 899, 3.2],
        [216, 930, 3.3],
        [289, 950, 3.2],
        [359, 965, 3.3],
        [434, 948, 3.2],
        [509, 925, 3.3],
        [584, 951, 3.2]
      ],
      "lowerScatter",
      3.25,
      3.65
    );

    /*
     * 左一般入賞口周辺。
     */
    addGroup(
      [
        [78, 800, 3.1],
        [96, 819, 3.2],
        [128, 819, 3.2],
        [148, 800, 3.1]
      ],
      "leftPocket",
      3.15,
      3.6
    );

    /*
     * 右一般入賞口周辺。
     */
    addGroup(
      [
        [572, 800, 3.1],
        [592, 819, 3.2],
        [624, 819, 3.2],
        [644, 800, 3.1]
      ],
      "rightPocket",
      3.15,
      3.6
    );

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
    /*
     * 液晶表示領域そのものは壁ではありません。
     * 玉が接触する中央役物の外形はguideSegmentsで処理します。
     *
     * ここで速度を強制すると急加速の原因になるため、
     * 最低速度の付与や横方向への強制移動は行いません。
     */
    return false;
  }

  function collideWindmill(ball, windmill) {
    const time =
      performance.now() / 1100;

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
     * 実機の風車はモーターで玉を加速させません。
     * 接触判定だけを行い、速度の強制加算はしません。
     */
    void contacted;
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

        if (physicsStats.testMode) {
          if (pocket.x < W / 2) {
            physicsStats.leftPocketEntries += 1;
          }
          else {
            physicsStats.rightPocketEntries += 1;
          }

          updatePhysicsStatsPanel();

          log(
            "TEST 一般入賞: " +
            pocket.label +
            "（賞球なし）"
          );

          return true;
        }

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
    const autoLaunchActive =
      physicsStats.testMode &&
      physicsStats.autoLaunch;

    if (
      (
        !state.launchHeld &&
        !autoLaunchActive
      ) ||
      state.mode !== "normal"
    ) {
      return;
    }

    /*
     * 非表示タブではAUTO発射しません。
     */
    if (
      autoLaunchActive &&
      document.hidden
    ) {
      physicsStats.autoLaunch = false;
      updatePhysicsStatsPanel();
      return;
    }

    /*
     * AUTO時は生存玉数を制限します。
     * 上限に達した場合は削除せず、次の発射を待ちます。
     */
    if (
      autoLaunchActive &&
      state.physicalBalls.length >=
        physicsStats.autoMaxLiveBalls
    ) {
      return;
    }

    /*
     * TEST ONでは計測用の玉なので
     * 持ち玉を消費しません。
     */
    if (
      !physicsStats.testMode &&
      state.balls <= 0
    ) {
      state.launchHeld = false;
      physicsStats.autoLaunch = false;

      log("持ち玉がありません。");
      updatePhysicsStatsPanel();
      return;
    }

    const launchInterval =
      autoLaunchActive
        ? getPhysicsAutoInterval()
        : config.launchInterval;

    if (
      timestamp - state.lastLaunchTime <
      launchInterval
    ) {
      return;
    }

    state.lastLaunchTime = timestamp;

    if (!physicsStats.testMode) {
      state.balls -= 1;
    }

    const power =
      Number(powerSlider.value) / 100;

    state.physicalBalls.push(
      new PachinkoBall(
        76,
        995,
        0,
        0,
        true,
        power
      )
    );

    /*
     * 手動発射では従来互換の安全上限を維持します。
     * AUTOでは80個で発射待機するため通常到達しません。
     */
    if (
      !autoLaunchActive &&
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

    const showNailDebug =
      localStorage.getItem(
        "pachinko-nail-debug"
      ) === "1";

    for (const peg of pegs) {
      const drawRadius =
        peg.drawRadius ?? peg.radius;

      const angle = peg.angle ?? 0;

      ctx.save();
      ctx.translate(peg.x, peg.y);
      ctx.rotate(angle);

      /*
       * 釘の右下側の影。
       */
      ctx.beginPath();
      ctx.ellipse(
        1.2,
        1.5,
        drawRadius + 1.1,
        drawRadius * 0.78 + 1,
        0,
        0,
        Math.PI * 2
      );

      ctx.fillStyle =
        "rgba(0, 8, 18, 0.45)";

      ctx.fill();

      /*
       * 金属製の釘頭。
       */
      const gradient =
        ctx.createRadialGradient(
          -drawRadius * 0.38,
          -drawRadius * 0.42,
          0.4,
          0,
          0,
          drawRadius + 1.2
        );

      gradient.addColorStop(
        0,
        "#ffffff"
      );

      gradient.addColorStop(
        0.28,
        "#edf5fb"
      );

      gradient.addColorStop(
        0.58,
        "#aab9c7"
      );

      gradient.addColorStop(
        0.82,
        "#647382"
      );

      gradient.addColorStop(
        1,
        "#283541"
      );

      ctx.beginPath();

      ctx.ellipse(
        0,
        0,
        drawRadius,
        drawRadius * 0.72,
        0,
        0,
        Math.PI * 2
      );

      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.strokeStyle =
        "rgba(235, 249, 255, 0.82)";

      ctx.lineWidth = 0.75;
      ctx.stroke();

      /*
       * 釘頭のハイライト。
       */
      ctx.beginPath();

      ctx.ellipse(
        -drawRadius * 0.3,
        -drawRadius * 0.25,
        Math.max(0.7, drawRadius * 0.22),
        Math.max(0.45, drawRadius * 0.12),
        0,
        0,
        Math.PI * 2
      );

      ctx.fillStyle =
        "rgba(255, 255, 255, 0.9)";

      ctx.fill();

      ctx.restore();

      /*
       * デバッグ時だけ物理衝突半径を表示します。
       */
      if (showNailDebug) {
        ctx.beginPath();

        ctx.arc(
          peg.x,
          peg.y,
          peg.radius,
          0,
          Math.PI * 2
        );

        ctx.strokeStyle =
          peg.collision === false
            ? "rgba(255, 190, 80, 0.8)"
            : "rgba(80, 255, 180, 0.78)";

        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle =
          "rgba(225, 250, 255, 0.9)";

        ctx.font =
          "8px monospace";

        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";

        ctx.fillText(
          peg.group || "peg",
          peg.x + 5,
          peg.y - 4
        );
      }
    }

    /*
     * 外周、液晶枠、ステージのガイド線。
     */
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
      performance.now() / 1100;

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

    /*
     * 左下の発射装置から、左上の外周へ続く内外レール。
     */
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = "rgba(15, 20, 34, 0.88)";
    ctx.lineWidth = 29;

    ctx.beginPath();
    ctx.moveTo(76, 1005);
    ctx.lineTo(76, 330);
    ctx.bezierCurveTo(
      76,
      230,
      103,
      155,
      150,
      128
    );
    ctx.bezierCurveTo(
      157,
      128,
      165,
      128,
      172,
      128
    );
    ctx.stroke();

    const outerRail = ctx.createLinearGradient(
      54,
      0,
      92,
      0
    );

    outerRail.addColorStop(0, "#48566b");
    outerRail.addColorStop(0.28, "#f7fbff");
    outerRail.addColorStop(0.55, "#8e9caf");
    outerRail.addColorStop(1, "#303a49");

    ctx.strokeStyle = outerRail;
    ctx.lineWidth = 7;

    ctx.beginPath();
    ctx.moveTo(61, 1005);
    ctx.lineTo(61, 320);
    ctx.bezierCurveTo(
      61,
      220,
      96,
      125,
      156,
      97
    );
    ctx.stroke();

    ctx.strokeStyle = "#d9e5f3";
    ctx.lineWidth = 6;

    ctx.beginPath();
    ctx.moveTo(91, 1005);
    ctx.lineTo(91, 340);
    ctx.bezierCurveTo(
      91,
      250,
      112,
      178,
      153,
      143
    );
    ctx.bezierCurveTo(
      160,
      137,
      166,
      132,
      172,
      128
    );
    ctx.stroke();

    /*
     * 発射ハンマー部分。
     */
    ctx.fillStyle = "#263348";
    ctx.strokeStyle = "#d8e4f2";
    ctx.lineWidth = 5;

    ctx.beginPath();
    ctx.arc(76, 1012, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f4c95d";
    ctx.beginPath();
    ctx.arc(76, 1012, 8, 0, Math.PI * 2);
    ctx.fill();

    /*
     * 盤面への放出方向。
     */
    ctx.strokeStyle = "rgba(255, 220, 110, 0.8)";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(172, 128);
    ctx.lineTo(208, 126);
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