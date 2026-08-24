# Python 腳本使用說明

> MotionLab 3D 匯出時會附帶一份 `<檔名>_plot.py` 腳本,讓你在 MotionLab 之外
> 用 Python + matplotlib 重新產生 3D 軌跡圖,並可疊加你自己準備的「理論值」做比較。

---

## 1. 匯出後會得到的檔案

執行軟體中的「匯出」(Ctrl+E) 後,你會在指定資料夾看到 5 個檔案:

```
trajectory_3d.motionlab3d      ← 專案存檔(下次用 MotionLab 3D 重新開啟)
trajectory_3d.csv              ← 主資料,給外部工具使用
trajectory_3d_plot.py          ← 本說明書要用的 Python 腳本
trajectory_3d_3d.png           ← 軟體中當下視角的 3D 截圖
trajectory_3d_3d_4views.png    ← 頂/正/側/等角四視角合併圖
```

---

## 2. 安裝 Python 環境

如果你還沒裝 Python:

1. 到 https://www.python.org/downloads/ 下載 Python 3.10 或更新版本
2. 安裝時 **勾選「Add Python to PATH」**
3. 開啟命令提示字元 (cmd) 或 PowerShell

安裝必要套件(只需要一次):

```
pip install pandas matplotlib numpy
```

> 在 Windows 若 pip 不可用,試 `py -m pip install pandas matplotlib numpy`

---

## 3. 執行腳本(只看量測值)

把腳本和 CSV 放在同一個資料夾,在該資料夾下執行:

```
python trajectory_3d_plot.py
```

會跳出一個可旋轉的 3D 視窗,並在同個資料夾產生 `trajectory_3d_plot.png`。

---

## 4. 加入理論值對照(本腳本的重點功能)

### 4.1 準備理論 CSV

新增一個檔案 `theory.csv`,放在和 `trajectory_3d.csv` **同一個資料夾**。
欄位至少要有 `t, X, Y, Z`(秒、公尺):

```csv
t,X,Y,Z
0.000,0.000,0.000,1.500
0.033,0.150,0.080,1.495
0.067,0.300,0.160,1.485
...
```

理論值的 `t` 不需要跟量測值完全相同 — 腳本會用線性內插自動對齊到量測時間點。

### 4.2 重新執行腳本

```
python trajectory_3d_plot.py
```

3D 圖上會出現:
- **藍色實線**:量測軌跡(MotionLab 融合後的 X, Y, Z)
- **紅色虛線**:你提供的理論軌跡

且終端機會印出:

```
Theory comparison: RMS distance error = 0.0123 m
                   max distance error = 0.0345 m
```

如果想關閉理論比對,把 `theory.csv` 改名或刪除即可,腳本會自動跳過。

---

## 5. 從哪裡得到理論 CSV?

幾個常見方法:

### 方法 A:用 Excel 算公式產生
新增一個工作表,A 欄填 t (例如 0, 0.033, 0.067...),B/C/D 欄填:

```
B2 (X) = $V0_X * A2
C2 (Y) = $V0_Y * A2
D2 (Z) = $Z0 - 0.5 * 9.8 * A2 * A2
```

(以斜拋為例,把 `$V0_X`、`$V0_Y`、`$Z0` 換成實際初始條件)

完成後 **另存新檔 → CSV (逗號分隔)**,命名為 `theory.csv`。

### 方法 B:用 Python 算
另寫一支小腳本:

```python
import numpy as np, pandas as pd
t = np.linspace(0, 1.0, 50)
v0x, v0y, z0, g = 1.5, 0.8, 1.5, 9.8
pd.DataFrame({
    "t": t,
    "X": v0x * t,
    "Y": v0y * t,
    "Z": z0 - 0.5 * g * t * t,
}).to_csv("theory.csv", index=False)
```

### 方法 C:從另一次實驗的量測值
直接拿另一次量測的 `trajectory_3d.csv` 改名為 `theory.csv` 即可,
就能和當前實驗對照(例如不同初速、不同物體)。

