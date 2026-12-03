"""
LEGO-Style Engineering Construction Manual Generator for 澎湖嵵裡國小風雨球場
Generates a print-ready A4-Landscape HTML & PDF instruction booklet with:
  - Cover Page (Set #A5-SHILI-156K)
  - 5-Bag Categorized Parts Inventory (Civil, Main Steel, Tie Beams/Bracing, Platform/Purlins, Envelope/Bolts)
  - Non-Uniform Column Grid Map (5.0 / 5.0 / 5.5 / 5.5 / 5.5 / 5.0 m x 22.0 m)
  - Steps 1..9 LEGO-style Assembly Spreads with Blender 5.3 3D Renders (New Parts Highlighted in Orange)
  - Macro Joint Details & Bolt Torque Table + Final Handover Checklist
"""

import base64
import os
import subprocess

IMG_DIR = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_lego_renders"
OUT_HTML = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_lego_manual.html"
OUT_PDF = r"c:\Users\user\Desktop\YRPM\澎湖嵵裡國小風雨球場_樂高式土木鋼構組裝施工說明書.pdf"
EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def img_b64(fname: str) -> str:
    path = os.path.join(IMG_DIR, fname)
    with open(path, "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode("ascii")


BAGS = [
    {
        "bag": "袋 1",
        "color": "#0284c7",
        "title": "土木與連續基礎工程（開挖・PC・地梁・柱腳預埋）",
        "items": [
            ("PC-1/5", "100mm PC 打底層 (-0.70~-0.80m)", "140 kg/cm² 素混凝土", "2 條 (33.5m)"),
            ("GB-1/5", "連續基礎地梁 (800×700mm, GL-0.70m)", "280 kg/cm² RC + 雙層配筋", "2 條 (33.5m)"),
            ("GR-50", "柱底 50mm 無收縮水泥砂漿灌漿墊層", "高流動無收縮砂漿", "14 處"),
            ("BP-A", "柱腳底板 PL20×500×500 + H=100mm 十字加勁肋", "SN400B / SS400 熱浸鍍鋅", "14 組"),
            ("AB-M20", "柱腳化學錨栓 M20×170L (含平/彈簧華司與螺帽)", "SUS304 / A325 級", "112 支 (8支/柱)"),
        ],
    },
    {
        "bag": "袋 2",
        "color": "#ea580c",
        "title": "主鋼柱與 22m 大跨距雙坡主斜梁（7 榀剛構門架）",
        "items": [
            ("SC1~SC7", "主鋼柱 RH300×300×10×15 (簷高 7.0m)", "SN400B 熱浸鍍鋅", "14 支 (軸1&5各7支)"),
            ("SG1~SG6", "22m 雙坡主斜梁 RH400×200×8×13 (坡度 6°)", "SN400B 含3,668mm屋脊加腋", "14 支 (左右各7支)"),
            ("JT-BB", "柱頂剛接蓋板 B-B：PL16×300×502 + 腹板肋 PL8×96", "SN400B", "14 組"),
            ("JT-CC", "屋脊接合板 C-C：PL19×380×682 + 下翼貼板 PL16×200×458", "SN400B", "7 組"),
            ("BLT-M20", "主構架高強度螺栓 M20×80L (112) & M20×70L (168)", "F10T / A325 高強度螺栓", "280 顆"),
        ],
    },
    {
        "bag": "袋 3",
        "color": "#059669",
        "title": "縱向繫梁、抗風梁、屋面次梁與 Ø16 交叉風拉桿",
        "items": [
            ("E1 / E3", "5.0m 跨縱向主繫梁 RH300×150×6.5×9 (A-B/B-C/F-G)", "SN400B", "9 支"),
            ("E2 / E4", "5.5m 跨縱向主繫梁 RH300×150×6.5×9 (C-D/D-E/E-F)", "SN400B", "9 支"),
            ("CP1 / CP2", "屋面縱向次梁 RH250×125×6×9 (5.0m×6 + 5.5m×6)", "SN400B", "12 支"),
            ("CP3 / CP4", "+6.0m 抗風縱梁 RH250×125×6×9 (軸1&5兩側)", "SN400B", "12 支"),
            ("JT-ST", "腹板魚尾剪力板 PL10×120×260 (E) / PL10×120×200 (CP)", "配 M20×60L 螺栓", "84 組"),
            ("WR-16", "屋面 Ø16 交叉風拉桿 + 扇形隅板 + 花籃緊迫器", "A36 圓鋼 (A-B/C-D/F-G跨)", "24 支"),
            ("OR-CB", "南北山牆懸挑牛腿 (10) + 繫桿 (8) + 轉角斜撐 (4)", "SN400B", "22 支"),
        ],
    },
    {
        "bag": "袋 4",
        "color": "#7c3aed",
        "title": "+4.5m 懸挑設備平台與 29 排 C150 屋面檁條",
        "items": [
            ("F1~F5", "+4.5m 懸挑平台托梁/縱梁 RH150×75×5×7 (5.0×1.5m)", "SN400B 軸5 A~B跨", "5 支"),
            ("BR1", "+4.5m 平台 45° 斜撐 RH150×75×5×7 + PL10×80 耳板", "SN400B", "2 支"),
            ("D21/D22", "+4.5m 設備平台鍍鋅防滑鋪板 & 欄杆", "熱浸鍍鋅花紋鋼板", "1 式 (7.5 m²)"),
            ("PP4", "+4.5m 逆變器掛架 C150×50×20×3.2 + 2-M12×80L", "K35 鎂鋁鋅", "4 支"),
            ("PP-01~29", "屋面連續檁條 C150×50×20×3.2 (全長 36.3m)", "K35 鎂鋁鋅鋼", "29 排"),
            ("CL-203", "C鋼檁托座 L105×70×4.5 (單接110mm/續接220mm)", "配 M12×25L 螺栓", "203 組"),
        ],
    },
    {
        "bag": "袋 5",
        "color": "#b45309",
        "title": "屋面浪板、285 片模組、安全爬梯、母索與球場復原",
        "items": [
            ("DECK", "屋面壓型浪板 (左坡+右坡, 36.3m × 24.2m)", "耐海風抗蝕烤漆浪板", "878 m²"),
            ("RAIL/CL", "40×40 鋁擠軌道 + L型腳座 + EPDM墊片 + 中49/側42壓塊", "陽極鋁合金 + SUS304", "1 式"),
            ("PV-550", "同昱 GTEC-550G9B6C 單晶模組 (左8右7 × 19列)", "550 Wp (總計 156.75 kWp)", "285 片"),
            ("MEP-INV", "50kW 併網型逆變器 (掛載於軸5 A~B +4.5m平台)", "三相併網", "3 台"),
            ("SAFE", "護籠爬梯 + 屋面 SUS304 雙索安全母索 (50/100cm)", "SUS304 不鏽鋼", "1 式"),
            ("PAD-14", "籃球場主柱防撞護墊 (14柱) + 籃球架/壓克力標線復原", "高密度泡棉護套", "14 組"),
        ],
    },
]


STEPS = [
    {
        "num": 1,
        "bag": "袋 1",
        "bag_color": "#0284c7",
        "title": "開挖放樣、100mm PC 打底與 800×700mm 連續基礎地梁",
        "img": "step_01_civil_gradebeam.png",
        "parts": [
            ("PC-1/5", "100mm PC 打底層", "× 2 條"),
            ("GB-1/5", "800×700 RC 連續地梁", "× 2 條"),
            ("配筋", "地梁主筋與箍筋綁紮", "× 1 式"),
        ],
        "sop": [
            "依柱網放樣圖精準測設軸 1 與軸 5 兩條地梁中心線（淨跨距 22.00 m，全長 31.50 m + 兩端各延伸 1.0 m）。",
            "開挖至 GL-0.80 m 夯實整平，澆置 100 mm 厚 PC 混凝土打底層作為放樣工作面。",
            "於 PC 面上彈墨線標記 A~G 七條非等距軸線（5.0 / 5.0 / 5.5 / 5.5 / 5.5 / 5.0 m），綁紮 800×700 mm 連續地梁鋼筋籠並組模澆置混凝土。",
        ],
        "warn": "⚠️ 軸距不是等距！C-D、D-E、E-F 中間三跨為 5.50 m，A-B、B-C、F-G 兩側三跨為 5.00 m；澆置前務必用全站儀二次覆核 14 處柱心座標（誤差 ≤ ±3 mm）。",
        "qc": ["☐ 22.00 m 跨距與對角線等長檢核", "☐ 混凝土試體取樣 (280 kg/cm²) 與養護", "☐ 地梁頂面高程誤差 ≤ ±5 mm"],
    },
    {
        "num": 2,
        "bag": "袋 1",
        "bag_color": "#0284c7",
        "title": "柱腳 8-M20×170L 化學錨栓植筋、PL20 底板與 50mm 灌漿墊層",
        "img": "step_02_baseplate_anchors.png",
        "parts": [
            ("BP-A", "PL20×500×500 + 十字肋", "× 14 組"),
            ("AB-M20", "M20×170L 化學錨栓", "× 112 支"),
            ("GR-50", "50mm 無收縮水泥砂漿", "× 14 處"),
        ],
        "sop": [
            "在地梁頂面依鋼柱樣板鑽孔清孔（吹氣→刷孔→再吹氣），注入環氧植筋膠後植入 8-M20×170L 錨栓（每柱 8 支）。",
            "待植筋膠完全硬化後，調整底部調平螺帽至設計高程 GL+0.050 m，置入 PL20×500×500 底板（含 H=100 mm 十字立式加勁肋）。",
            "鋼柱吊裝校正完成後，於底板下方 50 mm 縫隙灌注高流動無收縮水泥砂漿，確保柱底全面承壓無空隙。",
        ],
        "warn": "⚠️ 澎湖海風鹽害高！所有外露 M20 錨栓與平/彈簧華司必須確認為熱浸鍍鋅或 SUS304，且底板十字肋不得阻擋扳手鎖固空間。",
        "qc": ["☐ 14 座柱底高程水準儀全數複測", "☐ 錨栓拉拔測試合格", "☐ 50mm 無收縮砂漿飽滿無蜂窩"],
    },
    {
        "num": 3,
        "bag": "袋 2",
        "bag_color": "#ea580c",
        "title": "吊裝 14 支主鋼柱 SC1~SC7（RH300×300×10×15）",
        "img": "step_03_columns_sc.png",
        "parts": [
            ("SC1", "RH300×300 (C5~F5)", "× 4 支"),
            ("SC2", "RH300×300 (B1~F1)", "× 5 支"),
            ("SC3~SC7", "端跨/平台專用柱", "× 5 支"),
        ],
        "sop": [
            "依編號清點 14 支主鋼柱（SC1~SC7 翼板耳板開孔位置不同，特別注意軸 5 A~B 跨 SC7/SC5 帶有 +4.5 m 設備平台托座！）。",
            "由 25T 起重機逐支吊立於柱腳錨栓上，立即套入平華司、彈簧華司並初鎖 8 顆 M20 螺帽。",
            "以雙向經緯儀校正每支鋼柱垂直度（偏差 ≤ H/1000 ≈ 7 mm），並架設臨時拉索穩固後始得脫鉤。",
        ],
        "warn": "⚠️ 嚴禁混裝 SC1~SC7！軸 5 的 A5（SC7）與 B5（SC5）在 +4.5 m 高度預焊有平台接頭，務必先核對鋼柱編號鋼印再起吊。",
        "qc": ["☐ 14 支 SC 編號與軸線 100% 對應", "☐ 柱身雙向垂直度 ≤ 7 mm", "☐ 柱腳 8-M20 螺帽全數鎖固"],
    },
    {
        "num": 4,
        "bag": "袋 2",
        "bag_color": "#ea580c",
        "title": "地面預組 22m 雙坡主斜梁 SG（含 3,668mm 屋脊加腋）並吊裝剛接",
        "img": "step_04_rafters_sg_ridge.png",
        "parts": [
            ("SG1~SG6", "RH400×200×8×13 主斜梁", "× 14 支"),
            ("JT-CC", "屋脊 PL19×380×682 + 下翼板", "× 7 組"),
            ("JT-BB", "柱頂剛接 PL16×300×502", "× 14 組"),
            ("BLT-M20", "M20×80L (112) & M20×70L (168)", "× 280 顆"),
        ],
        "sop": [
            "先在球場地面將左右兩支主斜梁（SG1+SG2）於屋脊處對接：鎖上 PL19×380×682 端板（16-M20×80L）與下翼貼板 PL16×200×458（8-M20×70L），形成完整 22 m 雙坡屋架。",
            "以兩點平衡吊具整體吊起 22 m 屋架，緩慢落位至軸 1 與軸 5 主柱頂端。",
            "高空作業車人員對齊柱頂剛接詳圖 B-B（PL16×300×502 雙層斜向蓋板），貫穿鎖固 8-M20×70L 高強度螺栓。",
        ],
        "warn": "⚠️ 屋脊處 3,668 mm 變斷面加腋必須朝下！且第一榀（軸 A）與第二榀（軸 B）屋架吊裝完成後，須立即銜接 Step 5 縱向繫梁形成穩定空間盒體，不可單榀懸空過夜。",
        "qc": ["☐ 屋脊 16-M20×80L + 8-M20×70L 初/終鎖", "☐ 柱頂 B-B 8-M20×70L 扭力檢核", "☐ 屋脊高程一致無波浪起伏"],
    },
    {
        "num": 5,
        "bag": "袋 3",
        "bag_color": "#059669",
        "title": "安裝縱向主繫梁 E1~E4、屋面次梁 CP1~CP2 與 +6.0m 抗風縱梁 CP3~CP4",
        "img": "step_05_tiebeams_e_cp.png",
        "parts": [
            ("E1 / E3", "5.0m RH300×150 繫梁", "× 9 支"),
            ("E2 / E4", "5.5m RH300×150 繫梁", "× 9 支"),
            ("CP1~CP4", "RH250×125 次梁/抗風梁", "× 24 支"),
            ("JT-ST", "腹板魚尾剪力板 PL10", "× 84 組"),
        ],
        "sop": [
            "將 5.0 m 長的 E1/E3 與 CP1/CP3 安裝於 A-B、B-C、F-G 三跨；5.5 m 長的 E2/E4 與 CP2/CP4 安裝於 C-D、D-E、E-F 三跨。",
            "先裝屋脊線（G3）的 E1/E2 與兩側柱頂（G1/G5）的 E3/E4，透過腹板魚尾板 PL10×120×260 鎖固 4-M20×60L。",
            "再依序裝設坡面中央（G2/G4）的 CP1/CP2 與 +6.0 m 高度的抗風縱梁 CP3/CP4，透過 PL10×120×200 鎖固 3-M20×60L。",
        ],
        "warn": "⚠️ 5.0 m 與 5.5 m 構件外觀極為相似！進場分區堆放時請用噴漆標示長度（5.0m 藍標 / 5.5m 橘標），避免高空吊錯跨距浪費吊車工時。",
        "qc": ["☐ 5.0m / 5.5m 跨距構件零錯置", "☐ 全部 84 組魚尾板螺栓終鎖畫線", "☐ 整體門架縱向直線度複測"],
    },
    {
        "num": 6,
        "bag": "袋 3",
        "bag_color": "#059669",
        "title": "張拉 24 支 Ø16 屋面交叉風拉桿、南北山牆牛腿與轉角斜撐",
        "img": "step_06_windrods_outriggers.png",
        "parts": [
            ("WR-16", "Ø16 交叉風拉桿+花籃", "× 24 支"),
            ("OR-10", "南北山牆懸挑牛腿", "× 10 支"),
            ("OT-08", "懸挑繫桿 + 4 支轉角斜撐", "× 12 支"),
        ],
        "sop": [
            "於 A~B、C~D、F~G 三個指定跨間的屋面斜梁間，將 Ø16 圓鋼風拉桿勾掛於四角扇形節點隅板。",
            "對稱轉動雙端六角花籃緊迫器（Turnbuckle），將交叉風拉桿拉緊至不垂弛、無過張（避免把門架拉偏）。",
            "於北側軸 A 與南側軸 G 外側加裝 10 支懸挑牛腿（使屋面總長由 31.5 m 延伸至 36.3 m）、8 支端繫桿與 4 支轉角斜撐。",
        ],
        "warn": "⚠️ 交叉風拉桿不可只拉緊單邊！必須 X 型兩支同步對稱微調，並以經緯儀監看主柱垂直度，調畢鎖緊防鬆螺帽。",
        "qc": ["☐ A-B / C-D / F-G 三跨共 24 支拉桿張緊", "☐ 花籃緊迫器防鬆螺帽鎖死", "☐ 南北山牆懸挑端齊平對齊"],
    },
    {
        "num": 7,
        "bag": "袋 4",
        "bag_color": "#7c3aed",
        "title": "組裝軸 5（A~B 跨）+4.5m 懸挑設備平台（5.0m × 1.5m）與逆變器掛架",
        "img": "step_07_platform_45m.png",
        "parts": [
            ("F1~F5", "RH150×75 平台托梁/縱梁", "× 5 支"),
            ("BR1", "45° 斜撐 RH150×75", "× 2 支"),
            ("D21/D22", "5.0×1.5m 防滑鋪板", "× 1 式"),
            ("PP4", "C150 設備掛架", "× 4 支"),
        ],
        "sop": [
            "於軸 5 的 A5 與 B5 主柱 +4.5 m 處，透過 PL10×150（2-M16）安裝懸挑托梁與縱梁（F1~F5）。",
            "於托梁下方安裝兩支 45° 斜撐 BR1（RH150×75×5×7），以 PL10×80 耳板鎖固於主柱翼板，確保懸挑平台剛性。",
            "鋪設 D21/D22 防滑鍍鋅鋼板並鎖固 4 支 PP4 設備掛架（C150×50×20×3.2 + 2-M12×80L 鎖柱），預備後續掛載 3 台 50kW 逆變器。",
        ],
        "warn": "⚠️ 務必先鎖好 45° 斜撐 BR1 再放上重型鋪板與逆變器！平台邊緣須同步裝設安全護欄。",
        "qc": ["☐ 平台高程 GL+4.50 m 水平校正", "☐ BR1 斜撐耳板螺栓終鎖", "☐ PP4 掛架間距符合逆變器背板孔距"],
    },
    {
        "num": 8,
        "bag": "袋 4",
        "bag_color": "#7c3aed",
        "title": "安裝 203 組 L105×70 C 鋼檁托與 29 排 C150×50 連續屋面檁條",
        "img": "step_08_purlins_29rows.png",
        "parts": [
            ("CL-203", "L105×70×4.5 檁托座", "× 203 組"),
            ("PP-01~29", "C150×50×20×3.2 檁條", "× 29 排"),
            ("M12", "M12×25L 檁托螺栓組", "× 406 顆"),
        ],
        "sop": [
            "依詳圖 E-E / F-F 在 7 榀主斜梁上翼板全數焊裝/鎖固 203 組 L105×70×4.5 角鐵檁托座（端跨單接 110 mm、中間續接 220 mm）。",
            "由兩側簷口往屋脊依序鋪設共 29 排 C150×50×20×3.2（K35 鎂鋁鋅）屋面檁條，全長貫穿 36.3 m 含南北山牆懸挑。",
            "每處檁托以 M12×25L 螺栓確實鎖固於 C 型鋼腹板，確保全屋面檁條頂面共平面。",
        ],
        "warn": "⚠️ C 型鋼開口方向請全坡統一朝向屋脊（上坡側），避免積水積塵；續接處搭接長度須達 220 mm 並雙排鎖固。",
        "qc": ["☐ 全屋面 29 排檁條間距均勻共面", "☐ 203 組檁托 M12×25L 全數鎖固", "☐ 全部鋼構補漆防鏽（富鋅漆）完成"],
    },
    {
        "num": 9,
        "bag": "袋 5",
        "bag_color": "#b45309",
        "title": "屋面浪板、285 片模組、安全爬梯母索、逆變器與 14 柱防撞墊竣工",
        "img": "step_09_roof_pv_mep_done.png",
        "parts": [
            ("DECK", "屋面壓型鋼板 878 m²", "× 2 坡"),
            ("PV-550", "同昱 550W 模組 (左8右7)", "× 285 片"),
            ("SAFE/INV", "護籠梯・雙母索・3台50kW", "× 1 式"),
            ("PAD-14", "籃球場主柱防撞護墊", "× 14 組"),
        ],
        "sop": [
            "鋪設左右雙坡壓型浪板（36.3 m × 24.2 m），浪峰處配 EPDM 黑色防水墊片鎖固自攻釘與 L 型高腳座，安裝 40×40 側開鋁擠軌道。",
            "鋪設 285 片同昱 550 Wp 模組（左坡 8 列 + 右坡 7 列 × 19 行 = 156.75 kWp），以 U 型中壓塊 49mm 與 Z 型側壓塊 42mm 鎖固。",
            "安裝西南角護籠爬梯、屋面 SUS304 雙索安全母索（50/100cm）、+4.5 m 平台 3 台 50kW 逆變器，最後包覆 14 支主柱防撞護墊並復原籃球場啟用！",
        ],
        "warn": "⚠️ 浪板鎖固嚴禁鎖在波谷！所有高空模組與母索作業人員皆須全程勾掛背負式安全帶。",
        "qc": ["☐ 285 片模組串列 Voc/絕緣測試合格", "☐ 屋面淋水試驗無滲漏", "☐ 14 支主柱防撞墊與籃球場復原驗收"],
    },
]


def build_html() -> str:
    cover_img = img_b64("step_00_cover.png")
    detail_img = img_b64("detail_ridge_coltop.png")

    # Build Bags Inventory HTML
    bags_html = ""
    for b in BAGS:
        rows = "".join(
            f"<tr><td class='code'>{c}</td><td>{desc}</td><td class='mat'>{mat}</td><td class='qty'>{qty}</td></tr>"
            for c, desc, mat, qty in b["items"]
        )
        bags_html += f"""
        <div class="bag-card">
          <div class="bag-header" style="background:{b['color']}">
            <span class="bag-pill">{b['bag']}</span>
            <span class="bag-title">{b['title']}</span>
          </div>
          <table class="parts-tbl">
            <thead><tr><th style="width:14%">料號</th><th style="width:46%">零件名稱與規格</th><th style="width:24%">材質/等級</th><th style="width:16%">數量</th></tr></thead>
            <tbody>{rows}</tbody>
          </table>
        </div>
        """

    # Build Step 1..9 Spreads
    steps_html = ""
    for s in STEPS:
        img_uri = img_b64(s["img"])
        parts_chips = "".join(
            f"""<div class="part-chip">
                  <div class="chip-top"><span class="chip-code">{code}</span><span class="chip-qty">{qty}</span></div>
                  <div class="chip-desc">{desc}</div>
                </div>"""
            for code, desc, qty in s["parts"]
        )
        sop_lis = "".join(f"<li>{line}</li>" for line in s["sop"])
        qc_lis = "".join(f"<div>{q}</div>" for q in s["qc"])

        steps_html += f"""
        <section class="page step-page">
          <div class="step-topbar">
            <div class="step-badge" style="background:{s['bag_color']}">STEP {s['num']}</div>
            <div class="step-bag-tag" style="border-color:{s['bag_color']};color:{s['bag_color']}">{s['bag']}</div>
            <div class="step-heading">{s['title']}</div>
            <div class="step-page-num">澎湖嵵裡國小風雨球場 ｜ {s['num']} / 9</div>
          </div>

          <div class="step-main">
            <div class="parts-box">
              <div class="parts-box-title" style="background:{s['bag_color']}">🧱 本步驟所需零件箱</div>
              <div class="parts-box-body">
                {parts_chips}
                <div class="legend-note">
                  <span class="dot-orange"></span> 亮橘色＝本步驟新增組裝構件<br/>
                  <span class="dot-gray"></span> 冷灰色＝前步驟已完成結構
                </div>
              </div>
            </div>
            <div class="render-frame">
              <img src="{img_uri}" alt="Step {s['num']}" />
            </div>
          </div>

          <div class="step-bottom">
            <div class="bottom-col sop-col">
              <div class="col-title">🔧 現場組裝步驟 (SOP)</div>
              <ol>{sop_lis}</ol>
            </div>
            <div class="bottom-col warn-col">
              <div class="col-title">⚠️ 防呆與施工關鍵提醒</div>
              <p>{s['warn']}</p>
            </div>
            <div class="bottom-col qc-col">
              <div class="col-title">✅ 現場品管簽核</div>
              <div class="qc-list">{qc_lis}</div>
            </div>
          </div>
        </section>
        """

    html = f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<title>澎湖嵵裡國小風雨球場｜樂高式土木鋼構組裝施工說明書</title>
<style>
  @page {{
    size: A4 landscape;
    margin: 0;
  }}
  * {{ box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }}
  body {{
    margin: 0; padding: 0;
    font-family: "Microsoft JhengHei", "Noto Sans TC", "Segoe UI", sans-serif;
    color: #0f172a;
    background: #ffffff;
  }}
  .page {{
    width: 297mm;
    height: 210mm;
    padding: 9mm 11mm;
    page-break-after: always;
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: #ffffff;
  }}
  /* Cover Page */
  .cover-page {{
    background: linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #0f172a 100%);
    color: #fff;
    padding: 12mm 14mm;
  }}
  .cover-strip {{
    display: flex; justify-content: space-between; align-items: center;
    border-bottom: 3px solid #f97316; padding-bottom: 5mm; margin-bottom: 6mm;
  }}
  .lego-logo {{
    background: #dc2626; color: #fff; font-weight: 900; font-size: 16pt;
    padding: 3mm 6mm; border-radius: 4px; letter-spacing: 1px;
    border: 2px solid #facc15;
  }}
  .set-code {{
    font-family: Consolas, monospace; font-size: 13pt; font-weight: 800;
    color: #facc15; background: rgba(255,255,255,0.08); padding: 2.5mm 5mm; border-radius: 6px;
  }}
  .cover-body {{ display: flex; gap: 10mm; flex: 1; align-items: center; }}
  .cover-left {{ width: 42%; display: flex; flex-direction: column; gap: 4mm; }}
  .cover-kicker {{ color: #fb923c; font-weight: 800; font-size: 11pt; letter-spacing: 2px; }}
  .cover-title {{ font-size: 26pt; font-weight: 900; line-height: 1.22; margin: 0; }}
  .cover-sub {{ font-size: 11.5pt; color: #cbd5e1; line-height: 1.55; margin: 0; }}
  .cover-specs {{
    display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-top: 2mm;
  }}
  .spec-pill {{
    background: rgba(255,255,255,0.08); border-left: 4px solid #f97316;
    padding: 2.5mm 3.5mm; border-radius: 4px;
  }}
  .spec-pill b {{ display: block; font-size: 12pt; color: #facc15; }}
  .spec-pill span {{ font-size: 8.5pt; color: #cbd5e1; }}
  .cover-right {{
    width: 58%; background: #fff; border-radius: 10px; padding: 3mm;
    box-shadow: 0 12px 30px rgba(0,0,0,0.45);
  }}
  .cover-right img {{ width: 100%; height: auto; border-radius: 6px; display: block; }}
  .cover-footer {{
    margin-top: 4mm; display: flex; justify-content: space-between; font-size: 8.5pt; color: #94a3b8;
    border-top: 1px solid rgba(255,255,255,0.15); padding-top: 3mm;
  }}

  /* Inventory Pages */
  .sec-header {{
    display: flex; justify-content: space-between; align-items: center;
    border-bottom: 3px solid #0f172a; padding-bottom: 2.5mm; margin-bottom: 4mm;
  }}
  .sec-header h2 {{ margin: 0; font-size: 16pt; font-weight: 900; }}
  .sec-header span {{ font-size: 9pt; color: #475569; font-weight: 700; }}
  .bags-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; flex: 1; }}
  .bag-card {{
    border: 1.5px solid #cbd5e1; border-radius: 6px; overflow: hidden;
    display: flex; flex-direction: column;
  }}
  .bag-header {{
    color: #fff; padding: 1.8mm 3mm; display: flex; align-items: center; gap: 2.5mm; font-weight: 800; font-size: 9.5pt;
  }}
  .bag-pill {{
    background: rgba(0,0,0,0.28); padding: 0.6mm 2.2mm; border-radius: 99px; font-size: 8.5pt;
  }}
  .parts-tbl {{ width: 100%; border-collapse: collapse; font-size: 7.8pt; }}
  .parts-tbl th {{ background: #f1f5f9; text-align: left; padding: 1.2mm 2mm; border-bottom: 1px solid #cbd5e1; color: #334155; }}
  .parts-tbl td {{ padding: 1.15mm 2mm; border-bottom: 1px solid #e2e8f0; }}
  .parts-tbl td.code {{ font-family: Consolas, monospace; font-weight: 800; color: #0f172a; }}
  .parts-tbl td.mat {{ color: #475569; }}
  .parts-tbl td.qty {{ font-weight: 800; color: #c2410c; text-align: right; }}

  /* Grid Plan Page */
  .grid-wrap {{ display: flex; gap: 6mm; flex: 1; align-items: stretch; }}
  .grid-svg-box {{
    flex: 1.35; border: 2px solid #cbd5e1; border-radius: 8px; padding: 4mm;
    background: #f8fafc; display: flex; flex-direction: column; justify-content: center;
  }}
  .grid-notes {{
    flex: 0.85; display: flex; flex-direction: column; gap: 3.5mm;
  }}
  .info-box {{
    border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 3mm 4mm; background: #fff;
  }}
  .info-box h3 {{ margin: 0 0 2mm 0; font-size: 10.5pt; color: #0f172a; }}
  .info-box p, .info-box li {{ font-size: 8.5pt; line-height: 1.5; margin: 0; color: #334155; }}
  .info-box ul {{ margin: 0; padding-left: 4.5mm; }}

  /* Step Pages */
  .step-topbar {{
    display: flex; align-items: center; gap: 3mm;
    border-bottom: 2.5px solid #0f172a; padding-bottom: 2mm; margin-bottom: 3.5mm;
  }}
  .step-badge {{
    color: #fff; font-size: 14pt; font-weight: 900; padding: 1.2mm 4.5mm; border-radius: 6px;
  }}
  .step-bag-tag {{
    border: 2px solid; font-weight: 900; font-size: 9.5pt; padding: 0.8mm 3mm; border-radius: 99px;
  }}
  .step-heading {{ font-size: 13pt; font-weight: 900; flex: 1; }}
  .step-page-num {{ font-size: 8.5pt; color: #64748b; font-weight: 700; }}

  .step-main {{ display: flex; gap: 4mm; flex: 1; min-height: 0; }}
  .parts-box {{
    width: 26%; border: 2px solid #334155; border-radius: 8px; overflow: hidden;
    display: flex; flex-direction: column; background: #f8fafc;
  }}
  .parts-box-title {{
    color: #fff; font-weight: 800; font-size: 9.5pt; padding: 2mm 3mm;
  }}
  .parts-box-body {{ padding: 2.5mm; display: flex; flex-direction: column; gap: 2mm; flex: 1; }}
  .part-chip {{
    background: #fff; border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 1.8mm 2.5mm;
  }}
  .chip-top {{ display: flex; justify-content: space-between; align-items: center; }}
  .chip-code {{ font-family: Consolas, monospace; font-weight: 900; font-size: 9.5pt; color: #0f172a; }}
  .chip-qty {{
    background: #ffedd5; color: #c2410c; font-weight: 900; font-size: 8.5pt;
    padding: 0.3mm 2mm; border-radius: 4px;
  }}
  .chip-desc {{ font-size: 8pt; color: #475569; margin-top: 0.6mm; }}
  .legend-note {{
    margin-top: auto; font-size: 7.8pt; color: #475569; background: #e2e8f0;
    padding: 2mm; border-radius: 5px; line-height: 1.5;
  }}
  .dot-orange {{ display: inline-block; width: 8px; height: 8px; background: #f97316; border-radius: 2px; margin-right: 4px; }}
  .dot-gray {{ display: inline-block; width: 8px; height: 8px; background: #94a3b8; border-radius: 2px; margin-right: 4px; }}

  .render-frame {{
    width: 74%; border: 1.5px solid #cbd5e1; border-radius: 8px; overflow: hidden;
    background: #f8fafc; display: flex; align-items: center; justify-content: center;
  }}
  .render-frame img {{ width: 100%; height: 100%; object-fit: contain; display: block; }}

  .step-bottom {{
    display: grid; grid-template-columns: 1.55fr 1fr 0.85fr; gap: 3.5mm; margin-top: 3.5mm;
    height: 41mm;
  }}
  .bottom-col {{
    border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 2.2mm 3mm; font-size: 8pt; line-height: 1.42;
  }}
  .col-title {{ font-weight: 900; font-size: 8.8pt; margin-bottom: 1.2mm; color: #0f172a; }}
  .sop-col {{ background: #f8fafc; }}
  .sop-col ol {{ margin: 0; padding-left: 4.5mm; }}
  .sop-col li {{ margin-bottom: 1mm; }}
  .warn-col {{ background: #fff7ed; border-color: #fdba74; }}
  .warn-col .col-title {{ color: #c2410c; }}
  .warn-col p {{ margin: 0; color: #7c2d12; font-weight: 600; }}
  .qc-col {{ background: #f0fdf4; border-color: #86efac; }}
  .qc-col .col-title {{ color: #166534; }}
  .qc-list div {{ margin-bottom: 1.2mm; font-weight: 700; color: #14532d; }}

  /* Detail & Handover Page */
  .detail-grid {{ display: grid; grid-template-columns: 1.15fr 1fr; gap: 5mm; flex: 1; }}
  .sign-table {{ width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-top: 3mm; }}
  .sign-table th, .sign-table td {{ border: 1px solid #94a3b8; padding: 2.2mm 3mm; text-align: left; }}
  .sign-table th {{ background: #e2e8f0; }}
</style>
</head>
<body>

<!-- PAGE 1: COVER -->
<section class="page cover-page">
  <div class="cover-strip">
    <div class="lego-logo">LEGO-SOP 工程組裝說明書</div>
    <div class="set-code">SET #A5-SHILI-156K ｜ 土木 &amp; 鋼構全套版</div>
  </div>
  <div class="cover-body">
    <div class="cover-left">
      <div class="cover-kicker">PENGHU SHILI ELEMENTARY SCHOOL</div>
      <h1 class="cover-title">澎湖嵵裡國小<br/>風雨球場施工說明書</h1>
      <p class="cover-sub">
        依《A-5 嵵裡國小風雨球場簽證圖》與 Blender 5.3 1:1 BIM 模型製作。<br/>
        全案採「樂高分袋組裝」邏輯，將 5 大袋土木基礎、主次鋼構、+4.5m 設備平台、29 排檁條與高強度螺栓逐項歸類，帶您從開挖放樣一路組裝至竣工啟用。
      </p>
      <div class="cover-specs">
        <div class="spec-pill"><b>22.0m × 31.5m</b><span>無中柱大跨距柱網 (6跨非等距)</span></div>
        <div class="spec-pill"><b>14 支主柱 / 7 榀</b><span>RH300×300 主柱 + RH400×200 斜梁</span></div>
        <div class="spec-pill"><b>29 排 / 203 組</b><span>C150 屋面檁條 + L105×70 檁托</span></div>
        <div class="spec-pill"><b>285 片 / 156.75 kWp</b><span>同昱 550Wp 模組 (左8右7×19列)</span></div>
      </div>
    </div>
    <div class="cover-right">
      <img src="{cover_img}" alt="Cover 3D Model" />
    </div>
  </div>
  <div class="cover-footer">
    <span>圖面依據：A-5 澎湖縣嵵裡國小風雨球場結構簽證圖 P.1 ~ P.14</span>
    <span>建議施工機具：6T小怪手・25T移動式吊車・2台高空剪刀車・雙向經緯儀・電動定扭力扳手</span>
    <span>元融科技 YRPM 工程系統自動編製</span>
  </div>
</section>

<!-- PAGE 2: PARTS INVENTORY BAGS 1-4 -->
<section class="page">
  <div class="sec-header">
    <h2>📦 開箱零件總清點表（袋 1 ～ 袋 4：土木基礎與全套鋼構）</h2>
    <span>進場點料請依「袋號」分區堆放，避免 5.0m / 5.5m 構件混料</span>
  </div>
  <div class="bags-grid">
    {bags_html.split('<div class="bag-card">')[1] and '<div class="bag-card">' + '<div class="bag-card">'.join(bags_html.split('<div class="bag-card">')[1:5])}
  </div>
</section>

<!-- PAGE 3: BAG 5 + NON-UNIFORM COLUMN GRID MAP -->
<section class="page">
  <div class="sec-header">
    <h2>🗺️ 袋 5 零件清單 ＆ 柱網非等距放樣定位圖（防呆速查必看！）</h2>
    <span>軸向：A~G（5.0 / 5.0 / 5.5 / 5.5 / 5.5 / 5.0 m = 31.50 m） × 跨距：軸 1 ~ 軸 5（22.00 m）</span>
  </div>
  <div class="grid-wrap">
    <div class="grid-svg-box">
      <svg viewBox="0 0 760 410" style="width:100%;height:auto;">
        <!-- Outer Roof Outline 36.3 x 24.2m -->
        <rect x="40" y="35" width="680" height="330" fill="#e0f2fe" stroke="#0284c7" stroke-width="2" stroke-dasharray="8,5" rx="4"/>
        <text x="52" y="55" font-size="11" fill="#0369a1" font-weight="700">屋面投影範圍：36.30 m × 24.20 m（含南北懸挑牛腿）</text>
        <!-- Grade Beams Line 1 & Line 5 -->
        <rect x="85" y="80" width="590" height="14" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
        <rect x="85" y="310" width="590" height="14" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
        <text x="325" y="74" font-size="11" fill="#334155" font-weight="800">軸 5 連續地梁 (800×700mm)</text>
        <text x="325" y="340" font-size="11" fill="#334155" font-weight="800">軸 1 連續地梁 (800×700mm)</text>
        <!-- +4.5m Platform Highlight at Line 5 A-B -->
        <rect x="95" y="56" width="90" height="24" fill="#ddd6fe" stroke="#7c3aed" stroke-width="2" rx="3"/>
        <text x="99" y="72" font-size="10" fill="#5b21b6" font-weight="800">+4.5m設備平台</text>
        <!-- Vertical Frame Lines A..G at non-uniform spacing: 0, 5, 10, 15.5, 21, 26.5, 31.5 (scale ~18.1 px/m from x=95) -->
        <!-- x positions: A=95, B=186, C=277, D=377, E=477, F=577, G=668 -->
        <g stroke="#64748b" stroke-width="1.2" stroke-dasharray="4,4">
          <line x1="95" y1="87" x2="95" y2="317"/><line x1="186" y1="87" x2="186" y2="317"/>
          <line x1="277" y1="87" x2="277" y2="317"/><line x1="377" y1="87" x2="377" y2="317"/>
          <line x1="477" y1="87" x2="477" y2="317"/><line x1="577" y1="87" x2="577" y2="317"/>
          <line x1="668" y1="87" x2="668" y2="317"/>
        </g>
        <!-- Wind Rod X Bracing in A-B, C-D, F-G -->
        <g stroke="#059669" stroke-width="1.6" opacity="0.75">
          <line x1="95" y1="94" x2="186" y2="310"/><line x1="186" y1="94" x2="95" y2="310"/>
          <line x1="277" y1="94" x2="377" y2="310"/><line x1="377" y1="94" x2="277" y2="310"/>
          <line x1="577" y1="94" x2="668" y2="310"/><line x1="668" y1="94" x2="577" y2="310"/>
        </g>
        <!-- Ridge Line -->
        <line x1="95" y1="202" x2="668" y2="202" stroke="#ea580c" stroke-width="2.2"/>
        <text x="340" y="196" font-size="11" fill="#c2410c" font-weight="800">屋脊線 G3（雙坡 6° · 3,668mm 變斷面加腋）</text>
        <!-- 14 Columns (Orange Squares) -->
        <g fill="#f97316" stroke="#7c2d12" stroke-width="1.5">
          <rect x="89" y="81" width="12" height="12"/><rect x="180" y="81" width="12" height="12"/>
          <rect x="271" y="81" width="12" height="12"/><rect x="371" y="81" width="12" height="12"/>
          <rect x="471" y="81" width="12" height="12"/><rect x="571" y="81" width="12" height="12"/>
          <rect x="662" y="81" width="12" height="12"/>
          <rect x="89" y="311" width="12" height="12"/><rect x="180" y="311" width="12" height="12"/>
          <rect x="271" y="311" width="12" height="12"/><rect x="371" y="311" width="12" height="12"/>
          <rect x="471" y="311" width="12" height="12"/><rect x="571" y="311" width="12" height="12"/>
          <rect x="662" y="311" width="12" height="12"/>
        </g>
        <!-- Column Labels -->
        <g font-size="10" font-weight="800" fill="#0f172a" text-anchor="middle">
          <text x="95" y="110">A5(SC7)</text><text x="186" y="110">B5(SC5)</text><text x="277" y="110">C5(SC1)</text>
          <text x="377" y="110">D5(SC1)</text><text x="477" y="110">E5(SC1)</text><text x="577" y="110">F5(SC1)</text><text x="668" y="110">G5(SC3)</text>
          <text x="95" y="305">A1(SC6)</text><text x="186" y="305">B1(SC2)</text><text x="277" y="305">C1(SC2)</text>
          <text x="377" y="305">D1(SC2)</text><text x="477" y="305">E1(SC2)</text><text x="577" y="305">F1(SC2)</text><text x="668" y="305">G1(SC4)</text>
        </g>
        <!-- Bay Dimensions -->
        <g font-size="11" font-weight="900" text-anchor="middle">
          <text x="140" y="388" fill="#0284c7">5.0m (E1/E3)</text>
          <text x="231" y="388" fill="#0284c7">5.0m</text>
          <text x="327" y="388" fill="#dc2626">5.5m (E2/E4)</text>
          <text x="427" y="388" fill="#dc2626">5.5m</text>
          <text x="527" y="388" fill="#dc2626">5.5m</text>
          <text x="622" y="388" fill="#0284c7">5.0m</text>
        </g>
        <!-- Clear Span Dimension -->
        <text x="702" y="205" font-size="11" fill="#0f172a" font-weight="900" transform="rotate(-90 702 205)">22.00 m 無中柱跨距</text>
      </svg>
    </div>
    <div class="grid-notes">
      <div class="bag-card">
        <div class="bag-header" style="background:#b45309">
          <span class="bag-pill">袋 5</span>
          <span class="bag-title">屋面浪板、285 片模組與安全設施</span>
        </div>
        <table class="parts-tbl">
          <thead><tr><th>料號</th><th>規格</th><th>數量</th></tr></thead>
          <tbody>
            <tr><td class="code">DECK</td><td>耐海風壓型浪板 (36.3×24.2m)</td><td class="qty">878 m²</td></tr>
            <tr><td class="code">PV-550</td><td>同昱 GTEC-550G9B6C (左8右7)</td><td class="qty">285 片</td></tr>
            <tr><td class="code">MEP-INV</td><td>50kW 逆變器 (+4.5m 平台)</td><td class="qty">3 台</td></tr>
            <tr><td class="code">SAFE</td><td>護籠爬梯 + 屋面雙索母索</td><td class="qty">1 式</td></tr>
            <tr><td class="code">PAD-14</td><td>主柱防撞護墊 (14 柱)</td><td class="qty">14 組</td></tr>
          </tbody>
        </table>
      </div>
      <div class="info-box" style="background:#fef2f2;border-color:#fca5a5;">
        <h3 style="color:#991b1b;">🚨 施工前 3 大必讀防呆口訣</h3>
        <ul>
          <li><b>口訣一（跨距記清楚）</b>：兩端 5.0m、中間三跨 5.5m（綠線 X 處為 Ø16 風拉桿所在跨）。</li>
          <li><b>口訣二（柱號勿混裝）</b>：軸 5 的 A5(SC7) 與 B5(SC5) 專配 +4.5m 懸挑平台，進場立刻區隔。</li>
          <li><b>口訣三（先成盒再推進）</b>：A、B 兩榀立完立刻鎖上 E1/E3 繫梁與風拉桿，穩固後再依序往 G 軸推進。</li>
        </ul>
      </div>
    </div>
  </div>
</section>

<!-- PAGES 4..12: LEGO STEPS 1..9 -->
{steps_html}

<!-- PAGE 13: MACRO JOINT DETAILS & BOLT TORQUE + FINAL CHECKLIST -->
<section class="page">
  <div class="sec-header">
    <h2>🔩 關鍵節點微距詳圖、螺栓規格速查表 ＆ 竣工總簽認表</h2>
    <span>對應 A-5 結構簽證圖 P.9 ~ P.12 接合詳圖</span>
  </div>
  <div class="detail-grid">
    <div style="display:flex;flex-direction:column;gap:3mm;">
      <div class="render-frame" style="width:100%;height:96mm;">
        <img src="{detail_img}" alt="Ridge & ColTop Macro Detail" />
      </div>
      <div class="info-box" style="background:#f8fafc;">
        <h3>📐 四大關鍵節點微距速查（圖面亮橘色區）</h3>
        <ul>
          <li><b>柱腳 A-A</b>：PL20×500×500 + H=100mm 十字肋 + 8-M20×170L 化學錨栓 + 50mm 無收縮砂漿。</li>
          <li><b>柱頂剛接 B-B</b>：PL16×300×502 雙層斜蓋板 + 8-M20×70L + 腹板加勁肋 PL8×96。</li>
          <li><b>屋脊接合 C-C/D-D</b>：3,668mm 變斷面加腋 + PL19×380×682 (16-M20×80L) + 下翼板 PL16×200×458 (8-M20×70L)。</li>
          <li><b>檁托 E-E/F-F</b>：全屋面 203 組 L105×70×4.5（單接 110mm / 續接 220mm）+ M12×25L。</li>
        </ul>
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:3mm;">
      <div class="info-box">
        <h3>🔧 全案高強度螺栓規格與鎖固總表</h3>
        <table class="parts-tbl">
          <thead><tr><th>部位</th><th>螺栓規格</th><th>單處數</th><th>全案總數</th><th>檢核要點</th></tr></thead>
          <tbody>
            <tr><td class="code">柱腳 A-A</td><td>M20×170L 錨栓</td><td>8 支/柱</td><td class="qty">112 支</td><td>植筋拉拔+雙華司</td></tr>
            <tr><td class="code">屋脊端板</td><td>M20×80L (F10T)</td><td>16 顆/榀</td><td class="qty">112 顆</td><td>初鎖→終鎖畫線</td></tr>
            <tr><td class="code">柱頂/下翼</td><td>M20×70L (F10T)</td><td>8 顆/處</td><td class="qty">168 顆</td><td>定扭力扳手檢驗</td></tr>
            <tr><td class="code">E/CP 剪力板</td><td>M20×60L</td><td>3~4 顆/端</td><td class="qty">288 顆</td><td>魚尾板貼合無縫</td></tr>
            <tr><td class="code">+4.5m 平台</td><td>M16 螺栓</td><td>2~4 顆/處</td><td class="qty">28 顆</td><td>斜撐 BR1 先鎖固</td></tr>
            <tr><td class="code">C150 檁托</td><td>M12×25L</td><td>2 顆/組</td><td class="qty">406 顆</td><td>203 組全數點檢</td></tr>
          </tbody>
        </table>
      </div>
      <div class="info-box" style="flex:1;background:#f0fdf4;border-color:#86efac;">
        <h3 style="color:#166534;">✅ 竣工總驗收簽認表（澎湖嵵裡國小風雨球場）</h3>
        <table class="sign-table">
          <thead><tr><th style="width:36%">驗收項目</th><th style="width:44%">合格標準</th><th style="width:20%">判定/簽章</th></tr></thead>
          <tbody>
            <tr><td>1. 土木地梁與柱腳</td><td>22m 跨距、非等距柱網、50mm 灌漿飽滿</td><td>☐ 合格</td></tr>
            <tr><td>2. 鋼構垂直度與螺栓</td><td>垂直度 ≤ 7mm、全部 M20 終鎖標記完成</td><td>☐ 合格</td></tr>
            <tr><td>3. 防蝕與安全母索</td><td>鍍鋅面補漆完整、雙索母索與護籠梯穩固</td><td>☐ 合格</td></tr>
            <tr><td>4. 屋面浪板與 285 模組</td><td>淋水無滲漏、156.75 kWp 併網測試正常</td><td>☐ 合格</td></tr>
          </tbody>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:5mm;font-size:8.5pt;font-weight:700;color:#14532d;">
          <span>工地主任：________________</span>
          <span>監造技師：________________</span>
          <span>驗收日期：____/____/____</span>
        </div>
      </div>
    </div>
  </div>
</section>

</body>
</html>
"""
    return html


def main():
    html = build_html()
    with open(OUT_HTML, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"[HTML OK] {OUT_HTML}")

    file_url = "file:///" + OUT_HTML.replace("\\", "/")
    cmd = [
        EDGE_EXE,
        "--headless=new",
        "--disable-gpu",
        "--no-pdf-header-footer",
        f"--print-to-pdf={OUT_PDF}",
        file_url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print("Edge stderr:", res.stderr)
        raise RuntimeError(f"Edge PDF export failed with code {res.returncode}")
    kb = os.path.getsize(OUT_PDF) / 1024.0
    print(f"[PDF OK] {OUT_PDF} ({kb:.1f} KB)")


if __name__ == "__main__":
    main()
