# MotionLab 3D Workbench

雙視角 3D 運動分析工具。輸入兩支正交視角影片(XZ + YZ),各自做 2D 追蹤,
後台用「Z 軸冗餘自校正」把兩條軌跡融合成 3D `(X, Y, Z)(t)`,**不需要任何相機參數**。

專案採 Electron + FFmpeg 架構，完整原始碼以 MIT License 公開。

---

## 快速開始

```text
npm ci
npm start
```

原始碼 repository 不直接放入 101 MB 的第三方 `ffmpeg.exe`。請將 Windows
FFmpeg 放到 `ffmpeg/bin/ffmpeg.exe`，或加入系統 `PATH`；完整可攜版已包含
FFmpeg，可由 [GitHub Releases](https://github.com/changyi123456/MotionLab/releases) 下載。

FFmpeg 為 LGPL/GPL 授權,授權條款見 `FFMPEG-NOTICE.md` 與 `LICENSE-NOTICE.md`。

---

## 工作流程

```
1. 用兩台相機同步拍攝同一個物體:
     相機 A 正對物體拍攝 XZ 平面(光軸沿 +Y)
     相機 B 正對物體拍攝 YZ 平面(光軸沿 +X)
     ※ 兩部相機畫面共同看到 Z 軸 ← 這是融合的關鍵

2. 在 MotionLab 3D Workbench:
     - 載入相機 A 影片(會自動用 FFmpeg 抽幀)
     - 載入相機 B 影片
     - 各自設定原點、比例尺(用同一根校正棒最好)
     - 各自設定同步幀(例如球落地的那一幀)
     - 各自追蹤同一個物體（手動點選或樣板自動追蹤）
     - 按「執行 3D 融合」→ 得到校正參數與品質指標
     - 切到「3D 軌跡圖」→ 拖曳旋轉、滾輪縮放

3. 匯出(Ctrl+E):
     trajectory_3d.motionlab3d        ← 專案存檔
     trajectory_3d.csv                ← 主資料(給外部工具)
     trajectory_3d_plot.py            ← Python 啟動腳本
     trajectory_3d_3d.png             ← 軟體中視角截圖
     trajectory_3d_3d_4views.png      ← 頂/正/側/等角四視角
```

---

## 文件

- [`docs/Z_AXIS_FUSION.md`](docs/Z_AXIS_FUSION.md) — Z 軸融合運算原理(數學細節、識別性、限制)
- [`docs/PYTHON_SCRIPT_USAGE.md`](docs/PYTHON_SCRIPT_USAGE.md) — 匯出後的 Python 腳本怎麼用、如何疊加理論值

軟體內也可以從 Help 選單直接打開這兩份文件。

---

## 專案結構

```
motionlab-3d-desktop/
├── package.json
├── README.md
├── index.html
├── styles.css
├── docs/
│   ├── Z_AXIS_FUSION.md
│   └── PYTHON_SCRIPT_USAGE.md
├── electron/
│   ├── main.cjs        ← Electron 主程序、雙視角 FFmpeg 抽幀、檔案對話框
│   └── preload.cjs     ← contextBridge 安全 IPC
└── src/
    ├── app.js          ← UI 控制 + 雙視角追蹤 + 同步流程
    ├── centroid.js     ← 色塊中心與亞像素智慧吸附
    ├── demo.js         ← 內建示範軌跡
    ├── fusion.js       ← Z 軸自校正(α、β、scale、offset)+ 融合
    ├── plot3d.js       ← 純 Canvas 3D 繪圖器(orbit/zoom/4-view 截圖)
    └── export.js       ← CSV / Python 腳本 / .motionlab3d 專案存檔
```

---

## 為什麼不需要相機參數?

傳統 stereo 3D 重建需要焦距、鏡頭內參、相機外參;對教學用途門檻太高。

本工具利用 **「兩部相機都看到 Z 軸,結果應該相等」** 這個物理約束,
從資料本身解出視差校正參數 `(α, β)` 與兩相機座標對齊參數 `(scale, offset)`,
完全不需要事先標定。

數學細節請見 [`docs/Z_AXIS_FUSION.md`](docs/Z_AXIS_FUSION.md)。

---

## 限制

- 目前以單一質點為主；自動追蹤仍應逐幀檢查並手動修正誤點
- 沒有處理鏡頭桶形畸變,廣角鏡誤差會較大
- 物體必須在 X、Y 軸都有可觀位移,視差校正才能識別出來
- 兩部影片必須有時間重疊範圍,且使用者需手動指定同步幀

詳見原理文件第 6、9 節。

---

## 與 motionlab-desktop 的關係

本專案以 motionlab-desktop 為設計參考(FFmpeg 抽幀策略、Electron 殼結構、暗/淺主題 CSS 變數),
但**完整獨立運作**,不需要 motionlab-desktop 也能跑。專案檔格式不相容:本工具用 `.motionlab3d` 副檔名。

---

## License

MotionLab 原始碼以 repository 根目錄的 [MIT License](../../LICENSE) 授權。
FFmpeg 及其編解碼器仍依 FFmpeg 建置本身的 LGPL/GPL 條款授權。
