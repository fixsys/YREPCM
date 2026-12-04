"""
A4 Portrait 2-Page DIY / Spatial-Craftsman Style Assembly Manual Generator (1:1 Reference: 1204.jpg & 01.jpg)
Target: 澎湖嵵裡國小風雨球場 (A-5 結構簽證圖, 22m × 31.5m, 156.75 kWp)
  - Page 1 (Front, exact 1204.jpg / 05.jpg layout):
      * Deep crimson header bar + model applicability line
      * 型鋼支數表 + 配件表 with 6 rounded-box crisp SVG part cross-section illustrations & concise count formulas
      * 組裝步驟 3×3 grid (Steps 1..9) on pure white background with transparent charcoal+crimson Blender isometric renders,
        red tip callouts, and circular zoomed detail bubbles!
  - Page 2 (Back, exact 01.jpg layout):
      * 元融科技 YRPM top banner + ❗ 注意（請先讀我）3 essential red field warnings
      * 3 Macro Circular/Framed Joint Details (柱腳 A-A, 柱頂 B-B, 屋脊 C-C + 檁托 E-E) + Non-Uniform Column Grid Map
        + Bolt Lock Quick-Check Strip
"""

import base64
import os
import subprocess

IMG_DIR = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_1204_renders"
OUT_HTML = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_1204_manual.html"
OUT_PDF = r"c:\Users\user\Desktop\YRPM\澎湖嵵裡國小風雨球場_樂高式土木鋼構組裝施工說明書.pdf"
EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def img_b64(fname: str) -> str:
    path = os.path.join(IMG_DIR, fname)
    with open(path, "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode("ascii")


def build_html() -> str:
    s1 = img_b64("s1.png")
    s2 = img_b64("s2.png")
    s3 = img_b64("s3.png")
    s4 = img_b64("s4.png")
    s5 = img_b64("s5.png")
    s6 = img_b64("s6.png")
    s7 = img_b64("s7.png")
    s8 = img_b64("s8.png")
    s9 = img_b64("s9.png")
    det_base = img_b64("det_base.png")
    det_coltop = img_b64("det_coltop.png")
    det_ridge = img_b64("det_ridge.png")

    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<title>澎湖嵵裡國小風雨球場｜組裝說明書</title>
<style>
  @page {{
    size: A4 portrait;
    margin: 0;
  }}
  * {{ box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }}
  body {{
    margin: 0; padding: 0;
    font-family: "Microsoft JhengHei", "Noto Sans TC", "PingFang TC", sans-serif;
    color: #1f2937;
    background: #ffffff;
  }}
  .page {{
    width: 210mm;
    height: 297mm;
    padding: 6.5mm 8mm;
    page-break-after: always;
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: #ffffff;
  }}

  /* ================= PAGE 1: EXACT 1204.jpg STYLE ================= */
  .top-banner {{
    background: #92262e;
    color: #ffffff;
    padding: 3.2mm 5mm;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }}
  .top-banner .main-t {{ font-size: 16pt; font-weight: 900; letter-spacing: 1px; }}
  .top-banner .en-t {{ font-size: 10pt; font-weight: 700; margin-left: 3mm; opacity: 0.92; letter-spacing: 0.5px; }}
  .top-banner .right-t {{ font-size: 10.5pt; font-weight: 700; }}

  .sub-apply {{
    display: inline-block;
    background: #e5e7eb;
    color: #374151;
    font-size: 8.5pt;
    font-weight: 700;
    padding: 0.8mm 4mm;
    margin: 1.5mm 0 1.8mm 2mm;
    align-self: flex-start;
  }}

  .section-bar-row {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 2px solid #92262e;
    margin-bottom: 2mm;
  }}
  .bar-tag {{
    background: #92262e;
    color: #ffffff;
    font-size: 10.5pt;
    font-weight: 800;
    padding: 1mm 6mm;
    letter-spacing: 1px;
  }}
  .brand-mini {{
    font-size: 10pt;
    font-weight: 900;
    color: #374151;
    letter-spacing: 0.5px;
  }}
  .brand-mini b {{ color: #dc2626; font-size: 12pt; margin-right: 1mm; }}

  /* 6-Box Rounded Parts Diagram Strip (Exact 1204.jpg style) */
  .parts-strip {{
    display: grid;
    grid-template-columns: 1.35fr 1.35fr 1.25fr 1.15fr 1.05fr 1.05fr;
    gap: 1.8mm;
    margin-bottom: 1.5mm;
  }}
  .p-card {{
    border: 1.3px solid #374151;
    border-radius: 7px;
    height: 24mm;
    position: relative;
    background: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5mm;
  }}
  .p-card svg {{ width: 92%; height: 85%; }}
  .p-label {{
    position: absolute;
    right: 2mm;
    bottom: 1mm;
    font-size: 8.5pt;
    font-weight: 800;
    color: #1f2937;
    background: rgba(255,255,255,0.88);
    padding: 0 1mm;
  }}

  .qty-table {{
    width: 100%;
    border-collapse: collapse;
    font-size: 7.6pt;
    margin-bottom: 2.5mm;
  }}
  .qty-table td {{
    border-bottom: 1px solid #d1d5db;
    padding: 1mm 1.2mm;
    text-align: center;
    color: #1f2937;
    font-weight: 700;
  }}
  .qty-table td.row-head {{
    text-align: left;
    color: #6b7280;
    width: 13mm;
    font-weight: 800;
  }}

  /* 3x3 Assembly Grid */
  .steps-grid {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 1fr);
    gap: 2.2mm 2.8mm;
    flex: 1;
    min-height: 0;
  }}
  .step-cell {{
    display: flex;
    flex-direction: column;
    position: relative;
    overflow: hidden;
  }}
  .step-title {{
    background: #e5e7eb;
    color: #111827;
    font-size: 9pt;
    font-weight: 800;
    padding: 1mm 2mm;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }}
  .step-title .red-sub {{ color: #b91c1c; font-weight: 900; }}
  .step-img-wrap {{
    flex: 1;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
  }}
  .step-img-wrap img.main-iso {{
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    display: block;
  }}
  .red-tip {{
    position: absolute;
    color: #b91c1c;
    font-size: 7.4pt;
    font-weight: 900;
    line-height: 1.25;
    background: rgba(255,255,255,0.86);
    padding: 0.4mm 1.2mm;
    border-radius: 3px;
    pointer-events: none;
  }}
  .callout-circle {{
    position: absolute;
    width: 18mm;
    height: 18mm;
    border-radius: 50%;
    border: 1.6px solid #1f2937;
    background: #ffffff;
    overflow: hidden;
    box-shadow: 0 2px 6px rgba(0,0,0,0.18);
    display: flex;
    align-items: center;
    justify-content: center;
  }}
  .callout-circle img {{ width: 118%; height: 118%; object-fit: cover; }}

  /* ================= PAGE 2: EXACT 01.jpg STYLE ================= */
  .p2-header {{
    border: 1.4px solid #374151;
    padding: 3mm 5mm;
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 3.5mm;
  }}
  .p2-logo {{ display: flex; align-items: center; gap: 3mm; }}
  .p2-logo .yr {{ font-size: 24pt; font-weight: 900; color: #dc2626; letter-spacing: -1px; line-height: 1; }}
  .p2-logo .cname {{ font-size: 16pt; font-weight: 900; color: #374151; line-height: 1.05; }}
  .p2-logo .tags {{ font-size: 8.5pt; color: #4b5563; border-left: 1.5px solid #9ca3af; padding-left: 3mm; line-height: 1.45; }}
  .p2-contact {{ font-size: 8.5pt; color: #374151; line-height: 1.55; text-align: left; border-left: 1.5px solid #9ca3af; padding-left: 4mm; }}

  .notice-block {{
    display: grid;
    grid-template-columns: 1fr 1.15fr;
    gap: 4mm;
    margin-bottom: 3mm;
  }}
  .notice-title {{
    display: flex; align-items: center; gap: 2mm;
    font-size: 11.5pt; font-weight: 900; color: #1f2937; margin-bottom: 1.5mm;
  }}
  .notice-bang {{
    background: #b91c1c; color: #fff; font-weight: 900; width: 5.5mm; height: 5.5mm;
    display: inline-flex; align-items: center; justify-content: center; font-size: 10pt;
  }}
  .notice-list {{ margin: 0; padding-left: 4.5mm; font-size: 8.5pt; color: #991b1b; line-height: 1.55; font-weight: 700; }}
  .notice-list li {{ margin-bottom: 1mm; }}

  .p2-ribbon {{
    border-top: 1.5px solid #374151;
    border-bottom: 2px solid #1f2937;
    padding: 1.4mm 3mm;
    font-size: 11.5pt;
    font-weight: 900;
    color: #1f2937;
    margin-bottom: 3.5mm;
    display: flex;
    justify-content: space-between;
  }}

  .detail-3col {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4mm;
    margin-bottom: 4mm;
  }}
  .det-card {{
    border: 1.3px solid #cbd5e1;
    border-radius: 8px;
    padding: 2.5mm;
    text-align: center;
    background: #ffffff;
  }}
  .det-card .det-img {{
    height: 46mm;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 1.5mm;
  }}
  .det-card .det-img img {{ max-width: 100%; max-height: 100%; object-fit: contain; }}
  .det-card .det-h {{ font-size: 9.5pt; font-weight: 900; color: #111827; margin-bottom: 1mm; }}
  .det-card .det-p {{ font-size: 7.8pt; color: #991b1b; font-weight: 700; line-height: 1.4; margin: 0; }}

  .grid-map-box {{
    border: 1.4px solid #374151;
    border-radius: 8px;
    padding: 3mm 4mm;
    margin-bottom: 3.5mm;
    background: #ffffff;
  }}
  .grid-map-title {{ font-size: 10pt; font-weight: 900; color: #111827; margin-bottom: 1.5mm; }}
  .grid-map-title span {{ color: #b91c1c; font-size: 8.5pt; margin-left: 2mm; }}

  .bolt-strip {{
    border: 1.4px solid #374151;
    border-radius: 6px;
    overflow: hidden;
    margin-top: auto;
  }}
  .bolt-strip table {{ width: 100%; border-collapse: collapse; font-size: 8pt; }}
  .bolt-strip th {{ background: #92262e; color: #fff; padding: 1.4mm 2mm; text-align: center; }}
  .bolt-strip td {{ border-top: 1px solid #d1d5db; padding: 1.3mm 2mm; text-align: center; font-weight: 700; }}
  .bolt-strip td.red-q {{ color: #b91c1c; font-weight: 900; }}
</style>
</head>
<body>

<!-- ==================== PAGE 1: 1204.jpg STYLE ONE-PAGE ASSEMBLY MANUAL ==================== -->
<section class="page">
  <div class="top-banner">
    <div>
      <span class="main-t">澎湖嵵裡國小風雨球場</span>
      <span class="en-t">STEEL SPORT COURT 156.75kWp</span>
    </div>
    <span class="right-t">組裝說明書</span>
  </div>
  <div class="sub-apply">適用：A-5 結構簽證圖（22.0m × 31.5m 無中柱雙坡 6° · 14 柱 7 榀門架 · 285 片模組）</div>

  <div class="section-bar-row">
    <div style="display:flex;gap:80mm;">
      <span class="bar-tag">型鋼支數表</span>
      <span class="bar-tag">配件</span>
    </div>
    <span class="brand-mini"><b>YR</b>元融科技</span>
  </div>

  <!-- 6 Rounded Crisp Technical Part Illustrations -->
  <div class="parts-strip">
    <!-- 1. 主柱 SC -->
    <div class="p-card">
      <svg viewBox="0 0 120 75">
        <polygon points="15,12 42,12 42,20 33,20 33,55 42,55 42,63 15,63 15,55 24,55 24,20 15,20" fill="#2f333a" stroke="#111" stroke-width="1.5"/>
        <polygon points="42,12 108,4 108,12 42,20" fill="#4b5563" stroke="#111" stroke-width="1.2"/>
        <polygon points="33,20 102,12 102,47 33,55" fill="#6b7280" stroke="#111" stroke-width="1.2"/>
        <polygon points="42,55 108,47 108,55 42,63" fill="#374151" stroke="#111" stroke-width="1.2"/>
      </svg>
      <span class="p-label">主柱 SC</span>
    </div>
    <!-- 2. 主斜梁 SG -->
    <div class="p-card">
      <svg viewBox="0 0 120 75">
        <polygon points="12,18 34,18 34,25 27,25 27,54 34,54 34,61 12,61 12,54 19,54 19,25 12,25" fill="#2f333a" stroke="#111" stroke-width="1.5"/>
        <polygon points="34,18 110,8 110,15 34,25" fill="#4b5563" stroke="#111" stroke-width="1.2"/>
        <polygon points="27,25 104,15 104,44 27,54" fill="#52525b" stroke="#111" stroke-width="1.2"/>
        <polygon points="34,54 110,44 110,51 34,61" fill="#374151" stroke="#111" stroke-width="1.2"/>
      </svg>
      <span class="p-label">主斜梁 SG</span>
    </div>
    <!-- 3. 繫梁/次梁 E & CP -->
    <div class="p-card">
      <svg viewBox="0 0 120 75">
        <polygon points="18,22 36,22 36,28 30,28 30,50 36,50 36,56 18,56 18,50 24,50 24,28 18,28" fill="#2f333a" stroke="#111" stroke-width="1.4"/>
        <polygon points="36,22 106,12 106,18 36,28" fill="#64748b" stroke="#111" stroke-width="1.1"/>
        <polygon points="30,28 100,18 100,40 30,50" fill="#475569" stroke="#111" stroke-width="1.1"/>
        <circle cx="44" cy="36" r="2.2" fill="#fff"/><circle cx="44" cy="43" r="2.2" fill="#fff"/>
      </svg>
      <span class="p-label">繫梁 E / CP</span>
    </div>
    <!-- 4. C150 檁條 -->
    <div class="p-card">
      <svg viewBox="0 0 110 75">
        <path d="M22,16 L46,16 L46,26 L41,26 L41,21 L27,21 L27,54 L41,54 L41,49 L46,49 L46,59 L22,59 Z" fill="#2f333a" stroke="#111" stroke-width="1.4"/>
        <polygon points="46,16 102,8 102,18 46,26" fill="#6b7280" stroke="#111" stroke-width="1.1"/>
        <polygon points="27,21 96,12 96,45 27,54" fill="#9ca3af" stroke="#111" stroke-width="1.1"/>
      </svg>
      <span class="p-label">檁條 C150</span>
    </div>
    <!-- 5. 接合板與檁托 -->
    <div class="p-card">
      <svg viewBox="0 0 100 75">
        <rect x="14" y="14" width="38" height="38" rx="3" fill="#374151" stroke="#111" stroke-width="1.5"/>
        <circle cx="22" cy="22" r="2.5" fill="#fff"/><circle cx="44" cy="22" r="2.5" fill="#fff"/>
        <circle cx="22" cy="44" r="2.5" fill="#fff"/><circle cx="44" cy="44" r="2.5" fill="#fff"/>
        <path d="M60,18 L60,54 L86,54 L86,47 L67,47 L67,18 Z" fill="#4b5563" stroke="#111" stroke-width="1.4"/>
      </svg>
      <span class="p-label">底板/檁托</span>
    </div>
    <!-- 6. 高強度螺栓組 -->
    <div class="p-card">
      <svg viewBox="0 0 100 75">
        <g transform="translate(22,12)">
          <polygon points="10,4 22,4 27,12 22,20 10,20 5,12" fill="#374151" stroke="#111" stroke-width="1.4"/>
          <circle cx="16" cy="12" r="4.5" fill="#fff" stroke="#111" stroke-width="1.2"/>
        </g>
        <g transform="translate(52,18) rotate(35)">
          <rect x="0" y="0" width="16" height="9" rx="2" fill="#2f333a" stroke="#111" stroke-width="1.3"/>
          <rect x="4" y="9" width="8" height="28" fill="#6b7280" stroke="#111" stroke-width="1.2"/>
          <line x1="4" y1="15" x2="12" y2="15" stroke="#111" stroke-width="1"/>
          <line x1="4" y1="21" x2="12" y2="21" stroke="#111" stroke-width="1"/>
          <line x1="4" y1="27" x2="12" y2="27" stroke="#111" stroke-width="1"/>
          <line x1="4" y1="33" x2="12" y2="33" stroke="#111" stroke-width="1"/>
        </g>
      </svg>
      <span class="p-label">高強螺栓</span>
    </div>
  </div>

  <!-- Concise Quantity Table (Matches 1204.jpg) -->
  <table class="qty-table">
    <tr>
      <td class="row-head">規格</td>
      <td>RH300×300×10×15</td>
      <td>RH400×200×8×13</td>
      <td>RH300×150 / RH250×125</td>
      <td>C150×50×20×3.2</td>
      <td>PL20/19/16 &amp; L105</td>
      <td>M20 / M16 / M12</td>
    </tr>
    <tr>
      <td class="row-head">支數</td>
      <td>SC1×4+SC2×5+SC3~7×5</td>
      <td>SG1~6 共 14支 (7榀)</td>
      <td>5m×21支 + 5.5m×21支</td>
      <td>29排 + PP4掛架×4</td>
      <td>底板14 + 檁托203組</td>
      <td>錨112 + M20×568 + M12×406</td>
    </tr>
  </table>

  <div class="section-bar-row" style="margin-bottom:2mm;">
    <span class="bar-tag">組裝步驟</span>
    <span style="font-size:8pt;color:#92262e;font-weight:800;">■ 磚紅色＝本步驟新增組裝構件　■ 炭黑色＝已完成結構</span>
  </div>

  <!-- 3x3 STEP GRID (Exact 1204.jpg layout!) -->
  <div class="steps-grid">
    <!-- STEP 1 -->
    <div class="step-cell">
      <div class="step-title">1.開挖PC打底與連續地梁</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s1}" alt="Step 1" />
        <div class="red-tip" style="top:1.5mm;left:1.5mm;">軸1與軸5淨距22m<br/>800×700連續地梁</div>
      </div>
    </div>
    <!-- STEP 2 -->
    <div class="step-cell">
      <div class="step-title">2.植筋8-M20錨栓與PL20底板</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s2}" alt="Step 2" />
        <div class="red-tip" style="top:1.5mm;left:1.5mm;">每柱8-M20×170L<br/>底板下50mm灌漿</div>
        <div class="callout-circle" style="right:1.5mm;bottom:1.5mm;"><img src="{det_base}" alt="Base" /></div>
      </div>
    </div>
    <!-- STEP 3 -->
    <div class="step-cell">
      <div class="step-title">3.吊立14支主鋼柱SC1~SC7</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s3}" alt="Step 3" />
        <div class="red-tip" style="top:1.5mm;right:1.5mm;">A5(SC7)/B5(SC5)<br/>帶平台托座勿混裝</div>
      </div>
    </div>
    <!-- STEP 4 -->
    <div class="step-cell">
      <div class="step-title">4.預組22m雙坡斜梁SG<span class="red-sub">(含加腋)</span></div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s4}" alt="Step 4" />
        <div class="red-tip" style="top:1.5mm;left:1.5mm;">屋脊3,668mm加腋朝下<br/>PL19鎖16-M20×80L</div>
        <div class="callout-circle" style="left:1.5mm;bottom:1.5mm;"><img src="{det_ridge}" alt="Ridge" /></div>
      </div>
    </div>
    <!-- STEP 5 -->
    <div class="step-cell">
      <div class="step-title">5.裝縱向繫梁E與次梁CP</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s5}" alt="Step 5" />
        <div class="red-tip" style="top:1.5mm;left:1.5mm;">兩側3跨=5.0m<br/>中間3跨=5.5m</div>
      </div>
    </div>
    <!-- STEP 6 -->
    <div class="step-cell">
      <div class="step-title">6.張拉Ø16風拉桿與山牆牛腿</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s6}" alt="Step 6" />
        <div class="red-tip" style="top:1.5mm;right:1.5mm;">A-B/C-D/F-G三跨<br/>花籃對稱張緊</div>
      </div>
    </div>
    <!-- STEP 7 -->
    <div class="step-cell">
      <div class="step-title">7.裝+4.5m懸挑設備平台</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s7}" alt="Step 7" />
        <div class="red-tip" style="top:1.5mm;left:1.5mm;">先鎖BR1 45°斜撐<br/>再鋪板與PP4掛架</div>
      </div>
    </div>
    <!-- STEP 8 -->
    <div class="step-cell">
      <div class="step-title">8.鎖203組檁托與29排C150</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s8}" alt="Step 8" />
        <div class="red-tip" style="top:1.5mm;left:1.5mm;">C鋼開口統一朝屋脊<br/>續接搭接220mm</div>
      </div>
    </div>
    <!-- STEP 9 -->
    <div class="step-cell">
      <div class="step-title">9.鋪浪板、285片模組與防撞墊</div>
      <div class="step-img-wrap">
        <img class="main-iso" src="{s9}" alt="Step 9" />
        <div class="red-tip" style="top:1.5mm;right:1.5mm;">浪峰鎖L腳+EPDM<br/>左8右7×19列完成!!</div>
      </div>
    </div>
  </div>
</section>

<!-- ==================== PAGE 2: 01.jpg STYLE NOTICES + MACRO DETAILS + GRID MAP ==================== -->
<section class="page">
  <div class="p2-header">
    <div class="p2-logo">
      <div class="yr">YR</div>
      <div class="cname">元融科技<br/><span style="font-size:8.5pt;letter-spacing:1px;color:#6b7280;">YUANRONG EPCM</span></div>
      <div class="tags">/ 專業 /<br/>/ 安全 /<br/>/ 品質 /</div>
    </div>
    <div class="p2-contact">
      <b>案場名稱：</b>澎湖縣嵵裡國小風雨球場 (156.75 kWp)<br/>
      <b>結構依據：</b>A-5 結構簽證圖 P.1 ~ P.14 (22m 無中柱雙坡)<br/>
      <b>文件用途：</b>工地現場土木與鋼構組裝防呆手冊 (背面詳圖)
    </div>
  </div>

  <!-- Exact 01.jpg Notice Block -->
  <div class="notice-block">
    <div>
      <div class="notice-title"><span class="notice-bang">!</span> 注意（施工前請先讀我）</div>
      <ul class="notice-list">
        <li>本案柱網為<b>非等距設計（5.0 / 5.0 / 5.5 / 5.5 / 5.5 / 5.0 m）</b>，地梁放樣與 E/CP 梁進場務必以噴漆分色標示，嚴禁混裝。</li>
      </ul>
    </div>
    <div>
      <ul class="notice-list" style="margin-top:1.5mm;">
        <li>軸 5 的 <b>A5(SC7)</b> 與 <b>B5(SC5)</b> 帶有 +4.5m 設備平台接頭，吊立前須核對鋼印；A、B 兩榀立完立即鎖上繫梁與風拉桿成盒再往 G 軸推進。</li>
        <li>澎湖海風鹽害高，所有外露 M20/M16/M12 螺栓鎖固畫線後須補塗富鋅防鏽漆，屋面自攻釘一律鎖於<b>浪峰</b>配 EPDM 墊片。</li>
      </ul>
    </div>
  </div>

  <div class="p2-ribbon">
    <span>DETAIL ／ 關鍵節點放大詳圖 ＆ 柱網定位速查</span>
    <span style="font-size:9pt;color:#92262e;">（對應 A-5 簽證圖 P.9 ~ P.12）</span>
  </div>

  <!-- 3 Macro Joint Detail Cards -->
  <div class="detail-3col">
    <div class="det-card">
      <div class="det-img"><img src="{det_base}" alt="A-A Base" /></div>
      <div class="det-h">詳圖 A-A：柱腳底板與錨栓</div>
      <p class="det-p">PL20×500×500 + H=100mm 十字肋<br/>8-M20×170L 化學錨栓 + 50mm 灌漿</p>
    </div>
    <div class="det-card">
      <div class="det-img"><img src="{det_coltop}" alt="B-B ColTop" /></div>
      <div class="det-h">詳圖 B-B：柱頂剛接與魚尾板</div>
      <p class="det-p">雙層斜蓋板 PL16×300×502 + 8-M20×70L<br/>E/CP 魚尾板 PL10 (4-M20 / 3-M20)</p>
    </div>
    <div class="det-card">
      <div class="det-img"><img src="{det_ridge}" alt="C-C Ridge" /></div>
      <div class="det-h">詳圖 C-C / E-E：屋脊加腋與檁托</div>
      <p class="det-p">3,668mm 變斷面 + PL19 (16-M20×80L)<br/>203 組 L105×70 檁托 + M12×25L</p>
    </div>
  </div>

  <!-- Non-Uniform Column Grid Map -->
  <div class="grid-map-box">
    <div class="grid-map-title">柱網非等距放樣平面圖<span>★ 綠線 X＝Ø16 風拉桿跨間 ｜ 紫框＝+4.5m 設備平台</span></div>
    <svg viewBox="0 0 740 245" style="width:100%;height:auto;display:block;">
      <rect x="28" y="16" width="665" height="198" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="6,4" rx="4"/>
      <rect x="75" y="42" width="575" height="10" fill="#cbd5e1" stroke="#374151" stroke-width="1.2"/>
      <rect x="75" y="182" width="575" height="10" fill="#cbd5e1" stroke="#374151" stroke-width="1.2"/>
      <rect x="82" y="23" width="88" height="19" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.5" rx="3"/>
      <text x="126" y="36" font-size="9.5" fill="#5b21b6" font-weight="800" text-anchor="middle">+4.5m設備平台</text>
      <!-- Non-uniform frame lines: A=82, B=171, C=260, D=358, E=456, F=554, G=643 -->
      <g stroke="#64748b" stroke-width="1" stroke-dasharray="4,3">
        <line x1="82" y1="47" x2="82" y2="187"/><line x1="171" y1="47" x2="171" y2="187"/>
        <line x1="260" y1="47" x2="260" y2="187"/><line x1="358" y1="47" x2="358" y2="187"/>
        <line x1="456" y1="47" x2="456" y2="187"/><line x1="554" y1="47" x2="554" y2="187"/>
        <line x1="643" y1="47" x2="643" y2="187"/>
      </g>
      <!-- Wind Rods X -->
      <g stroke="#059669" stroke-width="1.4" opacity="0.8">
        <line x1="82" y1="52" x2="171" y2="182"/><line x1="171" y1="52" x2="82" y2="182"/>
        <line x1="260" y1="52" x2="358" y2="182"/><line x1="358" y1="52" x2="260" y2="182"/>
        <line x1="554" y1="52" x2="643" y2="182"/><line x1="643" y1="52" x2="554" y2="182"/>
      </g>
      <!-- Ridge Line -->
      <line x1="82" y1="117" x2="643" y2="117" stroke="#b91c1c" stroke-width="2"/>
      <text x="362" y="112" font-size="9.5" fill="#991b1b" font-weight="800" text-anchor="middle">屋脊線 G3（雙坡 6° · 全跨 22.00 m 無中柱）</text>
      <!-- 14 Columns -->
      <g fill="#b91c1c" stroke="#111" stroke-width="1.2">
        <rect x="77" y="42" width="10" height="10"/><rect x="166" y="42" width="10" height="10"/>
        <rect x="255" y="42" width="10" height="10"/><rect x="353" y="42" width="10" height="10"/>
        <rect x="451" y="42" width="10" height="10"/><rect x="549" y="42" width="10" height="10"/><rect x="638" y="42" width="10" height="10"/>
        <rect x="77" y="182" width="10" height="10"/><rect x="166" y="182" width="10" height="10"/>
        <rect x="255" y="182" width="10" height="10"/><rect x="353" y="182" width="10" height="10"/>
        <rect x="451" y="182" width="10" height="10"/><rect x="549" y="182" width="10" height="10"/><rect x="638" y="182" width="10" height="10"/>
      </g>
      <g font-size="9" font-weight="800" fill="#111827" text-anchor="middle">
        <text x="82" y="65">A5(SC7)</text><text x="171" y="65">B5(SC5)</text><text x="260" y="65">C5(SC1)</text>
        <text x="358" y="65">D5(SC1)</text><text x="456" y="65">E5(SC1)</text><text x="554" y="65">F5(SC1)</text><text x="643" y="65">G5(SC3)</text>
        <text x="82" y="177">A1(SC6)</text><text x="171" y="177">B1(SC2)</text><text x="260" y="177">C1(SC2)</text>
        <text x="358" y="177">D1(SC2)</text><text x="456" y="177">E1(SC2)</text><text x="554" y="177">F1(SC2)</text><text x="643" y="177">G1(SC4)</text>
      </g>
      <g font-size="10" font-weight="900" text-anchor="middle">
        <text x="126" y="232" fill="#1d4ed8">5.0m</text><text x="215" y="232" fill="#1d4ed8">5.0m</text>
        <text x="309" y="232" fill="#b91c1c">5.5m</text><text x="407" y="232" fill="#b91c1c">5.5m</text>
        <text x="505" y="232" fill="#b91c1c">5.5m</text><text x="598" y="232" fill="#1d4ed8">5.0m</text>
      </g>
      <text x="712" y="118" font-size="10" font-weight="900" fill="#111" transform="rotate(-90 712 118)" text-anchor="middle">跨距 22.0m</text>
    </svg>
  </div>

  <!-- Compact Bolt Quick-Check Table -->
  <div class="bolt-strip">
    <table>
      <thead>
        <tr>
          <th>鎖固部位</th><th>柱腳 A-A</th><th>屋脊端板 C-C</th><th>柱頂 B-B / 下翼</th><th>E/CP 魚尾板</th><th>+4.5m 平台</th><th>C150 檁托</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>螺栓規格</td><td>M20×170L 錨栓</td><td>M20×80L (F10T)</td><td>M20×70L (F10T)</td><td>M20×60L</td><td>M16 螺栓</td><td>M12×25L</td>
        </tr>
        <tr>
          <td>全案數量</td><td class="red-q">112 支 (8/柱)</td><td class="red-q">112 顆 (16/榀)</td><td class="red-q">168 顆 (8/處)</td><td class="red-q">288 顆</td><td class="red-q">28 顆</td><td class="red-q">406 顆 (203組)</td>
        </tr>
        <tr>
          <td>鎖固檢核</td><td>☐ 植筋拉拔+雙華司</td><td>☐ 初鎖→終鎖畫線</td><td>☐ 定扭力扳手檢驗</td><td>☐ 貼合無縫隙</td><td>☐ BR1 斜撐先鎖</td><td>☐ 全數點檢補漆</td>
        </tr>
      </tbody>
    </table>
  </div>
</section>

</body>
</html>
"""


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