---

## 6. 客製化腳本

腳本是一般 Python 檔,你可以自由修改:

| 想做什麼 | 改哪裡 |
|---|---|
| 換顏色 | `color="#1f6fdc"` 與 `color="#c4392f"` |
| 換 marker 大小 | `s=10` |
| 加標題 | `ax.set_title("...")` |
| 改成黑底 | `plt.style.use("dark_background")` |
| 算更多統計 | 在 `dist = np.sqrt(...)` 之後加 |
| 輸出 SVG | 把 `savefig(..., dpi=150)` 換成 `savefig("out.svg")` |

---

## 7. 常見問題

**Q: 執行後跳「ModuleNotFoundError: No module named 'pandas'」**
A: 還沒裝套件,執行 `pip install pandas matplotlib numpy`。

**Q: 圖出來但比例怪怪的(Z 軸被壓扁)**
A: 你的物體在 XY 範圍很大,但 Z 範圍很小,matplotlib 預設等比例。
腳本已嘗試 `set_box_aspect`,若仍不滿意可自行設定:
```python
ax.set_box_aspect((1, 1, 1))   # 強制立方體
```

**Q: 想要互動式網頁版而不是 matplotlib 視窗**
A: 把 import 換成 plotly:
```python
import plotly.graph_objects as go
fig = go.Figure([
    go.Scatter3d(x=meas["X"], y=meas["Y"], z=meas["Z"],
                 mode="lines+markers", name="Measured"),
    go.Scatter3d(x=theory["X"], y=theory["Y"], z=theory["Z"],
                 mode="lines", name="Theory", line=dict(dash="dash")),
])
fig.show()
```

**Q: 我想用 MATLAB / Origin / GeoGebra 做這件事可以嗎?**
A: CSV 是通用格式,以下都能直接讀:
- **MATLAB**: `data = readtable("trajectory_3d.csv");` 然後 `plot3(data.X, data.Y, data.Z)`
- **Origin Pro**: 拖檔進工作簿,選欄位,Plot → 3D → 3D Scatter / Line
- **GeoGebra 3D**: 在 CAS 視窗一行 `(X, Y, Z)` 一筆貼上,或用「試算表 → 3D 點」

---

## 8. CSV 欄位說明

匯出的 CSV 開頭有 `# ` 註解列(腳本會自動跳過),欄位:

| 欄位 | 意義 | 單位 |
|---|---|---|
| `t` | 時間(以同步幀為原點) | 秒 |
| `X, Y, Z` | 融合校正後的 3D 位置 | 公尺 |
| `vx, vy, vz, speed` | 速度向量及大小 | 公尺/秒 |
| `ax, ay, az, accel` | 加速度向量及大小 | 公尺/秒² |
| `zA_raw, zB_raw` | 兩相機原始 Z 量測 | 公尺 |
| `zA_corr, zB_corr` | 校正後 Z(融合前) | 公尺 |
| `z_resid` | `zA_corr - zB_corr`,殘差 | 公尺 |
| `xA_raw, yB_raw` | 校正前 X / Y 原始量測 | 公尺 |

CSV 開頭的 `# alpha_parallax_A: ...` 等註解列保留了融合參數,
方便你日後追溯「這份資料是用什麼校正參數算出來的」。

---

## 9. 如果只想用 Excel 看 2D 誤差圖

CSV 在 Excel 開啟後,你可以:

1. 選 `t` 欄和 `z_resid` 欄 → 插入散布圖 → 看「兩相機 Z 不一致量隨時間變化」
2. 選 `t` 欄和 `speed` 欄 → 速度時間圖
3. 選 `X` 欄和 `Y` 欄 → 俯視軌跡(XY 平面投影)

雖然 Excel 沒辦法畫真正的 3D 軌跡,但這幾種 2D 投影圖也能看出許多資訊。
真正的 3D 圖請用本腳本 + matplotlib。
