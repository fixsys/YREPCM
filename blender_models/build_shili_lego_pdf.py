"""
8-Page Detailed A4 Portrait DIY-Style Engineering Assembly Manual (YuanRong Official Brand Colors & Logo)
Target: 澎湖嵵裡國小風雨球場 (A-5 結構簽證圖, 22m × 31.5m, 156.75 kWp)
Style:
  - Official YuanRong Logo (frontend/public/logo.png) + Brand Palette:
      * Ocean Blue:   #2b88b3 / Deep Navy-Teal: #195670
      * Cyan-Teal:    #439694 / Emerald Green:  #4e9868 / Highlight: #239b78
      * Slate Gray:   #4b5563 / Pure Crisp White Backgrounds (1204.jpg / 01.jpg clean illustration look)
  - 8 Full Pages (No cramming, crystal-clear large diagrams & state-accurate callout bubbles!):
      P.1: 元融官方頁首 + 施工前必讀防呆注意 + 12 格全構件圓角斷面圖鑑與精確數量表
      P.2: 非等距柱網 (5/5/5.5/5.5/5.5/5m) 14柱放樣定位大圖 + 全案螺栓/錨栓 (1,114顆) 規格鎖固總表
      P.3: 【第一階段：土木與連續基礎篇】Step 1 ~ Step 4 (開挖放樣 → 100mm PC打底 → 800×700雙層鋼筋籠 → RC連續地梁澆置，附鋼筋與地梁放大泡泡!)
      P.4: 【第二階段：柱腳與主剛構門架篇】Step 5 ~ Step 8 (無柱純底板植筋 8-M20×170L → 吊立14支主柱 SC → 首兩榀 A/B 22m斜梁預組 → 全7榀主斜梁與屋脊加腋鎖固)
      P.5: 【第三階段：縱向繫梁與抗風系統篇】Step 9 ~ Step 12 (主繫梁 E1~E4 → 次梁/抗風梁 CP1~CP4 → 24支 Ø16 交叉風拉桿 → 南北山牆懸挑牛腿與轉角斜撐)
      P.6: 【第四階段：+4.5m設備平台、29排檁條與柱底灌漿篇】Step 13 ~ Step 15 (+4.5m 懸挑平台 BR1/F1~F5/PP4 → 203組檁托與 29排 C150 → 50mm 無收縮砂漿封模灌漿)
      P.7: 【第五階段：屋面浪板、285片光電模組與竣工收尾篇】Step 16 ~ Step 18 (耐海風浪板+L腳+EPDM → 285片同昱550W模組 → 護籠梯/母索/逆變器/14柱防撞墊竣工)
      P.8: 【關鍵節點微距詳圖總覽 ＆ 現場逐項品管驗收簽認表】(A-A未立柱底板 / A-A立柱灌漿 / B-B柱頂剛接 / C-C屋脊加腋 / 地梁鋼筋籠 / 竣工簽認表)
"""

import base64
import os
import subprocess

IMG_DIR = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_yr_renders"
LOGO_PATH = r"c:\Users\user\Desktop\YRPM\frontend\public\logo.png"
OUT_HTML = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_yr_manual_8p.html"
OUT_PDF = r"c:\Users\user\Desktop\YRPM\澎湖嵵裡國小風雨球場_樂高式土木鋼構組裝施工說明書.pdf"
EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def b64_file(path: str) -> str:
    with open(path, "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode("ascii")


def r_img(fname: str) -> str:
    return b64_file(os.path.join(IMG_DIR, fname))


def page_header_html(logo_uri: str, page_title: str, page_no: int, total_pages: int = 8) -> str:
    return f"""
    <div class="yr-topbar">
      <div class="yr-brand">
        <img src="{logo_uri}" class="yr-logo" alt="YuanRong Logo" />
        <div>
          <div class="yr-cname">元融科技 <span class="yr-en">YUANRONG TECHNOLOGY</span></div>
          <div class="yr-sub">澎湖縣嵵裡國小風雨球場（22m×31.5m · 156.75 kWp）｜土木與鋼構組裝說明書</div>
        </div>
      </div>
      <div class="yr-pbadge">
        <span class="ptag">{page_title}</span>
        <span class="pnum">P.{page_no} / {total_pages}</span>
      </div>
    </div>
    """


def step_card_html(num: int, title: str, badge: str, img_uri: str, bullets: list, warn: str, bubble_uri: str = "", bubble_label: str = "") -> str:
    li_html = "".join(f"<li>{b}</li>" for b in bullets)
    bubble_html = ""
    if bubble_uri:
        bubble_html = f"""
        <div class="zoom-bubble">
          <div class="zoom-circle"><img src="{bubble_uri}" alt="Zoom" /></div>
          <span>{bubble_label}</span>
        </div>
        """
    return f"""
    <div class="step-box">
      <div class="step-head">
        <span class="s-num">STEP {num:02d}</span>
        <span class="s-title">{title}</span>
        <span class="s-part-pill">{badge}</span>
      </div>
      <div class="step-canvas">
        <img class="iso-img" src="{img_uri}" alt="Step {num}" />
        {bubble_html}
      </div>
      <div class="step-notes">
        <ol class="s-ol">{li_html}</ol>
        <div class="s-warn">★ {warn}</div>
      </div>
    </div>
    """


def build_html() -> str:
    logo = b64_file(LOGO_PATH)

    # Load all 24 renders
    im = {k: r_img(f"{k}.png") for k in [
        "step_01_trench", "step_02_pc_pad", "step_03_rebar", "step_04_rc_beam",
        "step_05_baseplate", "step_06_columns", "step_07_rafters_ab", "step_08_rafters_all",
        "step_09_e_beams", "step_10_cp_beams", "step_11_windrods", "step_12_outriggers",
        "step_13_platform", "step_14_purlins", "step_15_grout",
        "step_16_roofdeck", "step_17_pv285", "step_18_complete",
        "mac_rebar_pc", "mac_rc_beam", "mac_base_nocol", "mac_base_withcol", "mac_coltop_bb", "mac_ridge_cc",
    ]}

    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<title>澎湖嵵裡國小風雨球場｜元融科技 土木與鋼構組裝說明書</title>
<style>
  @page {{
    size: A4 portrait;
    margin: 0;
  }}
  * {{ box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }}
  :root {{
    --yr-navy: #195670;
    --yr-blue: #2b88b3;
    --yr-teal: #439694;
    --yr-green: #4e9868;
    --yr-light: #eef7f6;
    --yr-border: #cbd5e1;
    --yr-dark: #1e293b;
  }}
  body {{
    margin: 0; padding: 0;
    font-family: "Microsoft JhengHei", "Noto Sans TC", sans-serif;
    color: var(--yr-dark);
    background: #ffffff;
  }}
  .page {{
    width: 210mm;
    height: 297mm;
    padding: 7mm 8.5mm;
    page-break-after: always;
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: #ffffff;
  }}

  /* Top Brand Bar */
  .yr-topbar {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2.5px solid var(--yr-blue);
    padding-bottom: 2.5mm;
    margin-bottom: 3mm;
  }}
  .yr-brand {{ display: flex; align-items: center; gap: 3mm; }}
  .yr-logo {{ width: 11.5mm; height: 11.5mm; object-fit: contain; }}
  .yr-cname {{ font-size: 13.5pt; font-weight: 900; color: var(--yr-navy); line-height: 1.15; }}
  .yr-en {{ font-size: 8pt; font-weight: 800; color: var(--yr-teal); letter-spacing: 0.8px; margin-left: 1.5mm; }}
  .yr-sub {{ font-size: 7.7pt; color: #475569; font-weight: 700; margin-top: 0.5mm; white-space: nowrap; }}
  .yr-pbadge {{ display: flex; align-items: center; gap: 1.8mm; flex-shrink: 0; white-space: nowrap; }}
  .yr-pbadge .ptag {{
    background: linear-gradient(90deg, var(--yr-blue), var(--yr-teal));
    color: #fff; font-size: 8pt; font-weight: 800; padding: 1mm 2.8mm; border-radius: 99px; white-space: nowrap;
  }}
  .yr-pbadge .pnum {{
    background: #f1f5f9; color: var(--yr-navy); font-family: Consolas, monospace;
    font-size: 8.8pt; font-weight: 900; padding: 1mm 2.4mm; border-radius: 5px; border: 1px solid #cbd5e1; white-space: nowrap;
  }}

  /* Section Banner */
  .sec-bar {{
    display: flex; align-items: center; justify-content: space-between;
    border-bottom: 2px solid var(--yr-teal);
    margin: 1.5mm 0 2.5mm 0;
  }}
  .sec-tab {{
    background: var(--yr-navy);
    color: #fff; font-size: 9.8pt; font-weight: 800; padding: 1mm 5mm;
    border-top-left-radius: 5px; border-top-right-radius: 5px;
  }}
  .sec-legend {{ font-size: 8pt; font-weight: 800; color: var(--yr-navy); }}
  .dot-teal {{ display: inline-block; width: 8px; height: 8px; background: #239e7a; border-radius: 2px; margin-right: 3px; }}
  .dot-blue {{ display: inline-block; width: 8px; height: 8px; background: #2685b8; border-radius: 2px; margin: 0 3px 0 8px; }}
  .dot-gray {{ display: inline-block; width: 8px; height: 8px; background: #56616e; border-radius: 2px; margin: 0 3px 0 8px; }}

  /* Notice Box (01.jpg inspired, YuanRong styled) */
  .notice-card {{
    background: var(--yr-light);
    border: 1.5px solid var(--yr-teal);
    border-left: 5px solid var(--yr-green);
    border-radius: 6px;
    padding: 2.5mm 3.5mm;
    margin-bottom: 3mm;
  }}
  .notice-card h3 {{
    margin: 0 0 1.2mm 0; font-size: 10pt; color: var(--yr-navy); display: flex; align-items: center; gap: 2mm;
  }}
  .notice-card ul {{ margin: 0; padding-left: 4.5mm; font-size: 8pt; line-height: 1.48; color: #1e293b; font-weight: 700; }}
  .notice-card b {{ color: #0f766e; }}

  /* 12-Part Visual Catalog Cards (1204.jpg rounded-box style!) */
  .catalog-grid {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 2mm;
    margin-bottom: 2mm;
  }}
  .cat-item {{
    border: 1.4px solid #475569;
    border-radius: 7px;
    padding: 1.6mm 2mm;
    background: #fff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 35mm;
  }}
  .cat-top {{ display: flex; justify-content: space-between; align-items: center; gap: 1mm; }}
  .cat-code {{
    background: var(--yr-navy); color: #fff; font-family: Consolas, monospace;
    font-size: 7.6pt; font-weight: 900; padding: 0.4mm 1.8mm; border-radius: 4px; white-space: nowrap;
  }}
  .cat-qty {{ color: #0f766e; font-size: 7.8pt; font-weight: 900; background: #ccfbf1; padding: 0.3mm 1.6mm; border-radius: 4px; white-space: nowrap; }}
  .cat-svg {{ height: 12.5mm; display: flex; align-items: center; justify-content: center; }}
  .cat-svg svg {{ width: 90%; height: 100%; }}
  .cat-name {{ font-size: 7.4pt; font-weight: 800; color: #1e293b; line-height: 1.22; }}
  .cat-spec {{ font-size: 6.7pt; color: #64748b; font-weight: 700; line-height: 1.2; margin-top: 0.4mm; }}

  /* Standard Tables */
  .yr-table {{ width: 100%; border-collapse: collapse; font-size: 7.7pt; }}
  .yr-table th {{ background: var(--yr-navy); color: #fff; padding: 1.3mm 2mm; text-align: left; font-weight: 800; }}
  .yr-table td {{ border-bottom: 1px solid #cbd5e1; padding: 1.2mm 2mm; font-weight: 700; color: #1e293b; }}
  .yr-table tr:nth-child(even) td {{ background: #f8fafc; }}
  .yr-table td.mono {{ font-family: Consolas, monospace; font-weight: 900; color: var(--yr-navy); }}
  .yr-table td.num {{ color: #0f766e; font-weight: 900; text-align: right; }}

  /* 2x2 Detailed Step Grid (Pages 3, 4, 5) */
  .grid-2x2 {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 3.2mm;
    flex: 1;
    min-height: 0;
  }}
  /* 3-Row Wide Step Stack (Pages 6, 7) */
  .stack-3 {{
    display: grid;
    grid-template-rows: repeat(3, 1fr);
    gap: 3mm;
    flex: 1;
    min-height: 0;
  }}
  .stack-3 .step-box {{
    display: grid;
    grid-template-columns: 1.25fr 1fr;
    grid-template-rows: auto 1fr;
  }}
  .stack-3 .step-head {{ grid-column: 1 / -1; }}
  .stack-3 .step-canvas {{ border-right: 1px dashed #cbd5e1; border-bottom: none; }}

  .step-box {{
    border: 1.5px solid #94a3b8;
    border-radius: 8px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: #ffffff;
  }}
  .step-head {{
    background: #f1f5f9;
    border-bottom: 1.5px solid #cbd5e1;
    padding: 1.4mm 2.5mm;
    display: flex;
    align-items: center;
    gap: 2mm;
  }}
  .s-num {{
    background: var(--yr-blue);
    color: #fff;
    font-family: Consolas, monospace;
    font-size: 8.2pt;
    font-weight: 900;
    padding: 0.5mm 2mm;
    border-radius: 4px;
    white-space: nowrap;
    flex-shrink: 0;
  }}
  .s-title {{ font-size: 8.6pt; font-weight: 900; color: #0f172a; flex: 1; line-height: 1.22; }}
  .s-part-pill {{
    background: #e0f2fe;
    color: var(--yr-navy);
    border: 1px solid #7dd3fc;
    font-size: 7pt;
    font-weight: 800;
    padding: 0.3mm 1.8mm;
    border-radius: 99px;
    white-space: nowrap;
    flex-shrink: 0;
  }}
  .step-canvas {{
    flex: 1;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #ffffff;
    min-height: 0;
    padding: 1mm;
    border-bottom: 1px dashed #cbd5e1;
  }}
  .step-canvas img.iso-img {{
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }}
  .zoom-bubble {{
    position: absolute;
    right: 2.2mm;
    bottom: 3mm;
    width: 29mm;
    height: 29mm;
    display: flex;
    align-items: center;
    justify-content: center;
  }}
  .zoom-circle {{
    width: 100%;
    height: 100%;
    border-radius: 50%;
    border: 2px solid var(--yr-blue);
    background: #ffffff;
    box-shadow: 0 3px 10px rgba(15,23,42,0.22);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }}
  .zoom-circle img {{ width: 118%; height: 118%; object-fit: cover; }}
  .zoom-bubble span {{
    position: absolute;
    bottom: -1.8mm;
    left: 50%;
    transform: translateX(-50%);
    white-space: nowrap;
    background: var(--yr-navy);
    color: #fff;
    font-size: 6.4pt;
    font-weight: 800;
    text-align: center;
    padding: 0.4mm 2mm;
    border-radius: 99px;
    border: 1px solid #fff;
    box-shadow: 0 1px 4px rgba(15,23,42,0.25);
  }}

  .step-notes {{
    padding: 1.8mm 2.6mm;
    background: #f8fafc;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1mm;
  }}
  .s-ol {{
    margin: 0;
    padding-left: 4.2mm;
    font-size: 7.5pt;
    line-height: 1.38;
    color: #1e293b;
    font-weight: 600;
  }}
  .s-ol li {{ margin-bottom: 0.5mm; }}
  .s-warn {{
    font-size: 7.3pt;
    font-weight: 800;
    color: #0f766e;
    background: #ccfbf1;
    padding: 0.8mm 2mm;
    border-radius: 4px;
    border-left: 3px solid var(--yr-green);
  }}

  /* Page 8 Macro Grid */
  .macro-grid-6 {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 3mm;
    margin-bottom: 3.5mm;
  }}
  .mac-card {{
    border: 1.4px solid #94a3b8;
    border-radius: 7px;
    overflow: hidden;
    background: #fff;
  }}
  .mac-card .m-img {{ height: 40mm; display: flex; align-items: center; justify-content: center; border-bottom: 1px solid #e2e8f0; }}
  .mac-card .m-img img {{ width: 100%; height: 100%; object-fit: contain; }}
  .mac-card .m-body {{ padding: 1.8mm 2.2mm; background: #f8fafc; }}
  .mac-card .m-t {{ font-size: 8.3pt; font-weight: 900; color: var(--yr-navy); margin-bottom: 0.6mm; }}
  .mac-card .m-d {{ font-size: 7.2pt; color: #334155; font-weight: 700; line-height: 1.35; margin: 0; }}
</style>
</head>
<body>

<!-- ==================== PAGE 1: OFFICIAL HEADER + 12-PART VISUAL CATALOG + SUMMARY ==================== -->
<section class="page">
  {page_header_html(logo, "零件圖鑑與總清點表", 1)}

  <div class="notice-card">
    <h3>🛡️ 施工前必讀防呆須知（進場點料與放樣前請全體工班詳閱）</h3>
    <ul>
      <li><b>1. 非等距柱網防呆：</b>縱向共 6 跨（全長 31.50m），兩端 A-B、B-C、F-G 為 <b>5.00m</b>，中間 C-D、D-E、E-F 三跨為 <b>5.50m</b>，卸貨時務必將 5.0m 與 5.5m 構件分區標色堆放。</li>
      <li><b>2. 專用平台柱對位：</b>軸 5 北端 <b>A5(SC7)</b> 與 <b>B5(SC5)</b> 於 +4.5m 處預焊有懸挑設備平台托座，立柱前務必核對柱身鋼印，嚴禁與一般柱混裝。</li>
      <li><b>3. 空間穩定原則：</b>首兩榀門架（軸 A、軸 B）吊立後，必須立即鎖上縱向繫梁 E1/E3 與 Ø16 交叉風拉桿形成穩定剛性盒體，始可依序往南推進至軸 G。</li>
    </ul>
  </div>

  <div class="sec-bar">
    <span class="sec-tab">土木基礎 ＆ 鋼構零件圖鑑總表（共 12 大類）</span>
    <span class="sec-legend">開箱進場請逐項核對斷面規格、材質與支數</span>
  </div>

  <div class="catalog-grid">
    <!-- 1. PC & RC Grade Beam -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">GB-1/5</span><span class="cat-qty">2 條 (33.2m)</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <rect x="18" y="38" width="94" height="8" fill="#cbd5e1" stroke="#334155" stroke-width="1.2"/>
          <rect x="26" y="10" width="78" height="28" fill="#439694" stroke="#195670" stroke-width="1.5"/>
          <rect x="32" y="15" width="66" height="18" fill="none" stroke="#fff" stroke-width="1.2" stroke-dasharray="3,2"/>
        </svg>
      </div>
      <div><div class="cat-name">連續基礎地梁 + 100mm PC層</div><div class="cat-spec">RC 800×700mm (GL-0.70m) · 280kg/cm²</div></div>
    </div>
    <!-- 2. Baseplate + Anchors -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">BP-A</span><span class="cat-qty">14 組 + 112 錨</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <rect x="35" y="28" width="60" height="8" fill="#2b88b3" stroke="#195670" stroke-width="1.4"/>
          <polygon points="61,12 69,12 69,28 61,28" fill="#439694" stroke="#195670" stroke-width="1.2"/>
          <line x1="43" y1="8" x2="43" y2="48" stroke="#334155" stroke-width="2.5"/>
          <line x1="87" y1="8" x2="87" y2="48" stroke="#334155" stroke-width="2.5"/>
        </svg>
      </div>
      <div><div class="cat-name">柱腳底板 + 十字加勁肋 + 錨栓</div><div class="cat-spec">PL20×500×500 + 8-M20×170L/柱</div></div>
    </div>
    <!-- 3. Main Column SC -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">SC1~SC7</span><span class="cat-qty">14 支</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <polygon points="16,10 42,10 42,17 33,17 33,37 42,37 42,44 16,44 16,37 25,37 25,17 16,17" fill="#195670"/>
          <polygon points="42,10 114,4 114,11 42,17" fill="#2b88b3"/>
          <polygon points="33,17 108,11 108,31 33,37" fill="#439694"/>
          <polygon points="42,37 114,31 114,38 42,44" fill="#195670"/>
        </svg>
      </div>
      <div><div class="cat-name">主鋼柱 (軸1與軸5各7支)</div><div class="cat-spec">RH 300×300×10×15 · SN400B (簷高7m)</div></div>
    </div>
    <!-- 4. Main Gable Rafter SG -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">SG1~SG6</span><span class="cat-qty">14 支 (7榀)</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <polygon points="12,34 65,12 118,34 118,40 65,22 12,40" fill="#2b88b3" stroke="#195670" stroke-width="1.3"/>
          <polygon points="50,18 65,12 80,18 65,28" fill="#4e9868"/>
        </svg>
      </div>
      <div><div class="cat-name">22m 雙坡主斜梁 (含屋脊加腋)</div><div class="cat-spec">RH 400×200×8×13 · 坡度6° · 加腋3,668mm</div></div>
    </div>
    <!-- 5. Ridge & ColTop Rigid Plates -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">JT-BB/CC</span><span class="cat-qty">柱頂14 + 屋脊7</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <rect x="20" y="10" width="36" height="32" rx="2" fill="#439694" stroke="#195670" stroke-width="1.4"/>
          <circle cx="29" cy="18" r="2.2" fill="#fff"/><circle cx="47" cy="18" r="2.2" fill="#fff"/>
          <circle cx="29" cy="34" r="2.2" fill="#fff"/><circle cx="47" cy="34" r="2.2" fill="#fff"/>
          <rect x="70" y="8" width="40" height="36" rx="2" fill="#2b88b3" stroke="#195670" stroke-width="1.4"/>
          <circle cx="80" cy="16" r="2" fill="#fff"/><circle cx="100" cy="16" r="2" fill="#fff"/>
          <circle cx="80" cy="26" r="2" fill="#fff"/><circle cx="100" cy="26" r="2" fill="#fff"/>
          <circle cx="80" cy="36" r="2" fill="#fff"/><circle cx="100" cy="36" r="2" fill="#fff"/>
        </svg>
      </div>
      <div><div class="cat-name">柱頂剛接蓋板 B-B / 屋脊端板 C-C</div><div class="cat-spec">PL16×300×502 / PL19×380×682</div></div>
    </div>
    <!-- 6. Longitudinal Tie Beams E1~E4 -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">E1 ~ E4</span><span class="cat-qty">18 支</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <rect x="14" y="16" width="102" height="20" fill="#439694" stroke="#195670" stroke-width="1.4"/>
          <line x1="14" y1="20" x2="116" y2="20" stroke="#fff" stroke-width="1.2"/>
          <line x1="14" y1="32" x2="116" y2="32" stroke="#fff" stroke-width="1.2"/>
          <circle cx="22" cy="26" r="2.2" fill="#fff"/><circle cx="108" cy="26" r="2.2" fill="#fff"/>
        </svg>
      </div>
      <div><div class="cat-name">縱向主繫梁 (屋脊G3 &amp; 柱頂G1/G5)</div><div class="cat-spec">RH 300×150×6.5×9 (5.0m×9 + 5.5m×9)</div></div>
    </div>
    <!-- 7. Secondary & Wind Beams CP1~CP4 -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">CP1~CP4</span><span class="cat-qty">24 支</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <rect x="18" y="19" width="94" height="15" fill="#4e9868" stroke="#195670" stroke-width="1.4"/>
          <circle cx="25" cy="26.5" r="2" fill="#fff"/><circle cx="105" cy="26.5" r="2" fill="#fff"/>
        </svg>
      </div>
      <div><div class="cat-name">屋面次梁 CP1/2 &amp; +6m抗風梁 CP3/4</div><div class="cat-spec">RH 250×125×6×9 (5.0m×12 + 5.5m×12)</div></div>
    </div>
    <!-- 8. Wind Rods & Outriggers -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">WR / OR</span><span class="cat-qty">拉桿24 + 牛腿22</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <line x1="20" y1="10" x2="110" y2="42" stroke="#195670" stroke-width="2.5"/>
          <line x1="20" y1="42" x2="110" y2="10" stroke="#4e9868" stroke-width="2.5"/>
          <rect x="57" y="21" width="16" height="10" rx="2" fill="#fff" stroke="#195670" stroke-width="1.5"/>
        </svg>
      </div>
      <div><div class="cat-name">Ø16 交叉風拉桿(含花籃) &amp; 山牆牛腿</div><div class="cat-spec">配置於 A-B / C-D / F-G 三跨 &amp; 南北端</div></div>
    </div>
    <!-- 9. +4.5m Platform -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">PLAT+4.5</span><span class="cat-qty">梁7支 + 掛架4</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <rect x="25" y="14" width="75" height="7" fill="#2b88b3" stroke="#195670" stroke-width="1.3"/>
          <line x1="28" y1="14" x2="28" y2="46" stroke="#475569" stroke-width="5"/>
          <line x1="30" y1="42" x2="72" y2="21" stroke="#4e9868" stroke-width="3.5"/>
        </svg>
      </div>
      <div><div class="cat-name">+4.5m 懸挑設備平台 (軸5 A~B跨)</div><div class="cat-spec">F1~F5 + BR1斜撐(RH150×75) + PP4掛架</div></div>
    </div>
    <!-- 10. 29 Purlins + 203 Cleats -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">PP / CL</span><span class="cat-qty">29 排 + 203 托</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <path d="M26,10 L52,10 L52,19 L47,19 L47,15 L32,15 L32,38 L47,38 L47,34 L52,34 L52,43 L26,43 Z" fill="#195670"/>
          <path d="M72,14 L72,43 L102,43 L102,36 L79,36 L79,14 Z" fill="#439694" stroke="#195670" stroke-width="1.2"/>
        </svg>
      </div>
      <div><div class="cat-name">C150 屋面連續檁條 &amp; L105 檁托</div><div class="cat-spec">C150×50×20×3.2 (K35) + L105×70×4.5</div></div>
    </div>
    <!-- 11. Roof Deck & 285 PV -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">DECK/PV</span><span class="cat-qty">浪板 + 285 片</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <polyline points="12,38 24,28 36,38 48,28 60,38 72,28 84,38 96,28 108,38 118,30" fill="none" stroke="#475569" stroke-width="2.5"/>
          <rect x="24" y="12" width="82" height="11" fill="#195670" stroke="#2b88b3" stroke-width="1.4"/>
        </svg>
      </div>
      <div><div class="cat-name">壓型浪板・鋁擠軌道・同昱 550W 模組</div><div class="cat-spec">左坡8列+右坡7列 × 19行 = 156.75 kWp</div></div>
    </div>
    <!-- 12. Safety, Inverters & Crash Pads -->
    <div class="cat-item">
      <div class="cat-top"><span class="cat-code">SAFE/MEP</span><span class="cat-qty">逆變器3 + 護墊14</span></div>
      <div class="cat-svg">
        <svg viewBox="0 0 130 52">
          <rect x="22" y="10" width="24" height="32" rx="3" fill="#4e9868" stroke="#195670" stroke-width="1.3"/>
          <line x1="65" y1="8" x2="65" y2="44" stroke="#195670" stroke-width="2.5"/>
          <line x1="82" y1="8" x2="82" y2="44" stroke="#195670" stroke-width="2.5"/>
          <line x1="65" y1="16" x2="82" y2="16" stroke="#439694" stroke-width="2"/>
          <line x1="65" y1="26" x2="82" y2="26" stroke="#439694" stroke-width="2"/>
          <line x1="65" y1="36" x2="82" y2="36" stroke="#439694" stroke-width="2"/>
          <rect x="96" y="14" width="16" height="28" rx="4" fill="#facc15" stroke="#ca8a04" stroke-width="1.3"/>
        </svg>
      </div>
      <div><div class="cat-name">50kW逆變器・護籠梯・雙母索・防撞墊</div><div class="cat-spec">SUS304 50/100cm 雙鋼索 + 14柱護套</div></div>
    </div>
  </div>

  <!-- Complete Steel & Civil BOM Summary Table -->
  <table class="yr-table" style="margin-top:auto;">
    <thead>
      <tr><th>階段分袋</th><th>圖面代號</th><th>主要構件規格</th><th>材質</th><th style="text-align:right;">全案總數量</th></tr>
    </thead>
    <tbody>
      <tr><td>袋 1｜土木基礎</td><td class="mono">PC / GB / BP</td><td>100mm PC打底 + 800×700 RC連續地梁 + PL20×500底板 + 50mm無收縮砂漿</td><td>RC 280 / SN400B</td><td class="num">2 條地梁 / 14 座柱腳</td></tr>
      <tr><td>袋 2｜主剛構門架</td><td class="mono">SC1~7 / SG1~6</td><td>RH300×300×10×15 主柱 + RH400×200×8×13 斜梁(含3,668mm屋脊加腋)</td><td>SN400B 熱浸鍍鋅</td><td class="num">14 支柱 + 14 支斜梁</td></tr>
      <tr><td>袋 3｜次梁與抗風</td><td class="mono">E1~4 / CP1~4 / WR</td><td>RH300×150 繫梁(18) + RH250×125 次梁/抗風梁(24) + Ø16風拉桿(24) + 牛腿(22)</td><td>SN400B / A36</td><td class="num">88 組件</td></tr>
      <tr><td>袋 4｜平台與檁條</td><td class="mono">F1~5 / BR1 / PP</td><td>+4.5m平台 RH150×75(7) + PP4掛架(4) + C150×50檁條(29排) + L105檁托(203)</td><td>SN400B / K35</td><td class="num">29 排檁條 / 203 檁托</td></tr>
      <tr><td>袋 5｜浪板光電安全</td><td class="mono">DECK / PV / SAFE</td><td>878m²耐蝕浪板 + 同昱550W模組(285片) + 50kW逆變器(3) + 護籠梯/母索/防撞墊</td><td>SUS304 / 陽極鋁</td><td class="num">285 片 (156.75 kWp)</td></tr>
    </tbody>
  </table>
</section>

<!-- ==================== PAGE 2: LARGE COLUMN GRID MAP + COMPLETE BOLT SCHEDULE ==================== -->
<section class="page">
  {page_header_html(logo, "柱網放樣定位與螺栓總表", 2)}

  <div class="sec-bar">
    <span class="sec-tab">全區非等距柱網（22.00m × 31.50m）與 14 柱編號放樣定位大圖</span>
    <span class="sec-legend">放樣基準：先定軸 1 與軸 5 淨距 22.00m，再彈設 A~G 七道軸線</span>
  </div>

  <div style="border:1.5px solid #64748b;border-radius:8px;padding:4mm;background:#f8fafc;margin-bottom:4mm;">
    <svg viewBox="0 0 760 330" style="width:100%;height:auto;display:block;">
      <!-- Roof Projection 36.3 x 24.2m -->
      <rect x="30" y="24" width="700" height="262" fill="#eef7f6" stroke="#2b88b3" stroke-width="2" stroke-dasharray="8,5" rx="5"/>
      <text x="44" y="42" font-size="10.5" fill="#195670" font-weight="900">虛線外框：屋面總投影 36.30 m × 24.20 m（南北山牆由懸挑牛腿各外伸 2.40 m，東西簷口各外伸 1.10 m）</text>

      <!-- Continuous Grade Beams Line 5 (top) & Line 1 (bottom) -->
      <rect x="78" y="68" width="604" height="16" fill="#cbd5e1" stroke="#334155" stroke-width="1.5"/>
      <rect x="78" y="242" width="604" height="16" fill="#cbd5e1" stroke="#334155" stroke-width="1.5"/>
      <text x="380" y="62" font-size="10.5" fill="#195670" font-weight="900" text-anchor="middle">軸 5 連續基礎地梁（寬 800mm × 深 700mm · 底鋪 100mm PC 打底層）</text>
      <text x="380" y="273" font-size="10.5" fill="#195670" font-weight="900" text-anchor="middle">軸 1 連續基礎地梁（寬 800mm × 深 700mm · 底鋪 100mm PC 打底層）</text>

      <!-- +4.5m Cantilevered Equipment Platform at Line 5 A-B -->
      <rect x="90" y="45" width="92" height="23" fill="#ccfbf1" stroke="#0f766e" stroke-width="2" rx="3"/>
      <text x="136" y="60" font-size="9.5" fill="#0f766e" font-weight="900" text-anchor="middle">+4.5m 懸挑平台(5×1.5m)</text>

      <!-- Frame Grid Lines A=90, B=182, C=274, D=375, E=476, F=577, G=669 -->
      <g stroke="#64748b" stroke-width="1.2" stroke-dasharray="4,3">
        <line x1="90" y1="76" x2="90" y2="250"/><line x1="182" y1="76" x2="182" y2="250"/>
        <line x1="274" y1="76" x2="274" y2="250"/><line x1="375" y1="76" x2="375" y2="250"/>
        <line x1="476" y1="76" x2="476" y2="250"/><line x1="577" y1="76" x2="577" y2="250"/>
        <line x1="669" y1="76" x2="669" y2="250"/>
      </g>

      <!-- Wind Rod Bracing X in A-B, C-D, F-G -->
      <g stroke="#4e9868" stroke-width="2" opacity="0.85">
        <line x1="90" y1="84" x2="182" y2="242"/><line x1="182" y1="84" x2="90" y2="242"/>
        <line x1="274" y1="84" x2="375" y2="242"/><line x1="375" y1="84" x2="274" y2="242"/>
        <line x1="577" y1="84" x2="669" y2="242"/><line x1="669" y1="84" x2="577" y2="242"/>
      </g>

      <!-- Ridge Line G3 -->
      <line x1="90" y1="163" x2="669" y2="163" stroke="#2b88b3" stroke-width="2.5"/>
      <text x="380" y="157" font-size="10.5" fill="#195670" font-weight="900" text-anchor="middle">屋脊中心線 G3（雙坡 6° · 3,668mm 變斷面加腋 C-C 接合處）</text>

      <!-- 14 Columns -->
      <g fill="#239e7a" stroke="#195670" stroke-width="1.6">
        <rect x="84" y="70" width="12" height="12"/><rect x="176" y="70" width="12" height="12"/>
        <rect x="268" y="70" width="12" height="12"/><rect x="369" y="70" width="12" height="12"/>
        <rect x="470" y="70" width="12" height="12"/><rect x="571" y="70" width="12" height="12"/><rect x="663" y="70" width="12" height="12"/>
        <rect x="84" y="244" width="12" height="12"/><rect x="176" y="244" width="12" height="12"/>
        <rect x="268" y="244" width="12" height="12"/><rect x="369" y="244" width="12" height="12"/>
        <rect x="470" y="244" width="12" height="12"/><rect x="571" y="244" width="12" height="12"/><rect x="663" y="244" width="12" height="12"/>
      </g>

      <!-- Exact Column Marks -->
      <g font-size="9.8" font-weight="900" fill="#0f172a" text-anchor="middle">
        <text x="90" y="98">A5 (SC7★)</text><text x="182" y="98">B5 (SC5★)</text><text x="274" y="98">C5 (SC1)</text>
        <text x="375" y="98">D5 (SC1)</text><text x="476" y="98">E5 (SC1)</text><text x="577" y="98">F5 (SC1)</text><text x="669" y="98">G5 (SC3)</text>
        <text x="90" y="238">A1 (SC6)</text><text x="182" y="238">B1 (SC2)</text><text x="274" y="238">C1 (SC2)</text>
        <text x="375" y="238">D1 (SC2)</text><text x="476" y="238">E1 (SC2)</text><text x="577" y="238">F1 (SC2)</text><text x="669" y="238">G1 (SC4)</text>
      </g>

      <!-- Axis Circles & Bay Dimensions -->
      <g font-size="11" font-weight="900" text-anchor="middle">
        <text x="90" y="318" fill="#195670">軸A</text><text x="182" y="318" fill="#195670">軸B</text>
        <text x="274" y="318" fill="#195670">軸C</text><text x="375" y="318" fill="#195670">軸D</text>
        <text x="476" y="318" fill="#195670">軸E</text><text x="577" y="318" fill="#195670">軸F</text><text x="669" y="318" fill="#195670">軸G</text>

        <text x="136" y="302" fill="#2b88b3">5,000 mm</text>
        <text x="228" y="302" fill="#2b88b3">5,000 mm</text>
        <text x="324" y="302" fill="#0f766e">5,500 mm</text>
        <text x="425" y="302" fill="#0f766e">5,500 mm</text>
        <text x="526" y="302" fill="#0f766e">5,500 mm</text>
        <text x="623" y="302" fill="#2b88b3">5,000 mm</text>
      </g>
      <text x="712" y="163" font-size="11" font-weight="900" fill="#195670" transform="rotate(-90 712 163)" text-anchor="middle">淨跨距 22,000 mm</text>
    </svg>
  </div>

  <div class="sec-bar">
    <span class="sec-tab">全案高強度螺栓、化學錨栓與自攻鎖固分類明細表</span>
    <span class="sec-legend">總計 1,114 組結構螺栓｜初鎖(50%扭力) → 校正垂直高程 → 終鎖(100%扭力並畫防鬆白線)</span>
  </div>

  <table class="yr-table">
    <thead>
      <tr>
        <th>對應步驟</th><th>接合部位與詳圖編號</th><th>接合鋼板規格</th><th>螺栓規格與材質</th><th>單處數量</th><th style="text-align:right;">全案總數</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Step 05</td><td>柱腳底板 A-A (14柱)</td><td class="mono">PL20×500×500 + 十字肋</td><td>M20×170L 化學錨栓 (含雙華司)</td><td>8 支 / 柱</td><td class="num">112 支</td></tr>
      <tr><td>Step 07~08</td><td>屋脊主梁對接 C-C (上端板)</td><td class="mono">PL19×380×682</td><td>M20×80L (F10T / A325 高強)</td><td>16 顆 / 榀</td><td class="num">112 顆</td></tr>
      <tr><td>Step 07~08</td><td>屋脊主梁對接 D-D (下翼貼板)</td><td class="mono">PL16×200×458</td><td>M20×70L (F10T / A325 高強)</td><td>8 顆 / 榀</td><td class="num">56 顆</td></tr>
      <tr><td>Step 07~08</td><td>梁柱柱頂剛接 B-B (14處)</td><td class="mono">PL16×300×502 雙層斜蓋板</td><td>M20×70L (F10T / A325 高強)</td><td>8 顆 / 處</td><td class="num">112 顆</td></tr>
      <tr><td>Step 09</td><td>縱向主繫梁 E1~E4 腹板剪力板</td><td class="mono">PL10×120×260</td><td>M20×60L 高強度螺栓</td><td>4 顆 × 2端 × 18支</td><td class="num">144 顆</td></tr>
      <tr><td>Step 10</td><td>次梁/抗風梁 CP1~CP4 腹板剪力板</td><td class="mono">PL10×120×200</td><td>M20×60L 高強度螺栓</td><td>3 顆 × 2端 × 24支</td><td class="num">144 顆</td></tr>
      <tr><td>Step 13</td><td>+4.5m 懸挑平台托梁與 BR1 斜撐</td><td class="mono">PL10×150 / PL10×80</td><td>M16 高強度螺栓組</td><td>2~4 顆 / 節點</td><td class="num">28 顆</td></tr>
      <tr><td>Step 13</td><td>+4.5m 平台逆變器掛架 PP4</td><td class="mono">C150×50×20×3.2 鎖柱</td><td>M12×80L 穿柱螺栓</td><td>2 顆 × 4 支</td><td class="num">8 顆</td></tr>
      <tr><td>Step 14</td><td>屋面 29 排 C150 檁托座 E-E/F-F</td><td class="mono">L105×70×4.5 (單110/續220)</td><td>M12×25L 檁條魚尾螺栓</td><td>2 顆 × 203 組</td><td class="num">406 顆</td></tr>
      <tr><td>Step 16~17</td><td>屋面鋁擠軌道與 285 片模組壓塊</td><td class="mono">L型高腳座 + 中49/側42壓塊</td><td>SUS304 浪峰自攻釘(EPDM) + M8</td><td>依軌道與壓塊配置</td><td class="num">全屋面 1 式</td></tr>
    </tbody>
  </table>
</section>

<!-- ==================== PAGE 3: PHASE 1 CIVIL & CONTINUOUS FOUNDATION (STEPS 1~4) ==================== -->
<section class="page">
  {page_header_html(logo, "第一階段：土木與連續基礎篇 (Step 01 ~ 04)", 3)}
  <div class="sec-bar">
    <span class="sec-tab">第一階段：開挖溝槽 → 100mm PC 打底 → 800×700 地梁綁筋 → RC 連續地梁澆置</span>
    <span class="sec-legend"><span class="dot-teal"></span>元融青綠＝本步新增鋼筋/樣板 <span class="dot-blue"></span>元融藍＝本步新澆置混凝土 <span class="dot-gray"></span>岩灰＝前步已完成</span>
  </div>
  <div class="grid-2x2">
    {step_card_html(
        1, "全站儀放樣與雙側連續基礎溝槽開挖", "溝槽 × 2 條 (GL-0.80m)", im["step_01_trench"],
        [
            "以全站儀定出軸 1（東側）與軸 5（西側）兩條地梁中心線，確認淨跨距精準為 22.00 m。",
            "拉設 A~G 七道非等距基準線（5.0 / 5.0 / 5.5 / 5.5 / 5.5 / 5.0 m）並於兩端釘立木樁樣板。",
            "使用小型怪手沿軸 1、軸 5 開挖寬約 1.40 m、深 GL-0.80 m 之連續條形基槽，槽底原土夯實整平。",
        ],
        "防呆檢查：開挖後務必拉測 A1-G5 與 A5-G1 對角線長度相等，確保矩形無歪斜。",
    )}
    {step_card_html(
        2, "澆置 100mm 厚 PC 混凝土打底層", "PC-1/5 × 2 條 (寬1,000mm)", im["step_02_pc_pad"],
        [
            "於夯實後之 GL-0.80 m 溝槽底部，支設側邊擋條並澆置 140 kg/cm² 素混凝土（PC 打底層）。",
            "PC 層尺寸：寬 1,000 mm × 長 33.40 m × 厚 100 mm（頂面高程控制於 GL-0.70 m）。",
            "待 PC 凝結硬化後，於頂面精準彈出 800 mm 寬地梁邊線與 14 處主柱十字中心墨線。",
        ],
        "防呆檢查：PC 頂面平整度誤差 ≤ ±10 mm，作為地梁鋼筋保護層墊塊之平整承載面。",
    )}
    {step_card_html(
        3, "綁紮 800×700mm 連續地梁雙層鋼筋籠", "主筋 + #4@15 箍筋籠 × 2 條", im["step_03_rebar"],
        [
            "於 PC 墨線內擺設 7.5 cm 混凝土保護層墊塊，依圖綁紮上下層連續主筋（搭接長 ≥ 40d 且錯開）。",
            "穿設封閉式矩形箍筋（#4@15 cm，135° 耐震彎鉤）與腰筋，每交點以鐵絲確實紮緊不鬆動。",
            "於 14 處柱位上方核對箍筋間距，避免後續鑽孔植筋（或預埋樣板）與地梁上層主筋衝突。",
        ],
        "防呆檢查：鋼筋籠兩側與底部保護層淨距須 ≥ 75 mm，澆置前須完成監造查驗拍照。",
        im["mac_rebar_pc"], "PC層+地梁鋼筋籠"
    )}
    {step_card_html(
        4, "組模澆置 800×700mm RC 連續基礎地梁", "GB-1/5 × 2 條 (280 kg/cm²)", im["step_04_rc_beam"],
        [
            "組設雙側地梁模板（內淨寬 800 mm、高 700 mm，頂面齊 GL±0.00 m）並加設斜撐防止爆模。",
            "澆置 280 kg/cm²（4,000 psi）結構混凝土，全程以高頻震動棒分層搗實排除氣泡，現場取樣圓柱試體。",
            "終凝後覆蓋濕麻布澆水養護至少 7 天，拆模後將兩側開挖縫隙分層回填夯實至 GL±0.00 m。",
        ],
        "防呆檢查：14 處柱位頂面混凝土須木鏝刀拉毛整平（高程誤差 ≤ ±5 mm），利於後續無收縮灌漿接合。",
        im["mac_rc_beam"], "800×700 連續地梁"
    )}
  </div>
</section>

<!-- ==================== PAGE 4: PHASE 2 BASEPLATES, COLUMNS & MAIN PORTAL FRAMES (STEPS 5~8) ==================== -->
<section class="page">
  {page_header_html(logo, "第二階段：柱腳與主剛構門架篇 (Step 05 ~ 08)", 4)}
  <div class="sec-bar">
    <span class="sec-tab">第二階段：植筋底板（未立柱） → 吊立 14 支主鋼柱 → 首兩榀預組 → 全 7 榀 22m 主斜梁剛接</span>
    <span class="sec-legend"><span class="dot-teal"></span>元融青綠＝本步新增鋼構/底板 <span class="dot-gray"></span>岩灰＝前步已完成結構（無任何浮空零件）</span>
  </div>
  <div class="grid-2x2">
    {step_card_html(
        5, "植入 112 支 M20×170L 錨栓與安裝 PL20 底板", "BP-A × 14 組 + 錨栓 × 112 支", im["step_05_baseplate"],
        [
            "依 14 處柱心十字線放置鑽孔樣板，鑽孔後嚴格執行「三吹兩刷」清孔，注入結構植筋膠植入 8-M20×170L 錨栓。",
            "植筋固化拉拔合格後，先旋入下層調平螺帽並以水準儀將螺帽頂面統一調至 GL+0.050 m（預留 50mm 灌漿縫）。",
            "套入預焊好 H=100mm 十字立式加勁肋之 PL20×500×500 底板組件（工場與柱身一體焊製者則隨 Step 6 立柱一併落位）。",
        ],
        "注意放大圖：此時尚未立柱！確認每處 8 支 M20 錨栓垂直外露高度一致、螺牙清潔無損。",
        im["mac_base_nocol"], "未立柱底板+8-M20"
    )}
    {step_card_html(
        6, "吊立 14 支主鋼柱 SC1~SC7 並校正垂直度", "SC1~SC7 (RH300×300) × 14 支", im["step_06_columns"],
        [
            "核對鋼柱鋼印：A5 放 SC7、B5 放 SC5（+4.5m 平台柱）、C5~F5 放 SC1、B1~F1 放 SC2、端柱放 SC3/4/6。",
            "25T 吊車吊起鋼柱對準 8 支 M20 錨栓緩緩落於調平螺帽上，立即套入平華司、彈簧華司並對角初鎖上螺帽。",
            "以兩台經緯儀由 X/Y 雙向觀測校正柱身垂直度（柱頂偏移 ≤ 7 mm），拉設臨時鋼索穩固後脫鉤。",
        ],
        "防呆檢查：柱底與地梁頂面之間保留 50 mm 空隙（待全構架校正完於 Step 15 一次無收縮灌漿）。",
    )}
    {step_card_html(
        7, "地面預組首兩榀（軸 A、軸 B）22m 雙坡主斜梁", "SG5+SG6 & SG1+SG2 (共 4 支)", im["step_07_rafters_ab"],
        [
            "於地面枕木上將左右兩支 RH400×200 主斜梁對接成 22 m 全跨山型梁（確認屋脊 3,668mm 變斷面加腋朝下！）。",
            "鎖固屋脊 C-C 端板 PL19×380×682（16-M20×80L）與下翼貼板 PL16×200×458（8-M20×70L）完成預組。",
            "以扁平吊帶兩點平衡起吊軸 A、軸 B 屋架落於柱頂，高空車人員立即對準 B-B 斜蓋板鎖上 8-M20×70L。",
        ],
        "安全鐵律：軸 A、B 兩榀屋架吊上後，必須暫掛縱向繫梁與臨時風索穩定，嚴禁單榀屋架無側撐獨立過夜！",
    )}
    {step_card_html(
        8, "依序完成軸 C ～ 軸 G 全數 7 榀 22m 主斜梁剛接", "SG1~SG4 × 10 支 + 螺栓 280 顆", im["step_08_rafters_all"],
        [
            "沿用地面雙支預組工法，由北往南依序吊裝軸 C、軸 D、軸 E、軸 F、軸 G 其餘 5 榀 22 m 雙坡屋架。",
            "每榀柱頂 B-B 剛接處（PL16×300×502）鎖滿 8-M20×70L，確認柱頂腹板加勁肋 PL8×96 對位齊平。",
            "使用定扭力電動扳手完成全數 7 榀屋脊（16+8 顆/榀）與 14 處柱頂（8 顆/處）初鎖→終鎖，並以白漆畫防鬆線。",
        ],
        "防呆檢查：拉通線檢視軸 A ~ 軸 G 七處屋脊頂點成一直線、雙坡 6° 坡度一致無高低落差。",
        im["mac_coltop_bb"], "柱頂 B-B 剛接"
    )}
  </div>
</section>

<!-- ==================== PAGE 5: PHASE 3 TIE BEAMS, WIND RODS & OUTRIGGERS (STEPS 9~12) ==================== -->
<section class="page">
  {page_header_html(logo, "第三階段：縱向繫梁與抗風系統篇 (Step 09 ~ 12)", 5)}
  <div class="sec-bar">
    <span class="sec-tab">第三階段：縱向主繫梁 E1~E4 → 次梁/抗風梁 CP1~CP4 → 24 支 Ø16 風拉桿 → 南北山牆牛腿</span>
    <span class="sec-legend"><span class="dot-teal"></span>元融青綠＝本步新增組裝構件 <span class="dot-gray"></span>岩灰＝前步已完成結構</span>
  </div>
  <div class="grid-2x2">
    {step_card_html(
        9, "安裝屋脊與兩側柱頂共 18 支縱向主繫梁 E1~E4", "E1/E3(5m)×9 + E2/E4(5.5m)×9", im["step_09_e_beams"],
        [
            "區分長度：5.0 m 的 E1（屋脊 G3）與 E3（柱頂 G1/G5）裝在 A-B、B-C、F-G 跨；5.5 m 的 E2/E4 裝在中間 C-D、D-E、E-F 跨。",
            "將繫梁兩端對準主斜梁/柱頂預焊之魚尾剪力板 PL10×120×260。",
            "每端穿入 4 顆 M20×60L 高強度螺栓（共 144 顆），初鎖對位後全數終鎖畫線。",
        ],
        "防呆檢查：先鎖緊屋脊線與兩側柱頂共 3 道縱向主繫梁，將 7 榀獨立門架串聯成完整立體剛構。",
    )}
    {step_card_html(
        10, "安裝坡面次梁 CP1~CP2 與 +6.0m 抗風縱梁 CP3~CP4", "CP1~CP4 (RH250×125) × 24 支", im["step_10_cp_beams"],
        [
            "於左右屋坡中點（G2、G4 軸）吊裝 12 支屋面縱向次梁 CP1（5.0m×6）與 CP2（5.5m×6），減小檁條跨度。",
            "於東西兩側主柱 +6.0 m 高程處安裝 12 支抗風縱梁 CP3（5.0m×6）與 CP4（5.5m×6），提升側向抗颱剛度。",
            "每端透過腹板魚尾板 PL10×120×200 鎖固 3 顆 M20×60L 螺栓（共 144 顆）。",
        ],
        "防呆檢查：確認坡面次梁上翼板頂面與主斜梁上翼板齊平順接，不得高出阻礙後續 C150 檁條鋪設。",
    )}
    {step_card_html(
        11, "張拉 A-B / C-D / F-G 三跨共 24 支 Ø16 交叉風拉桿", "WR-16 (Ø16圓鋼+花籃) × 24 支", im["step_11_windrods"],
        [
            "僅在 A-B（北端）、C-D（中段）、F-G（南端）三個抗風跨間安裝屋面 X 型交叉風拉桿（每跨 4 格 × 2 支 = 8 支）。",
            "將 Ø16 圓鋼兩端耳環銷接於斜梁四角扇形節點隅板。",
            "兩人一組對稱旋轉雙端六角花籃緊迫器（Turnbuckle），消除圓鋼垂度至微緊狀態後鎖緊防鬆螺帽。",
        ],
        "防呆檢查：嚴禁單邊過度硬拉導致門架歪斜！張拉期間須同步監看主柱垂直度。",
    )}
    {step_card_html(
        12, "組裝南北山牆 10 支懸挑牛腿、端繫桿與轉角斜撐", "牛腿×10 + 繫桿×8 + 斜撐×4", im["step_12_outriggers"],
        [
            "於北端軸 A 與南端軸 G 外側各裝設 5 支懸挑牛腿梁（G1~G5），將屋面全長由柱距 31.5 m 延伸至 36.3 m。",
            "於南北懸挑端頭鎖上 8 支封邊端繫桿，確保山牆邊緣檁條懸挑端穩固不顫動。",
            "於四個角落柱頂（A1、A5、G1、G5）加裝 4 支轉角隅撐，抵抗澎湖強勁東北季風掀升力。",
        ],
        "防呆檢查：拉線檢查南北兩端 5 支牛腿端頭水平與直線度齊平，以利收邊包板美觀。",
    )}
  </div>
</section>

<!-- ==================== PAGE 6: PHASE 4 +4.5m PLATFORM, 29 PURLINS & 50mm GROUT (STEPS 13~15) ==================== -->
<section class="page">
  {page_header_html(logo, "第四階段：設備平台、29排檁條與柱底灌漿篇 (Step 13 ~ 15)", 6)}
  <div class="sec-bar">
    <span class="sec-tab">第四階段：+4.5m 懸挑逆變器平台 → 203 組檁托與 29 排 C150 檁條 → 柱底 50mm 無收縮砂漿灌漿</span>
    <span class="sec-legend"><span class="dot-teal"></span>元融青綠＝本步新增組裝構件 <span class="dot-gray"></span>岩灰＝前步已完成結構</span>
  </div>
  <div class="stack-3">
    {step_card_html(
        13, "組裝軸 5（A~B 跨）+4.5m 懸挑設備平台與 PP4 掛架", "F1~F5 + BR1×2 + D21鋪板 + PP4×4", im["step_13_platform"],
        [
            "於軸 5 北端 A5(SC7) 與 B5(SC5) 主柱 +4.50 m 處，以 PL10×150（2-M16）鎖上懸挑托梁 F1、F2 與中央梁 F5（外伸 1.50 m）。",
            "關鍵順序：立即於 F1、F2 下方裝設兩支 45° 斜撐 BR1（RH150×75×5×7），以 PL10×80 耳板鎖固於主柱翼板。",
            "鎖上縱向邊梁 F3、F4（長 5.00 m），鋪設 D21/D22 熱浸鍍鋅防滑花紋鋪板，並於柱側鎖固 4 支 PP4 設備掛架（C150 + 2-M12×80L）。",
        ],
        "安全防呆：未鎖妥兩支 45° 斜撐 BR1 前，人員與重物嚴禁站上懸挑平台！",
    )}
    {step_card_html(
        14, "鎖固 203 組 L105×70 檁托座與全屋面 29 排 C150 連續檁條", "L105檁托×203 + C150檁條×29排", im["step_14_purlins"],
        [
            "清點確認 7 榀主斜梁與南北牛腿上共 203 組 L105×70×4.5 角鐵檁托座（端跨單接長 110 mm、中間續接長 220 mm）。",
            "由兩側簷口往屋脊對稱吊放共 29 排 C150×50×20×3.2（K35 高耐蝕鎂鋁鋅）屋面檁條，C 型鋼開口統一朝向屋脊上坡側。",
            "每處檁托穿入 2 顆 M12×25L 魚尾螺栓（全屋面共 406 顆）鎖緊，續接處確保搭接滿 220 mm。",
        ],
        "防呆檢查：全屋面鋼構安裝至此全部完成！全面巡檢焊道與螺栓刮傷處，補刷兩道高含鋅防鏽漆。",
        im["mac_ridge_cc"], "屋脊加腋+檁托"
    )}
    {step_card_html(
        15, "14 處柱腳底板下方 50mm 高強度無收縮水泥砂漿封模灌漿", "GR-50 無收縮砂漿 × 14 處", im["step_15_grout"],
        [
            "全構架垂直度與屋脊高程最終複測合格後，將地梁柱底表面沖洗潔淨並保持濕潤無積水。",
            "於每支鋼柱 PL20×500×500 底板四周支設 50 mm 高擋漿小模板，預留單側高出漏斗灌漿口與對側排氣口。",
            "單側連續灌入高流動無收縮水泥砂漿，直至對側滿溢無氣泡，45° 抹斜角收邊並濕治養護，完成全部土木與鋼構主體！",
        ],
        "品管重點：嚴禁從四面同時灌漿以免把空氣包在底板正中央形成空鼓！養護滿 3 天始可承受屋面滿載。",
        im["mac_base_withcol"], "立柱鎖固+50mm灌漿"
    )}
  </div>
</section>

<!-- ==================== PAGE 7: PHASE 5 ROOF DECK, 285 PV MODULES & COMPLETION (STEPS 16~18) ==================== -->
<section class="page">
  {page_header_html(logo, "第五階段：浪板、光電模組與安全竣工篇 (Step 16 ~ 18)", 7)}
  <div class="sec-bar">
    <span class="sec-tab">第五階段：耐海風屋面浪板與鋁軌 → 285 片同昱 550W 模組 → 護籠梯、雙母索、逆變器與球場竣工</span>
    <span class="sec-legend"><span class="dot-teal"></span>元融青綠＝本步新增組裝構件 ｜ Step 18 呈現完整真實色彩竣工全貌</span>
  </div>
  <div class="stack-3">
    {step_card_html(
        16, "鋪設雙坡耐海風壓型浪板、EPDM 防水墊片與 40×40 鋁擠軌道", "浪板 878m² + L腳座 + 鋁軌", im["step_16_roofdeck"],
        [
            "逆季風方向鋪設左右雙坡壓型鋼板（總面積 36.3 m × 24.2 m = 878 m²）並蓋妥屋脊收邊蓋板與水槽。",
            "於浪板「波峰」處墊入黑色 EPDM 耐候防水橡膠墊片，以不鏽鋼自攻釘鎖固鋁合金 L 型高腳座（嚴禁鎖於波谷！）。",
            "架設 40×40 mm 側開鋁擠型導軌，跨間接合處以軌道連接片（4-M8）保持伸縮順直。",
        ],
        "防漏鐵律：每顆浪峰自攻釘鎖固扭力適中（EPDM 微壓扁約 1/3 即可，不可鎖爆墊片），並施打耐候矽利康。",
    )}
    {step_card_html(
        17, "鋪設 285 片同昱 550W 單晶模組（左坡 8 列 ＋ 右坡 7 列 × 19 行）", "GTEC-550G9B6C × 285 片 (156.75kWp)", im["step_17_pv285"],
        [
            "預留屋脊與山牆檢修通道，左坡鋪設 8 列 × 19 行（152 片）、右坡鋪設 7 列 × 19 行（133 片），合計精準 285 片。",
            "每片模組外側以 Z 型側壓塊（42 mm）、相鄰模組間以 U 型中壓塊（49 mm）配 SUS304 螺栓鎖緊於鋁軌並裝妥接地片。",
            "同步依串列圖完成模組背面 MC4 直流串接與鍍鋅線槽整線固定，避免線材垂落摩擦浪板。",
        ],
        "高空職安：屋面鋪設模組期間，全體人員必須全程將雙鉤背負式安全帶掛設於屋面安全母索！",
    )}
    {step_card_html(
        18, "安裝護籠爬梯、雙索母索、3 台 50kW 逆變器與 14 柱防撞墊竣工！！", "逆變器×3 + 護籠梯 + 防撞墊×14", im["step_18_complete"],
        [
            "於西南角組裝登頂安全護籠爬梯，並於屋面四周與山牆架設 SUS304 不鏽鋼雙索安全母索（高 50 cm / 100 cm 雙鋼索 + 45° 角鋼斜撐）。",
            "將 3 台 50kW 併網逆變器吊掛鎖固於軸 5（A~B 跨）+4.5 m 平台 PP4 掛架上，完成 DC/AC 盤體接線與絕緣耐壓測試。",
            "於地面球場 14 支 RH300 主鋼柱包覆黃色高密度防撞護墊（高 2.0 m），復原籃球架與壓克力球場標線，全案完美竣工！",
        ],
        "恭喜完成！請翻至第 8 頁核對四大節點微距詳圖並完成工地主任與監造技師最終驗收簽認。",
    )}
  </div>
</section>

<!-- ==================== PAGE 8: 6 MACRO DETAILS GALLERY & FINAL HANDOVER SIGN-OFF ==================== -->
<section class="page">
  {page_header_html(logo, "關鍵節點微距詳圖與驗收簽認表", 8)}
  <div class="sec-bar">
    <span class="sec-tab">六大施工關鍵節點 1:1 微距詳圖核對圖鑑（對應 A-5 簽證圖 P.9 ~ P.14）</span>
    <span class="sec-legend">現場監工請直接拿本頁比對實體構件狀態</span>
  </div>

  <div class="macro-grid-6">
    <div class="mac-card">
      <div class="m-img"><img src="{im['mac_rebar_pc']}" alt="M1" /></div>
      <div class="m-body">
        <div class="m-t">① 連續地梁鋼筋籠與 PC 打底</div>
        <p class="m-d">GL-0.80m 鋪 100mm PC 層，綁紮 800×700mm 雙層主筋與 #4@15 封閉箍筋，保護層 ≥75mm。</p>
      </div>
    </div>
    <div class="mac-card">
      <div class="m-img"><img src="{im['mac_rc_beam']}" alt="M2" /></div>
      <div class="m-body">
        <div class="m-t">② 800×700mm RC 連續基礎地梁</div>
        <p class="m-d">澆置 280kg/cm² 混凝土齊 GL±0.00m，軸 1 與軸 5 淨跨 22.00m，頂面拉毛整平。</p>
      </div>
    </div>
    <div class="mac-card">
      <div class="m-img"><img src="{im['mac_base_nocol']}" alt="M3" /></div>
      <div class="m-body">
        <div class="m-t">③ 柱腳 A-A（立柱前錨栓與底板）</div>
        <p class="m-d">每柱植入 8-M20×170L 化學錨栓，調平螺帽控於 +50mm，置放 PL20×500×500 十字肋底板。</p>
      </div>
    </div>
    <div class="mac-card">
      <div class="m-img"><img src="{im['mac_base_withcol']}" alt="M4" /></div>
      <div class="m-body">
        <div class="m-t">④ 柱腳 A-A（立柱鎖固與 50mm 灌漿）</div>
        <p class="m-d">RH300 主柱就位鎖緊雙華司螺帽後，底板下 50mm 縫隙單側連續灌滿無收縮水泥砂漿。</p>
      </div>
    </div>
    <div class="mac-card">
      <div class="m-img"><img src="{im['mac_coltop_bb']}" alt="M5" /></div>
      <div class="m-body">
        <div class="m-t">⑤ 柱頂剛接 B-B 與縱梁魚尾板</div>
        <p class="m-d">PL16×300×502 雙層斜蓋板鎖 8-M20×70L + 腹板肋 PL8×96；縱梁鎖 PL10 魚尾板。</p>
      </div>
    </div>
    <div class="mac-card">
      <div class="m-img"><img src="{im['mac_ridge_cc']}" alt="M6" /></div>
      <div class="m-body">
        <div class="m-t">⑥ 屋脊加腋 C-C 與 203 組檁托 E-E</div>
        <p class="m-d">3,668mm 變斷面加腋朝下，鎖 PL19(16-M20×80L)+下翼 PL16(8-M20×70L)；檁托鎖 2-M12。</p>
      </div>
    </div>
  </div>

  <div class="sec-bar">
    <span class="sec-tab">澎湖嵵裡國小風雨球場（土木＆鋼構工程）自主品管暨竣工驗收簽認表</span>
    <span class="sec-legend">檢驗停留點（Hold Point）須經監造簽認始得進入下一階段</span>
  </div>

  <table class="yr-table" style="margin-bottom:4mm;">
    <thead>
      <tr>
        <th style="width:16%">查驗階段</th>
        <th style="width:46%">現場實測與檢核標準</th>
        <th style="width:18%">實測紀錄</th>
        <th style="width:20%">自主檢查 / 監造複核</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>1. 開挖與配筋 ★</td><td>溝槽深 GL-0.80m、100mm PC、800×700 雙層主筋與 #4@15 箍筋保護層 ≥75mm</td><td>_________ mm</td><td>☐ 合格　簽名：______</td></tr>
      <tr><td>2. 地梁與植筋 ★</td><td>280kg/cm² 試體取樣、22.0m 跨距與 5/5/5.5/5.5/5.5/5m 柱心誤差 ≤±3mm、錨栓拉拔合格</td><td>_________ mm</td><td>☐ 合格　簽名：______</td></tr>
      <tr><td>3. 主次鋼構組立 ★</td><td>SC1~7 編號無誤、柱垂直度 ≤7mm、B-B/C-C 共 280 顆 F10T 螺栓終鎖畫白線、風拉桿張緊</td><td>_________ mm</td><td>☐ 合格　簽名：______</td></tr>
      <tr><td>4. 平台檁條灌漿</td><td>+4.5m 平台 BR1 斜撐鎖固、203 組檁托 406 顆 M12 全鎖、14 柱底 50mm 無收縮砂漿飽滿</td><td>_________ %</td><td>☐ 合格　簽名：______</td></tr>
      <tr><td>5. 防蝕浪板安全</td><td>焊道刮傷富鋅漆補塗、浪峰 EPDM 無滲漏、285 片模組(156.75kWp)、母索爬梯與 14 柱防撞墊</td><td>_________ kWp</td><td>☐ 合格　簽名：______</td></tr>
    </tbody>
  </table>

  <div style="margin-top:auto;border:1.5px solid var(--yr-teal);background:var(--yr-light);border-radius:6px;padding:3mm 5mm;display:flex;justify-content:space-between;font-size:9pt;font-weight:900;color:var(--yr-navy);">
    <span>現場施工主管：__________________</span>
    <span>品管工程師：__________________</span>
    <span>監造技師簽章：__________________</span>
    <span>日期：____ 年 __ 月 __ 日</span>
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
    edge_profile = os.path.join(os.path.dirname(OUT_HTML), "edge_pdf_profile")
    os.makedirs(edge_profile, exist_ok=True)
    if os.path.exists(OUT_PDF):
        os.remove(OUT_PDF)
    cmd = [
        EDGE_EXE,
        "--headless=new",
        f"--user-data-dir={edge_profile}",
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
