/* app.js — maimai DX Rating Clipper GUI
 * React + QWebChannel bridge.
 */

const { useState, useEffect, useRef } = React;

// ── Icons ────────────────────────────────────────────────────────────────────

const Icon = ({ d, s = 16, sw = 1.6 }) => (
  <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const I = {
  play:    <Icon d="M5 3.5v9l7-4.5z" sw={1.4} />,
  stop:    <Icon d="M4.5 4.5h7v7h-7z" />,
  scan:    <Icon d="M2.5 5V3h2M11.5 3h2v2M13.5 11v2h-2M4.5 13h-2v-2M2.5 8h11" />,
  folder:  <Icon d="M2.5 4.5h4l1.5 1.5h5.5v7h-11z" />,
  film:    <Icon d="M2.5 3.5h11v9h-11zM2.5 6.5h11M2.5 9.5h11M5 3.5v9M11 3.5v9" />,
  check:   <Icon d="M3.5 8.5L6.5 11.5 12.5 5" sw={1.8} />,
  retry:   <Icon d="M13 8a5 5 0 11-1.5-3.5M13 2v3h-3" />,
  list:    <Icon d="M2.5 4h11M2.5 8h11M2.5 12h11" />,
  trash:   <Icon d="M3 4.5h10M5.5 4.5V3h5v1.5M6 7v5M10 7v5M4 4.5l.5 8h7l.5-8" />,
  warn:    <Icon d="M8 2.5L1.5 13.5h13zM8 6.5v3.5M8 11.5v.5" sw={1.5} />,
  gear:    <Icon d="M8 10a2 2 0 100-4 2 2 0 000 4zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.1 3.1l1.1 1.1M11.8 11.8l1.1 1.1M3.1 12.9l1.1-1.1M11.8 4.2l1.1-1.1" sw={1.4} />,
  book:    <Icon d="M3 2.5h7a1.5 1.5 0 011.5 1.5v9.5h-8A1.5 1.5 0 012 15V4a1.5 1.5 0 011-1.5zM5 5.5h4.5M5 7.5h4.5M5 9.5h3" />,
  help:    <Icon d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM6.5 6.2a1.5 1.5 0 113 0c0 .75-.6 1-1.2 1.4-.4.3-.3.7-.3 1.1M8 11.5v.4" />,
  info:    <Icon d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8 7.2v4M8 4.8v.4" />,
  xCircle: <Icon d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" />,
  pending: <Icon d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8 4.5V8l2.5 1.5" />,
  pencil:  <Icon d="M11 2.5l2.5 2.5L6 12.5H3.5V10z" sw={1.5} />,
  chevron: <Icon d="M4 6l4 4 4-4" sw={1.8} />,
  chevronRight: <Icon d="M6 4l4 4-4 4" sw={1.8} />,
};

// ── Constants ────────────────────────────────────────────────────────────────

const RATING_MIN = 0;
const RATING_MAX = 17000;

const VOD_PHASES   = ["fetch", "scan", "download", "ocr", "cut"];
const LIVE_PHASES  = ["fetch", "monitor"];
const PHASE_LABELS = {
  fetch:    "연결",
  scan:     "스캔",
  download: "다운로드",
  ocr:      "OCR 분석",
  cut:      "클립 추출",
  monitor:  "실시간 감시",
};

const ENV_CHECK_INITIAL = [
  { id: "ffmpeg",          label: "ffmpeg",           status: "loading", desc: "클립 커팅 및 라이브 녹화에 사용" },
  { id: "tesseract",       label: "Tesseract OCR",     status: "loading", desc: "영상에서 레이팅 숫자를 읽는 OCR 엔진" },
  { id: "yolo",            label: "YOLO 모델",          status: "loading", desc: "영상에서 게임 화면 영역을 감지하는 AI 모델" },
  { id: "firefox_youtube", label: "YouTube 로그인",     status: "loading", desc: "영상 다운로드 및 스트림 접근에 사용" },
  { id: "client_secret",   label: "Google 인증 파일",   status: "loading", desc: "본인 영상인지 확인하고 자동 업로드하는 데 사용" },
  { id: "jacket_index",    label: "자켓 인덱스",         status: "loading", desc: "곡 자켓 이미지로 곡명을 식별 (최초 1회 다운로드, 신곡만 추가)" },
  { id: "ytdlp",           label: "yt-dlp",             status: "loading", desc: "YouTube 영상 접근 (자주 갱신됨 — 오래되면 다운로드가 실패한다)" },
  { id: "song_db",         label: "maimai DB",          status: "loading", desc: "곡명·레벨 정보 (gekichumai/dxrating, 7일 캐시)" },
  { id: "cuda",            label: "GPU 가속",          status: "loading", desc: "AI 분석 속도 향상 (없으면 CPU로 동작)" },
];

// "required" | "optional" | "conditional" | "conditional_ocr"
// conditional     = autoUpload ON일 때만 required
// conditional_ocr = songOcr ON일 때만 required
const ITEM_ROLE = {
  ffmpeg:          "required",
  tesseract:       "required",
  yolo:            "required",
  firefox_youtube: "required",
  client_secret:   "required",
  jacket_index:    "conditional_ocr",
  ytdlp:           "required",
  song_db:         "conditional_ocr",
  cuda:            "optional",
};

function getEffectiveRole(itemId, autoUpload, songOcr) {
  const base = ITEM_ROLE[itemId] ?? "required";
  if (base === "conditional")     return autoUpload ? "required" : "unused";
  if (base === "conditional_ocr") return songOcr    ? "required" : "unused";
  return base;
}

function getEnvBlockReason(items, autoUpload, songOcr) {
  const blocked = items.filter(
    item => getEffectiveRole(item.id, autoUpload, songOcr) === "required"
           && item.status !== "ok" && item.status !== "loading"
  );
  if (blocked.length === 0) return null;
  const names = blocked.map(i => i.label).join(", ");
  return `시작 불가 — 필수 항목 오류: ${names}`;
}

// Mirrors core/scanner_parallel.py parse_time. Returns seconds (float) or null on error.
function parseTimeJS(s) {
  if (!s || !s.trim()) return null;
  const parts = s.trim().split(":");
  if (parts.length === 3) {
    const v = parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseFloat(parts[2]);
    return isNaN(v) ? null : v;
  }
  if (parts.length === 2) {
    const v = parseInt(parts[0]) * 60 + parseFloat(parts[1]);
    return isNaN(v) ? null : v;
  }
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function fmtSec(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

// ── Mode helpers ─────────────────────────────────────────────────────────────

const MODES = {
  caleidoscope:      { short: "칼레이도", cls: "kaleid"  },
  normal:            { short: "일반",     cls: "normal"  },
  perfect_challenge: { short: "퍼펙트",   cls: "perfect" },
  grade:             { short: "단위인정", cls: "grade"   },
};
const modeClass = (m) => MODES[m]?.cls || "normal";
const modeLabel = (m) => MODES[m]?.short || (m || "미확인");

// ── PhaseBar — shows current pipeline phase + step progress ──────────────────

function PhaseBar({ phaseInfo, isLive }) {
  if (!phaseInfo || phaseInfo.phase === "idle") return null;
  const phases  = isLive ? LIVE_PHASES : VOD_PHASES;
  const curIdx  = phases.indexOf(phaseInfo.phase);
  const msgPct  = phaseInfo.msg?.match(/(\d+(?:\.\d+)?)\s*%/)?.[1];
  const pct     = phaseInfo.total > 0 ? Math.round((phaseInfo.step / phaseInfo.total) * 100)
                : msgPct ? Math.round(parseFloat(msgPct)) : null;

  return (
    <div className="col" style={{ gap: 8 }}>
      <ol aria-label="진행 단계" style={{
        listStyle: "none", margin: 0, padding: 0, display: "grid",
        gridTemplateColumns: `repeat(${phases.length}, minmax(0, 1fr))`, gap: 6,
      }}>
        {phases.map((p, i) => {
          const done    = i < curIdx;
          const current = i === curIdx;
          return (
            <li key={p} aria-current={current ? "step" : undefined} className="col" style={{ gap: 6, minWidth: 0 }}>
              <div style={{ height: 3, background: done ? "var(--success)" : "var(--surface-3)" }}>
                {current && <div style={{ width: `${pct || 0}%`, height: "100%", background: "var(--accent)", transition: "width .3s" }} />}
              </div>
              <div className="row" style={{
                gap: 4, fontSize: 12.5, whiteSpace: "nowrap",
                fontWeight: current ? 800 : done ? 600 : 500,
                color: done ? "var(--success)" : current ? "var(--fg)" : "var(--muted)",
              }}>
                {done && <Icon d="M3.5 8.5L6.5 11.5 12.5 5" s={12} sw={2.2} />}
                <span>{PHASE_LABELS[p]}</span>
                {done && <span className="sr-only">완료</span>}
                {current && pct != null && <span className="num" style={{ fontWeight: 600, color: "var(--muted)" }}>{pct}%</span>}
              </div>
            </li>
          );
        })}
      </ol>
      {(phaseInfo.total > 0 || phaseInfo.msg) && (
        <div className="row mono" style={{ gap: 16, fontSize: 12, color: "var(--muted)", minWidth: 0 }}>
          {phaseInfo.total > 0 && <span className="num" style={{ flexShrink: 0 }}>{phaseInfo.step} / {phaseInfo.total}</span>}
          {phaseInfo.msg && (
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{phaseInfo.msg}</span>
          )}
        </div>
      )}
    </div>
  );
}

// ── VodThumb placeholder ──────────────────────────────────────────────────────

function VodThumb({ w = 140, h = 80, radius = 6 }) {
  const id = `vt-${w}-${h}`;
  return (
    <svg width={w} height={h} style={{ borderRadius: radius, display: "block", flexShrink: 0 }}>
      <defs>
        <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="14" height="14" fill="#eaebef" />
          <rect width="7" height="14" fill="#f4f5f7" />
        </pattern>
      </defs>
      <rect width={w} height={h} fill={`url(#${id})`} rx={radius} />
    </svg>
  );
}

// ── Shared components ─────────────────────────────────────────────────────────


// 모달: 열리면 포커스를 안으로 옮기고, Tab을 안에 가두고, Esc로 닫고, 닫히면 원래 자리로 돌려준다
function useModalFocus(open, boxRef, onEscape) {
  const escRef = useRef(onEscape);
  escRef.current = onEscape;
  useEffect(() => {
    if (!open || !boxRef.current) return;
    const box = boxRef.current;
    const opener = document.activeElement;
    const buttons = () => Array.from(box.querySelectorAll("button:not([disabled])"));
    (box.querySelector("[data-autofocus]") || buttons()[0] || box).focus();
    function onKey(e) {
      if (e.key === "Escape") {
        if (escRef.current) { e.preventDefault(); escRef.current(); }
        return;
      }
      if (e.key !== "Tab") return;
      const list = buttons();
      if (list.length === 0) return;
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    box.addEventListener("keydown", onKey);
    return () => {
      box.removeEventListener("keydown", onKey);
      if (opener && opener.focus) opener.focus();
    };
  }, [open]);
}

function FieldError({ msg }) {
  if (!msg) return null;
  return <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 2 }}>{msg}</div>;
}

function Toggle({ checked, onChange, label, desc, disabled }) {
  return (
    <label className="row" style={{ gap: 10, cursor: disabled ? "default" : "pointer", userSelect: "none", opacity: disabled ? 0.5 : 1, alignItems: "flex-start" }}>
      <button onClick={() => !disabled && onChange(!checked)} type="button"
        role="switch" aria-checked={checked} disabled={disabled} style={{
        border: 0, padding: 0, cursor: disabled ? "default" : "pointer",
        width: 36, height: 22, borderRadius: 11, marginTop: 1,
        background: checked ? "var(--accent)" : "var(--border-input)",
        position: "relative", transition: "background .15s", flexShrink: 0,
      }}>
        <span style={{
          position: "absolute", top: 3, left: checked ? 17 : 3,
          width: 16, height: 16, borderRadius: "50%", background: "#fff",
          transition: "left .15s",
        }} />
      </button>
      <div className="col" style={{ gap: 1 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600 }}>{label}</span>
        {desc && <span style={{ fontSize: 12, color: "var(--muted)" }}>{desc}</span>}
      </div>
    </label>
  );
}

function UploadChip({ status, progress }) {
  if (status === "uploaded")  return <span className="chip success">{I.check}완료</span>;
  if (status === "uploading") return <span className="chip accent">업로드 중{progress > 0 ? " " + Math.round(progress * 100) + "%" : ""}</span>;
  if (status === "queued")    return <span className="chip">대기</span>;
  if (status === "failed")    return <span className="chip danger">실패</span>;
  return null;
}

// ── EnvCheck ──────────────────────────────────────────────────────────────────

function EnvCheckItem({ item, role, onAction, actionLabel }) {
  const descEl = item.desc
    ? <span style={{ fontSize: 12, color: "var(--muted-2, var(--muted))", marginTop: 1 }}>{item.desc}</span>
    : null;

  if (item.status === "loading") {
    return (
      <div className="row gap-8" style={{ fontSize: 12.5, padding: "3px 0", alignItems: "flex-start" }}>
        <span style={{ flexShrink: 0, display: "inline-flex", marginTop: 1, color: "var(--muted)" }}>{I.pending}</span>
        <div className="col" style={{ gap: 1 }}>
          <div className="row gap-6" style={{ alignItems: "center" }}>
            <span style={{ fontWeight: 600, minWidth: 110 }}>{item.label}</span>
            <span style={{ color: "var(--muted)", fontSize: 12 }}>확인 중...</span>
          </div>
          {descEl}
        </div>
      </div>
    );
  }

  if (role === "unused") {
    return (
      <div className="row gap-8" style={{ fontSize: 12.5, padding: "3px 0", alignItems: "flex-start", opacity: 0.38 }}>
        <span style={{ flexShrink: 0 }}>—</span>
        <div className="col" style={{ gap: 1 }}>
          <div className="row gap-6" style={{ alignItems: "center" }}>
            <span style={{ fontWeight: 600, minWidth: 110, flexShrink: 0 }}>{item.label}</span>
            <span style={{ fontSize: 12, color: "var(--muted)" }}>{ITEM_ROLE[item.id] === "conditional_ocr" ? "곡 정보 추출 꺼짐" : "자동 업로드 꺼짐"}</span>
          </div>
          {descEl}
        </div>
      </div>
    );
  }

  const icon     = item.status === "ok" ? I.check : item.status === "warning" ? I.warn : I.xCircle;
  const iconColor = item.status === "ok" ? "var(--success)" : item.status === "warning" ? "var(--warning)" : "var(--danger)";
  const iconLabel = item.status === "ok" ? "정상" : item.status === "warning" ? "주의" : "오류";
  const msgColor = item.status === "warning" ? "var(--warning)"
                 : item.status === "error"   ? "var(--danger)"
                 :                             "var(--muted)";
  const chip = role === "optional"
    ? <span style={{ fontSize: 12, color: "var(--muted)" }}>선택</span>
    : null;

  return (
    <div className="row gap-8" style={{ fontSize: 12.5, padding: "3px 0", alignItems: "flex-start" }}>
      <span role="img" aria-label={iconLabel} style={{ flexShrink: 0, display: "inline-flex", marginTop: 1, color: iconColor }}>{icon}</span>
      <div className="col" style={{ gap: 1 }}>
        <div className="row gap-6" style={{ alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600, minWidth: 110, flexShrink: 0 }}>{item.label}</span>
          {chip}
          <span style={{ color: msgColor, fontSize: 12, lineHeight: 1.4 }}>
            {item.status === "ok" ? "정상" : item.message}
          </span>
          {onAction && item.status !== "ok" && item.status !== "loading" && (
            <button className="btn ghost sm" onClick={onAction} style={{ padding: "1px 8px", fontSize: 12 }}>
              {actionLabel || "재인증"}
            </button>
          )}
        </div>
        {descEl}
      </div>
    </div>
  );
}

function EnvCheck({ items, onRecheck, onYoutubeReauth, onJacketUpdate, onYtdlpUpdate, autoUpload, songOcr }) {
  return (
    <section id="env-panel" aria-label="환경 점검" className="card" style={{ padding: "10px 18px 10px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", columnGap: 24, rowGap: 2 }}>
        {items.map(item => (
          <EnvCheckItem
            key={item.id}
            item={item}
            role={getEffectiveRole(item.id, autoUpload, songOcr)}
            onAction={item.id === "client_secret" ? onYoutubeReauth
                    : item.id === "jacket_index"  ? onJacketUpdate
                    : item.id === "ytdlp"         ? onYtdlpUpdate : undefined}
            actionLabel={item.id === "jacket_index" ? "업데이트"
                       : item.id === "ytdlp"       ? "업데이트" : undefined}
          />
        ))}
      </div>
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 4 }}>
        <button className="btn ghost sm" onClick={onRecheck}>{I.retry}다시 점검</button>
      </div>
    </section>
  );
}

// ── NavItem — defined outside Sidebar to avoid remounting on every render ─────

function NavItem({ id, label, icon, badge, activeScreen, setScreen }) {
  const active = activeScreen === id;
  return (
    <button onClick={() => setScreen(id)} aria-current={active ? "page" : undefined} className="row" style={{
      gap: 10, width: "100%", height: 36, padding: "0 10px",
      border: 0, background: active ? "var(--surface-2)" : "transparent",
      color: active ? "var(--fg)" : "var(--fg-2)",
      borderRadius: "var(--r-md)", cursor: "pointer",
      fontFamily: "inherit", fontSize: 13.5, fontWeight: active ? 700 : 500,
      textAlign: "left",
    }}>
      <span style={{ display: "inline-flex", color: active ? "var(--accent)" : "var(--muted)" }}>{icon}</span>
      <span className="grow">{label}</span>
      {badge != null && badge > 0 && (
        <span className="num" style={{ fontSize: 12, fontWeight: 700, color: active ? "var(--fg)" : "var(--muted)" }}>{badge}</span>
      )}
    </button>
  );
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

function Sidebar({ screen, setScreen, scanStatus, detections, highlights, phaseInfo, appVersion, updateInfo, onOpenUpdate, pendingCount }) {
  const failedCount = highlights.filter(h => h.status === "failed").length;
  const dotCls = scanStatus === "running" ? "live" : scanStatus === "error" ? "err" : scanStatus === "done" ? "ok" : "idle";
  const statusLabel = scanStatus === "running" ? "스캔 중" : scanStatus === "error" ? "오류" : scanStatus === "done" ? "성공" : "대기";

  // 상세 상태 텍스트 — 실행 중에는 phase 진행 정보 표시
  let statusDetail;
  if (scanStatus === "running" && phaseInfo) {
    const pct = phaseInfo.msg?.match(/(\d+(?:\.\d+)?)\s*%/)?.[1];
    if (phaseInfo.phase === "scan" && pct) {
      statusDetail = `워커 ${pct}%, 큐 ${detections.length}`;
    } else if (phaseInfo.phase === "download" && phaseInfo.total > 0) {
      statusDetail = `다운로드 ${phaseInfo.step}/${phaseInfo.total}`;
    } else if (phaseInfo.phase === "cut" && phaseInfo.total > 0) {
      statusDetail = `클립 추출 ${phaseInfo.step}/${phaseInfo.total}`;
    } else {
      statusDetail = PHASE_LABELS[phaseInfo.phase] || "진행 중";
    }
  } else {
    statusDetail = `클립 ${highlights.length}개, 실패 ${failedCount}개`;
  }

  return (
    <aside style={{
      width: 240, padding: "16px 10px", borderRight: "1px solid var(--border)",
      background: "var(--surface)", display: "flex", flexDirection: "column",
      flexShrink: 0,
    }}>
      {/* Logo */}
      <div className="col" style={{ padding: "4px 10px", marginBottom: 16, gap: 2 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>maimai DX Rating Clipper</div>
        {appVersion && <div className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>v{appVersion}</div>}
        {updateInfo && (
          <button onClick={onOpenUpdate} style={{
            alignSelf: "flex-start", minHeight: 24, marginTop: 2, padding: 0, border: 0, background: "none",
            cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: 700, color: "var(--accent-ink)",
          }} title={"현재 v" + updateInfo.current + " → 최신 v" + updateInfo.latest + " · 릴리스 페이지를 엽니다"}>
            새 버전 v{updateInfo.latest} 받기
          </button>
        )}
      </div>

      {/* Nav */}
      <nav aria-label="주 메뉴" className="col" style={{ gap: 1 }}>
        <NavItem id="main"       label="메인"        icon={I.scan}  activeScreen={screen} setScreen={setScreen} />
        <NavItem id="scan"       label="스캔 결과"   icon={I.list}  badge={detections.length || null} activeScreen={screen} setScreen={setScreen} />
        <NavItem id="highlights" label="하이라이트"  icon={I.film}  badge={(failedCount + (pendingCount || 0)) || null} activeScreen={screen} setScreen={setScreen} />
      </nav>

      <div className="grow" />

      <NavItem id="manual" label="사용설명서" icon={I.book} activeScreen={screen} setScreen={setScreen} />

      {/* Status */}
      <div style={{ borderTop: "1px solid var(--border)", marginTop: 8, padding: "12px 10px 2px" }}>
        <div className="row" style={{ gap: 8, marginBottom: 2 }}>
          <span className={`dot ${dotCls}`} />
          <span style={{ fontSize: 13, fontWeight: 700 }}>{statusLabel}</span>
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5,
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {statusDetail}
        </div>
      </div>
    </aside>
  );
}

// ── 분석 모드 선택 ────────────────────────────────────────────────────────────
const ANALYSIS_MODES = [
  { id: "rating", label: "레이팅 상승", hint: "레이팅이 오른 판을 클립으로 만듭니다. VOD와 라이브 모두 지원하고, 시작 레이팅이 필요합니다." },
  { id: "record", label: "신기록",     hint: "결과 화면에서 MY BEST를 갱신한 판(첫 기록 포함)을 클립으로 만듭니다. VOD만 지원하고, 시작 레이팅은 필요 없습니다.",
    warn: "게임 화면이 작으면 달성률과 개선폭이 틀릴 수 있습니다." },
];

function ModeSelect({ value, onChange, disabled, isLive }) {
  const cur = ANALYSIS_MODES.find(m => m.id === value) || ANALYSIS_MODES[0];
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
        <div role="radiogroup" aria-label="분석 모드" style={{
          display: "inline-flex", padding: 2, gap: 2, background: "var(--surface-2)",
          border: "1px solid var(--border)", borderRadius: "var(--r-md)",
        }}>
          {ANALYSIS_MODES.map(m => {
            const on  = value === m.id;
            const off = disabled || (m.id === "record" && isLive);
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} disabled={off} onClick={() => onChange(m.id)}
                style={{
                  height: 30, padding: "0 14px", border: "none", borderRadius: 4,
                  fontFamily: "inherit", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap",
                  cursor: off ? "default" : "pointer",
                  background: on ? "var(--surface)" : "transparent",
                  boxShadow: on ? "var(--shadow-md)" : "none",
                  color: on ? "var(--fg)" : "var(--muted)", opacity: off && !on ? 0.5 : 1,
                }}>{m.label}</button>
            );
          })}
        </div>
        {isLive && <span style={{ fontSize: 12.5, color: "var(--muted)" }}>라이브는 레이팅 상승 모드만 지원합니다</span>}
      </div>
      <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>{cur.hint}</div>
      {cur.warn && (
        <div className="row" style={{ gap: 6, fontSize: 13, fontWeight: 600, color: "var(--fg-2)", lineHeight: 1.5 }}>
          <span style={{ display: "inline-flex", color: "var(--warning)", flexShrink: 0 }}>{I.warn}</span>
          <span>{cur.warn}</span>
        </div>
      )}
    </div>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

function ScreenMain({ bridge, scanStatus, setScanStatus, vodInfo, setVodInfo, log, setLog,
                      detections, setDetections, highlights, setHighlights,
                      phaseInfo, setPhaseInfo, envCheckItems, onRecheck, errorBanner, setErrorBanner,
                      clipSelect, setClipSelect, ocrEdit, setOcrEdit,
                      autoUpload, setAutoUpload, songOcr, setSongOcr,
                      recordMode, setRecordMode, setScanWarnings, setScreen }) {
  const [url, setUrl]               = useState("");
  const [startRating, setStartRating] = useState("");
  const [liveConfirm, setLiveConfirm] = useState(null);   // 라이브 시작 전 레이팅 확인
  const [ratingError, setRatingError] = useState("");
  const [tStart, setTStart]         = useState("");
  const [tEnd, setTEnd]             = useState("");
  const [tStartError, setTStartError] = useState("");
  const [tEndError, setTEndError]   = useState("");
  const [workers, setWorkers]       = useState(0);
  const [checking, setChecking]     = useState(false);
  const [urlErr, setUrlErr]         = useState("");
  const logRef                      = useRef(null);
  const liveRef                     = useRef(null);
  useModalFocus(!!liveConfirm, liveRef, () => setLiveConfirm(null));

  // Load last URL on mount
  useEffect(() => {
    if (!bridge) return;
    bridge.get_last_url((saved) => { if (saved) setUrl(saved); });
  }, [bridge]);

  // Reset checking state when result (or error) arrives
  useEffect(() => {
    if (vodInfo !== null) setChecking(false);
  }, [vodInfo]);

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log, logOpen, running]);

  function handleCheck() {
    if (!bridge || !url.startsWith("http")) return;
    setUrlErr("");
    setChecking(true);
    setVodInfo(null);
    setTStartError("");
    setTEndError("");
    bridge.check_status(url);
  }

  function handleStart() {
    if (!bridge) return;
    if (envBlocked) return;
    const useRecordMode = recordMode && !(vodInfo && vodInfo.is_live);   // 라이브는 아직 지원하지 않는다
    if (!vodInfo || vodInfo.error) {
      setUrlErr("URL 확인을 먼저 해주세요.");
      return;
    }
    if (vodInfo.owned !== true) {
      setUrlErr(vodInfo.owned === false
        ? "본인 채널의 영상만 처리할 수 있습니다."
        : "YouTube 계정 인증이 필요합니다.");
      return;
    }
    setUrlErr("");

    let hasError = false;

    // Rating validation (신기록 분석 모드는 레이팅 숫자를 읽지 않으므로 시작 레이팅이 필요 없다)
    const rating = parseInt(startRating, 10);
    if (useRecordMode) {
      setRatingError("");
    } else if (!startRating || isNaN(rating) || rating < RATING_MIN || rating > RATING_MAX) {
      setRatingError(`${RATING_MIN}~${RATING_MAX} 범위의 숫자를 입력하세요.`);
      hasError = true;
    } else {
      setRatingError("");
    }

    // Time validation (VOD only — live has no fixed duration)
    let startSec = null, endSec = null;
    if (!vodInfo.is_live) {
      if (tStart.trim()) {
        startSec = parseTimeJS(tStart);
        if (startSec === null || startSec < 0) {
          setTStartError("MM:SS 또는 HH:MM:SS 형식으로 입력하세요.");
          hasError = true;
        } else if (vodInfo.duration && startSec >= vodInfo.duration) {
          setTStartError(`영상 길이(${fmtSec(vodInfo.duration)})를 초과합니다.`);
          hasError = true;
        } else {
          setTStartError("");
        }
      } else {
        setTStartError("");
      }

      if (tEnd.trim()) {
        endSec = parseTimeJS(tEnd);
        if (endSec === null || endSec <= 0) {
          setTEndError("MM:SS 또는 HH:MM:SS 형식으로 입력하세요.");
          hasError = true;
        } else if (vodInfo.duration && endSec > vodInfo.duration) {
          setTEndError(`영상 길이(${fmtSec(vodInfo.duration)})를 초과합니다.`);
          hasError = true;
        } else {
          setTEndError("");
        }
      } else {
        setTEndError("");
      }

      if (!hasError && startSec !== null && endSec !== null && startSec >= endSec) {
        setTEndError("종료 시간이 시작 시간보다 뒤여야 합니다.");
        hasError = true;
      }
    }

    if (hasError) return;

    const payload = {
      url,
      startRating: isNaN(rating) ? 0 : rating,
      tStart, tEnd, autoUpload,
      workers: parseInt(workers, 10) || 0,
      isLive: vodInfo.is_live,
      buffer: 6,
      songOcr,
      recordMode: useRecordMode,
    };

    // 라이브는 시작 레이팅이 실제 값과 다르면 아무것도 감지되지 않은 채 끝난다.
    // 되돌릴 방법이 없으므로 시작 전에 한 번 확인받는다.
    if (vodInfo.is_live) { setLiveConfirm(payload); return; }   // (신기록 분석 모드는 라이브에서 꺼진다)
    launchPipeline(payload);
  }

  function launchPipeline(payload) {
    setLiveConfirm(null);
    setErrorBanner(null);
    setLog([]);
    setDetections([]);
    setScanWarnings([]);
    setHighlights([]);
    setPhaseInfo(null);
    setScanStatus("running");
    bridge.start_pipeline(JSON.stringify(payload));
  }

  function handleStop() {
    if (!bridge) return;
    bridge.stop_pipeline();
  }

  function handleClearLog() { setLog([]); }

  const running  = scanStatus === "running";
  const scanDone = scanStatus === "scan_done";
  const envBlocked = envCheckItems.some(
    item => getEffectiveRole(item.id, autoUpload, songOcr) === "required"
           && item.status !== "ok" && item.status !== "loading"
  );
  const isLive     = !!vodInfo?.is_live;
  const useRecord  = recordMode && !isLive;   // 라이브는 신기록 분석 모드를 지원하지 않는다
  const monitoring = isLive && phaseInfo?.phase === "monitor";
  const envLoading = envCheckItems.some(i => i.status === "loading");
  const envBlockCount = envCheckItems.filter(i => getEffectiveRole(i.id, autoUpload, songOcr) === "required"
    && i.status !== "ok" && i.status !== "loading").length;
  const envNote = envCheckItems.find(i => getEffectiveRole(i.id, autoUpload, songOcr) === "optional"
    && i.status !== "ok" && i.status !== "loading");
  const gpuOff = envCheckItems.some(i => i.id === "cuda" && i.status !== "ok" && i.status !== "loading");

  const [envOpen, setEnvOpen] = useState(false);
  const [advOpen, setAdvOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(scanStatus === "error");
  const wasBlocked = useRef(false);

  // 필수 항목이 막히는 순간 환경 점검을 한 번 펼친다. 사용자가 닫으면 닫힌 채로 둔다.
  useEffect(() => {
    if (envBlocked && !wasBlocked.current) setEnvOpen(true);
    wasBlocked.current = envBlocked;
  }, [envBlocked]);

  // 실패로 끝나면 지난 실행 로그를 펼쳐 둔다
  useEffect(() => { if (scanStatus === "error") setLogOpen(true); }, [scanStatus]);

  const isRec    = detections.some(d => d.rec);
  const totalUp  = detections.reduce((a, d) => a + (d.delta || 0), 0);
  const recCount = detections.filter(d => d.new_record).length;
  const uploaded = highlights.filter(h => h.status === "uploaded").length;
  const recent   = detections.slice(-3).reverse();

  const rangeText = isLive ? "라이브 실시간 감시"
    : (tStart.trim() || tEnd.trim()) ? `${tStart.trim() || "처음"}부터 ${tEnd.trim() || "끝"}까지` : "전체 구간";
  const summary = !vodInfo || vodInfo.error
    ? "영상 주소를 확인하면 시작할 수 있습니다."
    : [rangeText,
       useRecord ? "MY BEST 갱신 판 찾기" : startRating.trim() ? `레이팅 ${startRating.trim()}부터` : "시작 레이팅 필요",
       autoUpload ? "끝나면 업로드" : null].filter(Boolean).join(", ");

  const panel = { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)" };
  const secH  = { margin: 0, fontSize: 13, fontWeight: 700, color: "var(--fg-2)" };
  const lbl   = { fontSize: 12.5, fontWeight: 600, color: "var(--fg-2)" };
  const help  = { fontSize: 12, color: "var(--muted)" };
  const errLine = (msg) => (
    <div role="alert" className="row" style={{ gap: 6, alignItems: "flex-start", fontSize: 13, lineHeight: 1.6, color: "var(--danger)" }}>
      <span style={{ display: "inline-flex", flexShrink: 0, marginTop: 2 }}>{I.xCircle}</span>
      <span>{msg}</span>
    </div>
  );

  const logBox = (
    <div className="console" style={{ maxHeight: 320, overflowY: "auto" }} ref={logRef}>
      {log.length === 0 && (
        <span style={{ color: "#8b8e96" }}>파이프라인이 시작되면 로그가 여기에 표시됩니다.</span>
      )}
      {log.map((l, i) => (
        <div key={i}>
          <span className="ts">[{l.t}]</span>{" "}
          <span className={l.lvl}>{l.msg}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ padding: "24px 32px 40px" }}>
      {/* 라이브 시작 전 레이팅 확인 */}
      {liveConfirm && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.55)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <div ref={liveRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="live-title"
               className="card col" style={{ padding: "24px 28px", gap: 14, width: 420 }}>
            <div id="live-title" style={{ fontSize: 15, fontWeight: 700 }}>라이브 모드 시작</div>
            <div className="col" style={{ gap: 4, alignItems: "center", padding: "10px 0" }}>
              <span className="muted" style={{ fontSize: 12 }}>시작 레이팅</span>
              <span style={{ fontSize: 32, fontWeight: 700, letterSpacing: "0.02em" }}>
                {liveConfirm.startRating}
              </span>
            </div>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.8 }}>
              지금 게임에 표시된 레이팅과 같은지 확인하세요.<br />
              값이 다르면 플레이가 <strong>하나도 감지되지 않은 채</strong> 끝납니다.
            </div>
            <div className="row" style={{ gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
              <button className="btn ghost" data-autofocus="true" onClick={() => setLiveConfirm(null)}>취소</button>
              <button className="btn primary" onClick={() => launchPipeline(liveConfirm)}>
                확인하고 시작
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error banner */}
      {errorBanner && (
        <div style={{
          position: "fixed", top: 0, left: 240, right: 0, zIndex: 999,
          background: "var(--danger)", color: "#fff",
          padding: "10px 24px", fontSize: 13, fontWeight: 600,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
        }}>
          <span className="row gap-8">{I.warn}<span>{errorBanner}</span></span>
          <button onClick={() => setErrorBanner(null)} aria-label="오류 닫기" style={{
            background: "none", border: 0, color: "#fff",
            cursor: "pointer", fontSize: 18, lineHeight: 1, padding: "0 4px",
          }}>✕</button>
        </div>
      )}

      <div className="col" style={{ maxWidth: 880, margin: "0 auto", gap: 12 }}>
      {running ? (
        <>
          {/* ── 분석 중 ── */}
          <div className="row between" style={{ flexWrap: "wrap", gap: 12 }}>
            <div className="col" style={{ gap: 2, minWidth: 0 }}>
              <h1>{monitoring ? "실시간 감시 중" : "분석 중"}</h1>
              {vodInfo?.title && (
                <div className="muted" style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {vodInfo.title}
                </div>
              )}
            </div>
            <button className="btn" onClick={handleStop} style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>
              {I.stop}{monitoring ? "수집 중단" : "중지"}
            </button>
          </div>

          <div style={panel}>
            <div className="col" style={{ padding: "16px 20px", gap: 10 }}>
              {phaseInfo
                ? <PhaseBar phaseInfo={phaseInfo} isLive={isLive} />
                : <div className="muted" style={{ fontSize: 13 }}>준비 중…</div>}
              {gpuOff && (
                <div role="status" className="row" style={{ gap: 8, paddingTop: 10, borderTop: "1px solid var(--surface-3)", fontSize: 13, color: "var(--fg-2)" }}>
                  <span style={{ display: "inline-flex", color: "var(--warning)", flexShrink: 0 }}>{I.warn}</span>
                  <b style={{ color: "var(--warning)" }}>GPU 없음</b>
                  <span>CPU로 분석 중이라 평소보다 오래 걸립니다.</span>
                </div>
              )}
            </div>

            <div className="row" style={{ flexWrap: "wrap", gap: 28, padding: "12px 20px", borderTop: "1px solid var(--surface-3)" }}>
              <span className="muted" style={{ fontSize: 12.5 }}>감지 <b className="num" style={{ fontSize: 18, color: "var(--fg)", marginLeft: 6 }}>{detections.length}건</b></span>
              {isRec
                ? <span className="muted" style={{ fontSize: 12.5 }}>신기록 <b className="num" style={{ fontSize: 18, color: recCount > 0 ? "var(--success)" : "var(--fg)", marginLeft: 6 }}>{recCount}</b></span>
                : <span className="muted" style={{ fontSize: 12.5 }}>총 상승 <b className="num" style={{ fontSize: 18, color: totalUp > 0 ? "var(--success)" : "var(--fg)", marginLeft: 6 }}>{totalUp > 0 ? `+${totalUp}` : "0"}</b></span>}
              <span className="muted" style={{ fontSize: 12.5 }}>클립 <b className="num" style={{ fontSize: 18, color: "var(--fg)", marginLeft: 6 }}>{highlights.length}개</b></span>
              {autoUpload && (
                <span className="muted" style={{ fontSize: 12.5 }}>업로드 <b className="num" style={{ fontSize: 18, color: "var(--fg)", marginLeft: 6 }}>{uploaded}/{highlights.length}</b></span>
              )}
            </div>

            {recent.length > 0 && (
              <div style={{ borderTop: "1px solid var(--surface-3)", paddingBottom: 6 }}>
                <div className="row between" style={{ padding: "8px 20px 2px" }}>
                  <h2 style={secH}>최근 감지</h2>
                  <button className="btn ghost sm" onClick={() => setScreen("scan")} style={{ color: "var(--accent-ink)" }}>전체 보기</button>
                </div>
                {recent.map((d, i) => (
                  <div key={d.id} className="row" style={{ gap: 16, padding: "7px 20px", fontSize: 13, borderTop: i ? "1px solid var(--surface-2)" : 0 }}>
                    <span className="mono num" style={{ fontWeight: 600, width: 72, flexShrink: 0 }}>{d.t}</span>
                    {d.rec
                      ? <span className="grow" style={{ fontWeight: 600, color: d.new_record ? "var(--success)" : "var(--muted)" }}>
                          {d.first_play ? "첫 기록" : d.new_record ? "신기록" : "판독 못 함"}
                        </span>
                      : <span className="grow num muted">{d.before} → <b style={{ color: "var(--fg)" }}>{d.after}</b></span>}
                    {d.rec
                      ? (d.new_record && d.record_delta != null && <span className="delta up">+{Number(d.record_delta).toFixed(4)}%</span>)
                      : <span className="delta up">+{d.delta}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="col" style={{ gap: 6 }}>
            <div className="row between">
              <h2 style={secH}>로그</h2>
              <button className="btn ghost sm" onClick={handleClearLog}>{I.trash}지우기</button>
            </div>
            {logBox}
          </div>
        </>
      ) : (
        <>
          {/* ── 준비 ── */}
          <div className="row between" style={{ flexWrap: "wrap", gap: 12 }}>
            <h1>메인</h1>
            <button type="button" className="btn ghost sm" onClick={() => setEnvOpen(o => !o)}
                    aria-expanded={envOpen} aria-controls="env-panel" style={{ height: 32, gap: 8, maxWidth: "100%" }}>
              <span className="dot" style={{ background: envLoading ? "var(--muted-2)" : envBlocked ? "var(--danger)" : "var(--success)" }} />
              <span style={{ fontWeight: 700, color: envBlocked ? "var(--danger)" : "var(--fg-2)" }}>
                {envLoading ? "환경 점검 중…" : envBlocked ? `환경 점검: 필수 항목 ${envBlockCount}개 문제` : "환경 정상"}
              </span>
              {!envLoading && !envBlocked && envNote && (
                <span style={{ fontWeight: 500, color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 280 }}>
                  {envNote.label}{envNote.message ? ` ${envNote.message}` : ""}
                </span>
              )}
              <span style={{ display: "inline-flex", color: "var(--muted)", transform: envOpen ? "rotate(180deg)" : "none", transition: "transform .15s" }}>{I.chevron}</span>
            </button>
          </div>

          {envOpen && (
            <EnvCheck items={envCheckItems} onRecheck={onRecheck}
              onYoutubeReauth={() => bridge && bridge.reauthenticate_youtube()}
              onJacketUpdate={() => bridge && bridge.update_jacket_index()}
              onYtdlpUpdate={() => bridge && bridge.update_ytdlp()}
              autoUpload={autoUpload} songOcr={songOcr} />
          )}

          <div style={panel}>
            {/* 영상 */}
            <section aria-labelledby="sec-video" className="col" style={{ padding: "18px 20px", gap: 10 }}>
              <h2 id="sec-video" style={secH}>영상</h2>
              <div className="col" style={{ gap: 6 }}>
                <label htmlFor="yt-url" style={lbl}>YouTube 주소</label>
                <div className="row" style={{ gap: 8 }}>
                  <input
                    id="yt-url"
                    className="input mono"
                    value={url}
                    onChange={e => { setUrl(e.target.value); setVodInfo(null); setUrlErr(""); }}
                    onKeyDown={e => e.key === "Enter" && handleCheck()}
                    placeholder="https://www.youtube.com/watch?v=..."
                    aria-invalid={!!urlErr}
                  />
                  <button
                    className="btn"
                    onClick={handleCheck}
                    disabled={checking}
                    style={!checking && vodInfo && !vodInfo.error
                      ? { background: "var(--success)", borderColor: "var(--success)", color: "#fff", whiteSpace: "nowrap" }
                      : { whiteSpace: "nowrap" }}
                  >
                    {checking ? "확인 중..." : vodInfo && !vodInfo.error ? <>{I.check}확인</> : "상태 확인"}
                  </button>
                </div>
                {urlErr && errLine(urlErr)}
              </div>

              {vodInfo && (vodInfo.error
                ? errLine(<><strong>URL 확인 실패:</strong> {vodInfo.error}</>)
                : (
                  <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                    <VodThumb w={80} h={45} radius={4} />
                    <div className="col" style={{ gap: 2, minWidth: 0, flex: "1 1 240px" }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {vodInfo.title}
                      </div>
                      <div className="row" style={{ gap: 14, flexWrap: "wrap", fontSize: 12.5, color: "var(--muted)" }}>
                        {vodInfo.owned === true && (
                          <span className="row" style={{ gap: 4, color: "var(--success)", fontWeight: 600 }}>
                            <Icon d="M3.5 8.5L6.5 11.5 12.5 5" s={12} sw={2} />내 채널
                          </span>
                        )}
                        <span>{vodInfo.channel}</span>
                        <span>{vodInfo.is_live ? "라이브" : "VOD"}</span>
                        {vodInfo.duration && <span className="mono num">{fmtSec(vodInfo.duration)}</span>}
                      </div>
                    </div>
                  </div>
                ))}

              {/* 본인 영상이 아니면 진행을 막는다 */}
              {vodInfo && !vodInfo.error && vodInfo.owned === false && errLine(<>
                <strong>본인 채널의 영상이 아닙니다.</strong> 이 프로그램은 자신이 송출한 방송만 처리합니다.
                업로드에 사용할 계정으로 로그인했는지 확인하세요.
              </>)}
              {vodInfo && !vodInfo.error && vodInfo.owned !== true && vodInfo.owned !== false && (
                <div className="row" style={{ gap: 6, alignItems: "flex-start", fontSize: 13, lineHeight: 1.6, color: "var(--fg-2)" }}>
                  <span style={{ display: "inline-flex", color: "var(--warning)", flexShrink: 0, marginTop: 2 }}>{I.warn}</span>
                  <span><strong>채널을 확인할 수 없습니다.</strong> YouTube 계정 인증이 필요합니다. 환경 점검의 <strong>재인증</strong>을 눌러 로그인하세요.</span>
                </div>
              )}
            </section>

            {/* 분석 */}
            <section aria-labelledby="sec-analysis" className="col" style={{ padding: "18px 20px", gap: 14, borderTop: "1px solid var(--surface-3)" }}>
              <h2 id="sec-analysis" style={secH}>분석</h2>
              <div className="col" style={{ gap: 6 }}>
                <span style={lbl}>분석 모드</span>
                <ModeSelect value={useRecord ? "record" : "rating"}
                  onChange={m => { setRecordMode(m === "record"); setRatingError(""); }} disabled={running} isLive={isLive} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
                <div className="col" style={{ gap: 5 }}>
                  <label htmlFor="start-rating" style={{ ...lbl, color: useRecord ? "var(--muted)" : "var(--fg-2)" }}>시작 레이팅</label>
                  <input id="start-rating" className="input num" inputMode="numeric"
                    value={useRecord ? "" : startRating}
                    onChange={e => { setStartRating(e.target.value); setRatingError(""); }}
                    placeholder={useRecord ? "" : "예: 15000"}
                    disabled={useRecord}
                    aria-invalid={!!ratingError} aria-describedby="start-rating-help"
                    style={ratingError ? { borderColor: "var(--danger)" } : {}} />
                  <div id="start-rating-help">
                    {ratingError
                      ? <FieldError msg={ratingError} />
                      : <span style={help}>{useRecord ? "이 모드에서는 쓰지 않습니다" : `게임에 표시된 현재 값 (${RATING_MIN}–${RATING_MAX})`}</span>}
                  </div>
                </div>
                <div className="col" style={{ gap: 5 }}>
                  <label htmlFor="t-start" style={{ ...lbl, color: isLive ? "var(--muted)" : "var(--fg-2)" }}>구간 시작</label>
                  <input id="t-start" className="input mono" value={tStart}
                    onChange={e => { setTStart(e.target.value); setTStartError(""); }}
                    placeholder="HH:MM:SS"
                    disabled={isLive}
                    aria-invalid={!!tStartError} aria-describedby="t-start-help"
                    style={tStartError ? { borderColor: "var(--danger)" } : {}} />
                  <div id="t-start-help">
                    {tStartError
                      ? <FieldError msg={tStartError} />
                      : <span style={help}>{isLive ? "라이브는 구간을 정하지 않습니다" : "비우면 처음부터"}</span>}
                  </div>
                </div>
                <div className="col" style={{ gap: 5 }}>
                  <label htmlFor="t-end" style={{ ...lbl, color: isLive ? "var(--muted)" : "var(--fg-2)" }}>구간 끝</label>
                  <input id="t-end" className="input mono" value={tEnd}
                    onChange={e => { setTEnd(e.target.value); setTEndError(""); }}
                    placeholder="HH:MM:SS"
                    disabled={isLive}
                    aria-invalid={!!tEndError} aria-describedby="t-end-help"
                    style={tEndError ? { borderColor: "var(--danger)" } : {}} />
                  <div id="t-end-help">
                    {tEndError
                      ? <FieldError msg={tEndError} />
                      : <span style={help}>{isLive ? "" : `비우면 끝까지${vodInfo?.duration ? ` (${fmtSec(vodInfo.duration)})` : ""}`}</span>}
                  </div>
                </div>
              </div>
            </section>

            {/* 출력 */}
            <section aria-labelledby="sec-output" className="col" style={{ padding: "18px 20px", gap: 12, borderTop: "1px solid var(--surface-3)" }}>
              <h2 id="sec-output" style={secH}>출력</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
                <Toggle checked={autoUpload} onChange={setAutoUpload} label="YouTube 자동 업로드"
                  desc={autoUpload ? "클립을 만든 뒤 바로 올립니다 (하루 10개까지)" : "클립만 저장하고 올리지 않습니다"} />
                <Toggle checked={songOcr} onChange={setSongOcr} label="곡 정보 읽기"
                  desc={songOcr ? "곡명, 달성률, 레벨 상수를 읽습니다" : "곡 정보 없이 레이팅만 기록합니다"} />
              </div>
              <button type="button" className="btn ghost sm" onClick={() => setAdvOpen(o => !o)}
                      aria-expanded={advOpen} aria-controls="adv-settings"
                      style={{ alignSelf: "flex-start", height: 28, padding: "0 6px 0 2px" }}>
                <span style={{ display: "inline-flex", transform: advOpen ? "rotate(90deg)" : "none", transition: "transform .15s" }}>{I.chevronRight}</span>
                세부 설정
                <span style={{ fontWeight: 400, color: "var(--muted)" }}>
                  클립 직접 고르기 {clipSelect ? "켬" : "끔"}, 곡 정보 확인 {ocrEdit ? "켬" : "끔"}
                </span>
              </button>
              {advOpen && (
                <div id="adv-settings" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, paddingLeft: 21 }}>
                  <Toggle checked={clipSelect} onChange={setClipSelect} label="스캔 후 클립 직접 고르기"
                    desc="끄면 감지된 판을 모두 클립으로 만듭니다" />
                  <Toggle checked={ocrEdit} onChange={setOcrEdit} label="곡 정보 확인 후 진행"
                    desc="끄면 읽은 값을 그대로 씁니다" />
                </div>
              )}
            </section>

            {/* 요약 + 시작 */}
            <div className="row" style={{
              flexWrap: "wrap", gap: 12, justifyContent: "space-between", padding: "14px 20px",
              borderTop: "1px solid var(--surface-3)", background: "var(--bg)",
              borderRadius: "0 0 var(--r-lg) var(--r-lg)",
            }}>
              <div className="col" style={{ gap: 2, minWidth: 0, flex: "1 1 300px" }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                  {scanDone ? "스캔이 끝났습니다. 스캔 결과에서 클립으로 만들 판을 고르세요." : summary}
                </span>
                {!scanDone && envBlocked && (
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--danger)" }}>
                    {getEnvBlockReason(envCheckItems, autoUpload, songOcr)}
                  </span>
                )}
                {!scanDone && urlErr && (
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--danger)" }}>{urlErr}</span>
                )}
              </div>
              {scanDone
                ? <button className="btn accent lg" onClick={() => setScreen("scan")}>{I.list}스캔 결과로</button>
                : <button className="btn accent lg" onClick={handleStart}>{I.play}분석 시작</button>}
            </div>
          </div>

          {/* 지난 실행 로그 */}
          {log.length > 0 && (
            <div className="col" style={{ gap: 6 }}>
              <div className="row between">
                <button type="button" className="btn ghost sm" onClick={() => setLogOpen(o => !o)}
                        aria-expanded={logOpen} style={{ padding: "0 6px 0 2px" }}>
                  <span style={{ display: "inline-flex", transform: logOpen ? "rotate(90deg)" : "none", transition: "transform .15s" }}>{I.chevronRight}</span>
                  지난 실행 로그
                  <span className="num" style={{ fontWeight: 400, color: "var(--muted)" }}>{log.length}줄</span>
                </button>
                {logOpen && <button className="btn ghost sm" onClick={handleClearLog}>{I.trash}지우기</button>}
              </div>
              {logOpen && logBox}
            </div>
          )}
        </>
      )}
      </div>
    </div>
  );
}

// ── Achievement rank helper ───────────────────────────────────────────────────

function achievementToRank(ach) {
  if (ach >= 100.5) return "SSS+";
  if (ach >= 100.0) return "SSS";
  if (ach >= 99.5)  return "SS+";
  if (ach >= 99.0)  return "SS";
  if (ach >= 98.0)  return "S+";
  if (ach >= 97.0)  return "S";
  if (ach >= 94.0)  return "AAA";
  if (ach >= 90.0)  return "AA";
  if (ach >= 80.0)  return "A";
  if (ach >= 75.0)  return "BBB";
  if (ach >= 70.0)  return "BB";
  if (ach >= 60.0)  return "B";
  if (ach >= 50.0)  return "C";
  return "D";
}

// ── Inline edit panel ─────────────────────────────────────────────────────────

function InlineEditPanel({ bridge, det, onSave, onCancel }) {
  const [songTitle,     setSongTitle]     = useState(det.song_title     || "");
  const [difficulty,    setDifficulty]    = useState(det.difficulty     || "");
  const [achievement,   setAchievement]   = useState(det.achievement    != null ? String(det.achievement)    : "");
  const [internalLevel, setInternalLevel] = useState(det.internal_level != null ? String(det.internal_level) : "");
  const [chartType,     setChartType]     = useState(det.chart_type     || "");   // "std" | "dx" | ""
  const [suggestions,   setSuggestions]   = useState([]);
  const [showSug,       setShowSug]       = useState(false);
  const [hovIdx,        setHovIdx]        = useState(-1);
  // 자동완성은 사용자가 곡명을 직접 고칠 때만 띄운다 — 패널을 열자마자 뜨면 아래 입력칸을 가린다
  const typedRef = useRef(false);

  const achNum = achievement !== "" ? parseFloat(achievement) : null;
  const rank   = achNum != null && !isNaN(achNum) ? achievementToRank(achNum) : null;

  // 곡명 자동완성
  useEffect(() => {
    if (!bridge || !songTitle.trim() || !typedRef.current) { setSuggestions([]); setShowSug(false); return; }
    const t = setTimeout(() => {
      bridge.search_songs(songTitle.trim(), (json) => {
        let list = [];
        try { list = JSON.parse(json); } catch { return; }
        // 현재 입력과 똑같은 곡 하나뿐이면 보여줄 게 없다
        if (list.length === 1 && list[0] === songTitle.trim()) list = [];
        setSuggestions(list);
        setShowSug(list.length > 0);
        setHovIdx(-1);
      });
    }, 180);
    return () => clearTimeout(t);
  }, [bridge, songTitle]);

  // 곡명+난이도+채보(표준/DX) → 내부 레벨 자동 입력
  useEffect(() => {
    if (!bridge || !songTitle || !difficulty) return;
    bridge.lookup_internal_level(songTitle, difficulty, chartType, (level) => {
      if (level) setInternalLevel(level);
    });
  }, [bridge, songTitle, difficulty, chartType]);

  function selectSuggestion(title) {
    typedRef.current = false;
    setSongTitle(title);
    setSuggestions([]);
    setShowSug(false);
  }

  function handleTitleKeyDown(e) {
    if (!showSug || suggestions.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHovIdx(i => Math.min(i + 1, suggestions.length - 1)); }
    if (e.key === "ArrowUp")   { e.preventDefault(); setHovIdx(i => Math.max(i - 1, 0)); }
    if (e.key === "Enter" && hovIdx >= 0) { e.preventDefault(); selectSuggestion(suggestions[hovIdx]); }
    if (e.key === "Escape") { setShowSug(false); }
  }

  const inputSt = {
    background: "var(--surface-2)", border: "1px solid var(--border)",
    borderRadius: "var(--r-sm)", padding: "8px 10px",
    color: "var(--fg)", fontSize: 13, outline: "none",
    width: "100%", boxSizing: "border-box",
  };

  return (
    <div style={{ display: "flex", gap: 24, padding: "20px 24px", background: "var(--surface-1)", borderTop: "1px solid var(--border)" }}>
      <div className="col" style={{ alignItems: "center", gap: 8, flexShrink: 0 }}>
        <FrameThumb bridge={bridge} detId={det.id} size="lg" />
        <div className="muted" style={{ fontSize: 12, textAlign: "center" }}>결과화면 캡처</div>
        {!det.song_title && (
          <div style={{ fontSize: 12, padding: "2px 8px", borderRadius: "var(--r-sm)", background: "var(--warning-soft)", color: "var(--warning)", display: "flex", alignItems: "center", gap: 4 }}>
            {I.warn}OCR 인식 실패
          </div>
        )}
      </div>
      <div className="col" style={{ flex: 1, gap: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 13 }}>곡 정보 직접 입력</div>
        {/* 곡명 + 자동완성 드롭다운 */}
        <div className="col" style={{ gap: 4 }}>
          <label style={{ fontSize: 12, color: "var(--muted)" }}>곡명</label>
          <div style={{ position: "relative" }}>
            <input style={inputSt} value={songTitle}
              onChange={e => { typedRef.current = true; setSongTitle(e.target.value); }}
              onKeyDown={handleTitleKeyDown}
              onBlur={() => setTimeout(() => setShowSug(false), 150)}
              onFocus={() => suggestions.length > 0 && setShowSug(true)}
              placeholder="곡명 검색..." />
            {showSug && (
              <div style={{
                position: "absolute", top: "100%", left: 0, right: 0, zIndex: 200,
                background: "var(--surface-2)", border: "1px solid var(--border)",
                borderRadius: "var(--r-sm)", boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
                maxHeight: 220, overflowY: "auto",
              }}>
                {suggestions.map((s, i) => (
                  <div key={s} onMouseDown={() => selectSuggestion(s)} onMouseEnter={() => setHovIdx(i)}
                    style={{
                      padding: "8px 12px", fontSize: 13, cursor: "pointer",
                      background: i === hovIdx ? "var(--surface-3)" : "transparent",
                    }}>
                    {s}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="col" style={{ gap: 4 }}>
            <label style={{ fontSize: 12, color: "var(--muted)" }}>난이도</label>
            <select style={{ ...inputSt, cursor: "pointer" }} value={difficulty} onChange={e => setDifficulty(e.target.value)}>
              <option value="">-</option>
              {["BASIC", "ADVANCED", "EXPERT", "MASTER", "Re:MASTER"].map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="col" style={{ gap: 4 }}>
            <label style={{ fontSize: 12, color: "var(--muted)" }}>달성률 (%)</label>
            <input style={inputSt} type="number" step="0.0001" min="0" max="101.5"
              value={achievement} onChange={e => setAchievement(e.target.value)} placeholder="-" />
            {rank && <div style={{ fontSize: 12, color: "var(--muted)" }}>랭크: <strong>{rank}</strong> (자동 계산)</div>}
          </div>
        </div>
        <div className="col" style={{ gap: 4 }}>
          <label style={{ fontSize: 12, color: "var(--muted)" }}>내부 레벨</label>
          <div className="row gap-8">
            <input style={{ ...inputSt, width: "40%" }} type="number" step="0.1"
              value={internalLevel} onChange={e => setInternalLevel(e.target.value)} placeholder="-" />
            <select style={{ ...inputSt, width: "40%", cursor: "pointer" }} value={chartType} onChange={e => setChartType(e.target.value)}>
              <option value="">채보 자동</option>
              <option value="std">스탠다드</option>
              <option value="dx">DX</option>
            </select>
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>곡명+난이도+채보 확정 시 자동 입력 (스탠다드/DX는 화면에서 자동 판별)</div>
        </div>
        <div className="row gap-8" style={{ marginTop: 4 }}>
          <button className="btn accent" onClick={() => onSave({
            song_title: songTitle || null, difficulty: difficulty || null,
            achievement: achNum, rank, internal_level: internalLevel !== "" ? parseFloat(internalLevel) : null,
            chart_type: chartType || null,
          })}>✓ 저장</button>
          <button className="btn ghost" onClick={onCancel}>취소</button>
          <span className="muted" style={{ fontSize: 12 }}>저장 후 클립 제목·설명에 반영됩니다</span>
        </div>
      </div>
    </div>
  );
}

// ── Scan results screen ───────────────────────────────────────────────────────

function ScreenScan({ bridge, detections, canClip, onStartClipping, onQuit, clipSelect, ocrReady, onConfirmOcr, phaseInfo, scanWarnings = [] }) {
  const [sel, setSel]                 = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set(detections.map(d => d.id)));
  const [expandedId, setExpandedId]   = useState(null);
  const [rowEdits, setRowEdits]       = useState({});
  const autoStartedRef                = useRef(false);

  // clipSelect=false: 스캔 완료 즉시 전체 항목 자동 클립 생성
  useEffect(() => {
    if (!clipSelect && canClip && detections.length > 0 && !autoStartedRef.current) {
      autoStartedRef.current = true;
      onStartClipping(new Set(detections.map(d => d.id)));
    }
  }, [canClip, clipSelect]);

  // Auto-select new detections as they arrive; clear when detections reset to empty
  useEffect(() => {
    if (detections.length === 0) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(prev => {
      const next = new Set(prev);
      detections.forEach(d => next.add(d.id));
      return next;
    });
  }, [detections]);

  const isRec = detections.some(d => d.rec);   // 신기록 분석 모드: 레이팅 대신 신기록·개선폭을 보여준다
  const total = detections.reduce((a, b) => a + (b.delta || 0), 0);
  const max   = detections.reduce((a, b) => Math.max(a, b.delta || 0), 0);
  const recCount = detections.filter(d => d.new_record).length;   // 첫 기록 포함
  const recMax   = detections.reduce((a, b) => Math.max(a, b.record_delta || 0), 0);

  function toggleId(id) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function selectAll()   { setSelectedIds(new Set(detections.map(d => d.id))); }
  function deselectAll() { setSelectedIds(new Set()); }

  function handleStartClipping() {
    if (!onStartClipping || selectedIds.size === 0) return;
    onStartClipping(selectedIds);
  }

  function handleSaveEdit(id, vals) {
    setRowEdits(prev => ({ ...prev, [id]: vals }));
    setExpandedId(null);
  }

  function handleConfirm() {
    if (!onConfirmOcr) return;
    const payload = detections.map(d => {
      const edit = rowEdits[d.id] || {};
      const ach = edit.achievement !== undefined ? edit.achievement : (d.achievement ?? null);
      const rnk = ach != null ? achievementToRank(ach) : (edit.rank ?? d.rank ?? null);
      return {
        id: d.id,
        song_title:     edit.song_title     !== undefined ? edit.song_title     : (d.song_title     ?? null),
        difficulty:     edit.difficulty     !== undefined ? edit.difficulty     : (d.difficulty     ?? null),
        achievement:    ach,
        rank:           rnk,
        internal_level: edit.internal_level !== undefined ? edit.internal_level : (d.internal_level ?? null),
        chart_type:     edit.chart_type     !== undefined ? edit.chart_type     : (d.chart_type     ?? null),
      };
    });
    onConfirmOcr(payload);
  }

  const colCount = (canClip ? 1 : 0) + 5 + (ocrReady ? 1 : 0);
  const selSum   = detections.filter(d => selectedIds.has(d.id)).reduce((a, d) => a + (d.delta || 0), 0);
  const sumSt    = { fontSize: 13, color: "var(--muted)" };

  // 빠진 판 의심 구간을 표 안 해당 위치에 끼운다: 구간 시작 이전의 마지막 감지 바로 다음 줄.
  // 첫 감지보다 앞선 구간은 맨 위에 둔다.
  const gapsAfter = {};
  const gapsBefore = [];
  scanWarnings.forEach(w => {
    const t0 = parseTimeJS(w.t0);
    let anchor = null;
    detections.forEach(d => {
      const t = parseTimeJS(d.t);
      if (t0 != null && t != null && t <= t0) anchor = d.id;
    });
    if (anchor) (gapsAfter[anchor] = gapsAfter[anchor] || []).push(w);
    else gapsBefore.push(w);
  });

  const gapRow = (w, key) => (
    <tr key={key} style={{ background: "var(--warning-soft)" }}>
      <td colSpan={colCount} style={{ padding: "9px 12px 9px 16px", fontSize: 13, color: "var(--fg-2)" }}>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <span role="img" aria-label="주의" style={{ display: "inline-flex", color: "var(--warning)" }}>{I.warn}</span>
          <b style={{ color: "var(--warning)" }}>빠진 판 의심</b>
          <span className="mono num" style={{ fontWeight: 700, color: "var(--fg)" }}>{w.t0} ~ {w.t1}</span>
          <span>TRACK {w.prev} 다음에 {w.next}이 나왔습니다. 이 사이에 놓친 판이 있을 수 있습니다.</span>
        </div>
      </td>
    </tr>
  );

  const subtitle = ocrReady
    ? "곡 정보를 확인하고, 틀린 곳은 수정한 뒤 클립 생성을 시작하세요."
    : canClip
      ? "클립으로 만들 판을 고르세요."
      : isRec
        ? "VOD 결과 화면에서 찾은 신기록입니다. 다운로드와 업로드는 자동으로 진행됩니다."
        : "VOD에서 찾은 레이팅 상승입니다. 다운로드와 업로드는 자동으로 진행됩니다.";

  return (
    <div style={{ padding: "24px 32px 40px" }}>
      <div className="col" style={{ maxWidth: 1040, margin: "0 auto", gap: 12 }}>
        <div className="row between" style={{ flexWrap: "wrap", gap: 12 }}>
          <div className="row" style={{ flexWrap: "wrap", alignItems: "baseline", gap: "6px 20px" }}>
            <h1>스캔 결과</h1>
            {detections.length > 0 && (isRec ? (
              <>
                <span style={sumSt}>감지 <b className="num" style={{ color: "var(--fg)" }}>{detections.length}</b></span>
                <span style={sumSt}>신기록 <b className="num" style={{ color: recCount > 0 ? "var(--success)" : "var(--fg)" }}>{recCount}</b></span>
                <span style={sumSt}>최대 개선폭 <b className="num" style={{ color: recMax > 0 ? "var(--success)" : "var(--fg)" }}>{recMax > 0 ? `+${recMax.toFixed(4)}%` : "-"}</b></span>
              </>
            ) : (
              <>
                <span style={sumSt}>감지 <b className="num" style={{ color: "var(--fg)" }}>{detections.length}</b></span>
                <span style={sumSt}>총 상승 <b className="num" style={{ color: total > 0 ? "var(--success)" : "var(--fg)" }}>+{total}</b></span>
                <span style={sumSt}>최대 <b className="num" style={{ color: max > 0 ? "var(--success)" : "var(--fg)" }}>+{max}</b></span>
              </>
            ))}
            {scanWarnings.length > 0 && (
              <span className="row" style={{ gap: 5, fontSize: 13, fontWeight: 700, color: "var(--warning)" }}>
                {I.warn}빠진 판 의심 {scanWarnings.length}
              </span>
            )}
          </div>
          <button className="btn" onClick={() => bridge && bridge.open_analysis_folder()}>{I.folder}결과 사진</button>
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)" }}>{subtitle}</div>

        {phaseInfo && ["download", "ocr"].includes(phaseInfo.phase) && (
          <div className="card" style={{ padding: "14px 18px" }}>
            <PhaseBar phaseInfo={phaseInfo} isLive={false} />
          </div>
        )}

        <div className="card" style={{ overflow: "hidden" }}>
          {detections.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
              스캔이 완료되면 결과가 여기에 표시됩니다.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="tbl" style={{ minWidth: 760 }}>
                <caption className="sr-only">{isRec ? "감지된 신기록 목록" : "감지된 레이팅 상승 목록"}</caption>
                <thead>
                  <tr>
                    {canClip && <th style={{ width: 44 }}><span className="sr-only">선택</span></th>}
                    <th style={{ width: 110 }}>시각</th>
                    <th style={{ width: 90 }}>모드</th>
                    <th style={{ width: 230 }}>{isRec ? "MY BEST" : "레이팅"}</th>
                    <th>곡</th>
                    <th style={{ width: 110, textAlign: "right" }}>달성률</th>
                    {ocrReady && <th style={{ width: 84 }}><span className="sr-only">수정</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {gapsBefore.map((w, k) => gapRow(w, "gap-before-" + k))}
                  {detections.map((d, i) => {
                    const isExpanded = expandedId === d.id;
                    const merged     = { ...d, ...(rowEdits[d.id] || {}) };
                    const diffKey    = merged.difficulty
                      ? merged.difficulty.toLowerCase().replace("re:master", "remaster").replace(/\s/g, "")
                      : "";
                    const recDelta = d.rec && d.new_record && d.record_delta != null && (
                      <span className="delta up" style={{ fontSize: 13 }}
                            title={d.record_exact === false ? "달성률과 MY BEST의 차이로 계산한 값" : undefined}>
                        {d.record_exact === false ? "≈" : ""}+{Number(d.record_delta).toFixed(4)}%
                      </span>
                    );
                    return (
                      <React.Fragment key={d.id}>
                        <tr className={sel === d.id ? "selected" : ""}
                          onClick={() => setSel(d.id)} style={{ cursor: "pointer" }}>
                          {canClip && (
                            <td onClick={e => e.stopPropagation()} style={{ textAlign: "center", padding: 0 }}>
                              <label style={{ display: "flex", alignItems: "center", justifyContent: "center", minWidth: 32, minHeight: 32, cursor: "pointer" }}>
                                <input type="checkbox" checked={selectedIds.has(d.id)}
                                  onChange={() => toggleId(d.id)}
                                  aria-label={`${i + 1}번 ${d.t} 클립 만들기`}
                                  style={{ width: 16, height: 16, margin: 0, accentColor: "var(--accent)", cursor: "pointer" }} />
                              </label>
                            </td>
                          )}
                          <td style={{ whiteSpace: "nowrap" }}>
                            <div className="mono num" style={{ fontSize: 13, fontWeight: 600 }}>{d.t}</div>
                            {d.play_t && <div style={{ fontSize: 12, color: "var(--muted)" }}>시작 {d.play_t}</div>}
                          </td>
                          <td>
                            {d.mode
                              ? <span className={`chip ${modeClass(d.mode)}`} style={{ whiteSpace: "nowrap" }}>{modeLabel(d.mode)}</span>
                              : <span className="muted-2" style={{ fontSize: 12 }}>-</span>}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            {d.rec ? (
                              d.first_play
                                ? <span className="row" style={{ gap: 8, fontSize: 13 }}>
                                    <b style={{ color: "var(--success)" }} title="이 채보를 처음 플레이했습니다 (MY BEST 없음)">첫 기록</b>
                                    {recDelta}
                                  </span>
                                : d.new_record
                                  ? <span className="row" style={{ gap: 8, fontSize: 13 }}>
                                      <span className="num muted">{Number(d.my_best).toFixed(4)}%</span>
                                      <span className="muted">→</span>
                                      <b style={{ color: "var(--success)" }}>신기록</b>
                                      {recDelta}
                                    </span>
                                  : <span className="muted" style={{ fontSize: 13 }} title="신기록 여부를 읽지 못했습니다. 곡 정보를 확인하고 직접 고르세요.">판독 못 함</span>
                            ) : (
                              <span className="row" style={{ gap: 8, fontSize: 13 }}>
                                <span className="num muted">{d.before} →</span>
                                <b className="num">{d.after}</b>
                                <span className="delta up" style={{ fontSize: 13 }}>+{d.delta}</span>
                              </span>
                            )}
                          </td>
                          <td style={{ maxWidth: 280 }}>
                            {merged.song_title
                              ? <div style={{ fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{merged.song_title}</div>
                              : <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{ocrReady ? "곡 정보 없음, 수정에서 입력" : "-"}</div>}
                            {(merged.difficulty || merged.internal_level != null) && (
                              <div className="row" style={{ gap: 6, marginTop: 3 }}>
                                {merged.difficulty && <span className={`chip diff-${diffKey}`} style={{ height: 20 }}>{merged.difficulty}</span>}
                                {merged.internal_level != null && (
                                  <span className="mono num" style={{ fontSize: 12.5, fontWeight: 600 }}>{Number(merged.internal_level).toFixed(1)}</span>
                                )}
                              </div>
                            )}
                          </td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            {merged.achievement != null
                              ? <>
                                  <div className="mono num" style={{ fontSize: 13, fontWeight: 600, color: "var(--accent-ink)" }}>{Number(merged.achievement).toFixed(4)}%</div>
                                  {merged.rank && <div style={{ fontSize: 12, fontWeight: 700, color: "var(--success)" }}>{merged.rank}</div>}
                                </>
                              : <span className="muted-2" style={{ fontSize: 12 }}>-</span>}
                          </td>
                          {ocrReady && (
                            <td onClick={e => e.stopPropagation()} style={{ textAlign: "center" }}>
                              <button className="btn ghost sm"
                                onClick={() => setExpandedId(isExpanded ? null : d.id)}
                                aria-expanded={isExpanded}
                                aria-label={isExpanded ? "수정 닫기" : `${i + 1}번 곡 정보 수정`}
                                style={{ whiteSpace: "nowrap" }}>
                                {isExpanded ? "닫기" : <>{I.pencil}수정</>}
                              </button>
                            </td>
                          )}
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={colCount} style={{ padding: 0 }}>
                              <InlineEditPanel
                                bridge={bridge}
                                det={merged}
                                onSave={vals => handleSaveEdit(d.id, vals)}
                                onCancel={() => setExpandedId(null)}
                              />
                            </td>
                          </tr>
                        )}
                        {(gapsAfter[d.id] || []).map((w, k) => gapRow(w, d.id + "-gap-" + k))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {detections.length > 0 && (canClip || ocrReady) && (
            <div className="row" style={{
              flexWrap: "wrap", gap: 10, justifyContent: "space-between",
              padding: "10px 12px 10px 16px", borderTop: "1px solid var(--border)", background: "var(--bg)",
            }}>
              {ocrReady ? (
                <>
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>{detections.length}건</span>
                  <button className="btn accent" onClick={handleConfirm}>
                    {I.check}확인하고 클립 생성 시작 ({detections.length})
                  </button>
                </>
              ) : (
                <>
                  <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                    <span aria-live="polite" style={{ fontSize: 13, fontWeight: 600, marginRight: 8 }}>
                      {selectedIds.size === 0
                        ? "선택 없음"
                        : `${selectedIds.size}/${detections.length}개 선택${isRec ? "" : `, 합계 +${selSum}`}`}
                    </span>
                    <button className="btn ghost sm" onClick={selectAll}>전체 선택</button>
                    <button className="btn ghost sm" onClick={deselectAll}>전체 해제</button>
                  </div>
                  {selectedIds.size === 0
                    ? <button className="btn" onClick={onQuit} style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>✕ 종료</button>
                    : <button className="btn accent" onClick={handleStartClipping}>{I.play}클립 생성 시작 ({selectedIds.size})</button>}
                </>
              )}
            </div>
          )}
        </div>

        <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.7 }}>
          게임 모드와 플레이 시작 시간은 역추적 후 확정됩니다. 곡명은 자켓 이미지로, 난이도와 달성률은 화면 인식으로 판별하며,
          확신이 낮거나 인식하지 못한 값은 비워 둡니다.{ocrReady && " 수정 버튼으로 직접 입력하세요."}
          {scanWarnings.length > 0 && " 빠진 판 의심은 결과 화면의 TRACK 번호가 건너뛴 곳입니다. TRACK 3을 놓친 경우는 알 수 없습니다."}
        </div>
      </div>
    </div>
  );
}

// ── Highlights screen ─────────────────────────────────────────────────────────

function ScreenHighlights({ bridge, highlights, setHighlights, pending, setPending, busy }) {
  const failed = highlights.filter(h => h.status === "failed");
  const pendingList = pending || [];
  const pendingRunning = pendingList.some(p => p.status === "queued" || p.status === "uploading");
  const pendingTotal   = pendingList.filter(p => p.status && p.status !== "failed").length;
  const pendingDone    = pendingList.filter(p => p.status === "uploaded").length;
  const pendingBlocked = pendingList.some(p => p.status === "failed" && (p.error === "quotaExceeded" || p.error === "uploadLimitExceeded"));

  // 이전 실행에서 남은 클립을 업로더 하나로 차례대로 올린다 (한도에 걸리면 나머지는 시도하지 않는다)
  function handleUploadPending() {
    if (!bridge || busy || pendingRunning) return;
    const files = pendingList.map(p => p.file);
    setPending(prev => prev.map(p => files.includes(p.file) ? { ...p, status: "queued" } : p));
    bridge.upload_pending(JSON.stringify(files));
  }

  function handleRetry(file) {
    if (!bridge) return;
    setHighlights(prev => prev.map(h => h.file === file ? { ...h, status: "queued" } : h));
    bridge.retry_upload(file);
  }

  function handleRetryAll() {
    if (!bridge) return;
    bridge.retry_all_failed();
    setHighlights(prev => prev.map(h => h.status === "failed" ? { ...h, status: "queued" } : h));
  }

  function handleOpenFolder() {
    if (bridge) bridge.open_highlights_folder();
  }

  const counts = {
    uploaded:  highlights.filter(h => h.status === "uploaded").length,
    uploading: highlights.filter(h => h.status === "uploading").length,
    queued:    highlights.filter(h => h.status === "queued").length,
    failed:    failed.length,
  };
  const subtitle = [
    `${highlights.length}개 클립`,
    counts.uploaded  ? `${counts.uploaded} 완료`  : null,
    counts.uploading ? `${counts.uploading} 진행`  : null,
    counts.queued    ? `${counts.queued} 대기`     : null,
    counts.failed    ? `${counts.failed} 실패`     : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="col" style={{ padding: "24px 28px", gap: 20 }}>
      <div className="row between" style={{ marginBottom: 18 }}>
        <div>
          <h1>하이라이트</h1>
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            highlights/ · {subtitle || "클립 없음"}
          </div>
        </div>
        <div className="row gap-8">
          <button className="btn" onClick={handleOpenFolder}>{I.folder}<span style={{marginLeft:5}}>폴더 열기</span></button>
          {failed.length > 0 && (
            <button className="btn accent" onClick={handleRetryAll}>
              {I.retry}실패 재시도 ({failed.length})
            </button>
          )}
        </div>
      </div>

      {pendingList.length > 0 && (
        <div className="card card-pad">
          <div className="row between gap-12" style={{ marginBottom: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>업로드 대기 {pendingList.length}개</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                이전 실행에서 올리지 못한 클립입니다. 제목·설명은 <span className="mono">highlights/업로드_대기_목록.txt</span> 에도 있습니다.
              </div>
              {!pendingRunning && pendingBlocked && (
                <div style={{ fontSize: 12, marginTop: 6, color: "var(--danger)" }}>
                  업로드 한도에 도달해서 나머지는 건너뛰었습니다. 한도가 풀린 뒤에 다시 시도하세요.
                </div>
              )}
            </div>
            <button className={pendingRunning ? "btn" : "btn accent"} style={{ whiteSpace: "nowrap", flexShrink: 0 }} disabled={busy || pendingRunning} onClick={handleUploadPending}
                    title={busy ? "분석이 끝난 뒤에 올릴 수 있습니다" : ""}>
              {pendingRunning ? ("업로드 중 " + pendingDone + "/" + pendingTotal) : (<>{I.retry}지금 올리기 ({pendingList.length})</>)}
            </button>
          </div>
          <div className="col" style={{ gap: 6 }}>
            {pendingList.map(p => (
              <div key={p.file} className="col" style={{ gap: 4 }}>
                <div className="row between gap-8" style={{ fontSize: 12.5 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }} title={p.title}>{p.title}</span>
                  <span className="row gap-8" style={{ flexShrink: 0 }}>
                    <span className="muted mono" style={{ fontSize: 12 }}>{p.time} · {p.size}MB</span>
                    <UploadChip status={p.status} progress={p.progress} />
                  </span>
                </div>
                {p.status === "uploading" && (
                  <div style={{ height: 3, borderRadius: 2, background: "var(--surface-2)", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: Math.round((p.progress || 0) * 100) + "%", background: "var(--accent)", transition: "width .3s" }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {highlights.length === 0 ? (
        <div className="card card-pad" style={{ textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
          하이라이트 클립이 생성되면 여기에 표시됩니다.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {highlights.map(h => (
            <div key={h.file} className="card" style={{ padding: 18, minWidth: 0 }}>
              <div className="row gap-14" style={{ alignItems: "flex-start" }}>
                <div style={{ position: "relative", flexShrink: 0 }}>
                  {h.id ? <FrameThumb bridge={bridge} detId={h.id} /> : <VodThumb w={120} h={68} />}
                  <button onClick={() => bridge && bridge.open_clip(h.file)} title="클립 재생"
                          style={{ position: "absolute", top: 4, left: 4, width: 24, height: 24,
                                   borderRadius: 4, border: "none", cursor: "pointer",
                                   background: "rgba(0,0,0,0.6)", color: "#fff", fontSize: 12,
                                   display: "flex", alignItems: "center", justifyContent: "center" }} aria-label="클립 재생">{I.play}</button>
                  {h.duration && (
                    <div style={{
                      position: "absolute", bottom: 4, right: 4,
                      background: "rgba(0,0,0,0.7)", color: "#fff",
                      padding: "1px 5px", borderRadius: 3,
                      fontSize: 12, fontFamily: "var(--font-mono)",
                    }}>{h.duration}</div>
                  )}
                </div>
                <div className="col grow gap-6" style={{ minWidth: 0 }}>
                  <div className="row between gap-8">
                    <div className="row gap-8" style={{ minWidth: 0 }}>
                      <span className="mono num" style={{ fontSize: 13, fontWeight: 700 }}>{h.t}</span>
                      <span className="delta up" style={{ fontSize: 13 }}>{/^[0-9]/.test(String(h.delta)) ? "+" : ""}{h.delta}</span>
                    </div>
                    <UploadChip status={h.status} />
                  </div>
                  <div className="row gap-6">
                    {h.mode
                      ? <span className={`chip ${modeClass(h.mode)}`}>{modeLabel(h.mode)}</span>
                      : <span className="chip" style={{ opacity: 0.75 }} title="역추적 실패 — 결과 3분 전으로 추정한 시작 지점">시작 추정</span>}
                    {h.size && <span className="chip mono num">{h.size}</span>}
                  </div>
                  <div className="muted mono" style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {h.file}
                  </div>
                  {h.status === "uploading" && (
                    <div className="col gap-4" style={{ marginTop: 2 }}>
                      <div className="pbar"><i style={{ width: `${Math.round((h.progress || 0) * 100)}%` }} /></div>
                      <div className="muted num" style={{ fontSize: 12 }}>
                        {Math.round((h.progress || 0) * 100)}%
                      </div>
                    </div>
                  )}
                  {h.status === "failed" && (
                    <div className="row gap-6" style={{ marginTop: 2 }}>
                      {h.error && <span className="chip danger mono" style={{ fontSize: 12 }}>{h.error}</span>}
                      <button className="btn sm" onClick={() => handleRetry(h.file)}>{I.retry}재시도</button>
                    </div>
                  )}
                  {h.status === "uploaded" && h.url && (
                    <div className="row gap-8" style={{ marginTop: 2, fontSize: 12 }}>
                      <span className="muted mono" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.url}</span>
                      {h.date && <><span className="muted">·</span><span className="muted">{h.date}</span></>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Frame thumbnail (OCR edit screen) ────────────────────────────────────────

function FrameThumb({ bridge, detId, size }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!bridge) return;
    bridge.get_result_frame_url(detId, (u) => setUrl(u || null));
  }, [bridge, detId]);
  if (!url) return <span className="muted-2" style={{ fontSize: 12 }}>-</span>;
  const w = size === "lg" ? 280 : 120;
  const h = size === "lg" ? 168 : 68;
  return (
    <img src={url} alt="" onClick={() => bridge && bridge.open_result_frame(detId)} style={{
      width: w, height: h, objectFit: "contain",
      borderRadius: 4, background: "var(--surface-2)", display: "block",
      cursor: "zoom-in",
    }} />
  );
}

// ── OCR edit screen ───────────────────────────────────────────────────────────

function ScreenOcrEdit({ bridge, ocrData, onConfirm }) {
  const [rows, setRows] = useState(() => ocrData.map(d => ({ ...d })));

  const inputSt = {
    background: "var(--surface-2)", border: "1px solid var(--border)",
    borderRadius: 4, padding: "3px 8px", fontSize: 12,
    color: "var(--fg)", fontFamily: "inherit", outline: "none",
    width: "100%", boxSizing: "border-box",
  };

  function update(id, field, value) {
    setRows(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));
  }

  if (ocrData.length === 0) {
    return (
      <div className="col" style={{ padding: "24px 28px", gap: 20 }}>
        <h1>곡 정보 편집</h1>
        <div className="card card-pad" style={{ textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
          OCR 데이터가 없습니다. 파이프라인을 실행하면 결과가 여기에 표시됩니다.
        </div>
      </div>
    );
  }

  return (
    <div className="col" style={{ padding: "24px 28px", gap: 20 }}>
      <div className="row between" style={{ marginBottom: 4 }}>
        <div>
          <h1>곡 정보 편집</h1>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            OCR로 인식된 곡 정보를 확인하고 필요하면 수정하세요.
          </div>
        </div>
        <button
          className="btn lg"
          style={{ background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-fg)" }}
          onClick={() => onConfirm(rows)}
        >
          {I.play}확인 — 클립 생성 시작 ({rows.length})
        </button>
      </div>

      <div className="card" style={{ overflow: "auto" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: 40 }}>#</th>
              <th style={{ width: 90 }}>시각</th>
              <th style={{ width: 160 }}>레이팅</th>
              <th>곡명</th>
              <th style={{ width: 110 }}>난이도</th>
              <th style={{ width: 72 }}>레벨</th>
              <th style={{ width: 110 }}>달성률 (%)</th>
              <th style={{ width: 130 }}>결과화면</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id}>
                <td className="num muted" style={{ fontSize: 12 }}>{String(i + 1).padStart(2, "0")}</td>
                <td className="mono num" style={{ fontSize: 12 }}>{fmtSec(row.timestamp)}</td>
                <td>
                  {row.record_delta != null || row.new_record != null ? (
                    row.new_record
                      ? <div className="row gap-8" style={{ fontSize: 12.5 }}>
                          <span className="chip" style={{ fontWeight: 700, color: "var(--success)", whiteSpace: "nowrap" }}>{row.first_play ? "첫 기록" : "신기록"}</span>
                          {row.record_delta != null && <span className="delta up" title={row.record_exact === false ? "달성률과 MY BEST의 차이로 계산한 값" : undefined}>{row.record_exact === false ? "≈" : ""}+{Number(row.record_delta).toFixed(4)}%</span>}
                        </div>
                      : <span className="muted-2" style={{ fontSize: 12 }}>판독 못 함</span>
                  ) : (
                  <div className="row gap-8" style={{ fontSize: 12.5 }}>
                    <span className="num muted">{row.before}</span>
                    <span className="muted-2">→</span>
                    <span className="num" style={{ fontWeight: 700 }}>{row.after}</span>
                    <span className="delta up">+{row.change}</span>
                  </div>
                  )}
                </td>
                <td>
                  <input style={inputSt} value={row.song_title || ""}
                    onChange={e => update(row.id, "song_title", e.target.value || null)}
                    placeholder="곡명 없음" />
                </td>
                <td>
                  <input style={inputSt} value={row.difficulty || ""}
                    onChange={e => update(row.id, "difficulty", e.target.value || null)}
                    placeholder="-" />
                </td>
                <td>
                  <input style={inputSt} type="number" step="0.1"
                    value={row.internal_level ?? ""}
                    onChange={e => update(row.id, "internal_level", e.target.value ? parseFloat(e.target.value) : null)}
                    placeholder="-" />
                </td>
                <td>
                  <input style={inputSt} type="number" step="0.0001"
                    value={row.achievement ?? ""}
                    onChange={e => update(row.id, "achievement", e.target.value ? parseFloat(e.target.value) : null)}
                    placeholder="-" />
                </td>
                <td><FrameThumb bridge={bridge} detId={row.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="muted" style={{ fontSize: 12 }}>
        OCR 신뢰도가 낮거나 인식에 실패한 항목은 빈 칸으로 표시됩니다. 빈 칸은 곡 정보 없음으로 처리됩니다.
      </div>
    </div>
  );
}

// ── Settings screen ───────────────────────────────────────────────────────────

// ── Manual screen helpers ────────────────────────────────────────────────────

const ManualSection = ({ num, title, subtitle, children }) => (
  <div className="col gap-16">
    <div className="col gap-4">
      <div className="mono num" style={{ fontSize: 12, color: "var(--accent)", fontWeight: 700, letterSpacing: "0.08em" }}>SECTION {num}</div>
      <h2>{title}</h2>
      {subtitle && <div className="muted" style={{ fontSize: 13.5, marginTop: 2, lineHeight: 1.6 }}>{subtitle}</div>}
    </div>
    {children}
  </div>
);

const ManualStep = ({ n, children }) => (
  <div className="row gap-12" style={{ alignItems: "flex-start", padding: "7px 0" }}>
    <div style={{
      flexShrink: 0, width: 22, height: 22, borderRadius: "50%",
      background: "var(--fg)", color: "#fff",
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      fontSize: 12, fontWeight: 700, fontFamily: "var(--font-mono)",
      marginTop: 1,
    }}>{n}</div>
    <div style={{ flex: 1, fontSize: 13, lineHeight: 1.7, color: "var(--fg-2)" }}>{children}</div>
  </div>
);

const ManualNote = ({ kind = "info", children }) => {
  const map = {
    info:    { bg: "var(--info-soft)",    bd: "var(--info)",    icon: I.info },
    warn:    { bg: "var(--warning-soft)", bd: "var(--warning)", icon: I.warn },
    danger:  { bg: "var(--danger-soft)",  bd: "var(--danger)",  icon: I.xCircle },
    success: { bg: "var(--success-soft)", bd: "var(--success)", icon: I.check },
  }[kind];
  return (
    <div className="row gap-10" style={{
      padding: "11px 14px", background: map.bg,
      borderLeft: `3px solid ${map.bd}`,
      borderRadius: "var(--r-sm)", fontSize: 12.5,
      alignItems: "flex-start", lineHeight: 1.65,
    }}>
      <span style={{ flexShrink: 0, display: "inline-flex", marginTop: 3, color: map.bd }}>{map.icon}</span>
      <span style={{ color: "var(--fg-2)", flex: 1 }}>{children}</span>
    </div>
  );
};

const ManualCode = ({ children }) => (
  <code style={{
    fontFamily: "var(--font-mono)", fontSize: 12,
    padding: "1.5px 6px", background: "var(--surface-3)",
    borderRadius: 4, color: "var(--fg)", letterSpacing: 0,
  }}>{children}</code>
);

const ManualBlock = ({ children }) => (
  <pre style={{
    fontFamily: "var(--font-mono)", fontSize: 12,
    padding: "14px 16px", background: "#0b0d13", color: "#e3e4e8",
    borderRadius: "var(--r-md)", margin: 0, overflow: "auto", lineHeight: 1.7,
  }}>{children}</pre>
);

const ManualSubhead = ({ children }) => (
  <h3 style={{ marginTop: 8, fontSize: 14, fontWeight: 700 }}>{children}</h3>
);

const ManualLink = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer" style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 600 }}>{children}</a>
);

// ── Manual section content ───────────────────────────────────────────────────

const ManualSystem = () => (
  <ManualSection num="01" title="시스템 요구사항" subtitle="실행에 필요한 최소 / 권장 환경입니다.">
    <table className="tbl" style={{ background: "transparent" }}>
      <thead><tr>
        <th style={{ width: 110 }}>항목</th>
        <th>최소</th>
        <th>권장</th>
      </tr></thead>
      <tbody>
        <tr><td style={{ fontWeight: 700 }}>OS</td><td>Windows 10 64-bit</td><td>Windows 11 64-bit</td></tr>
        <tr><td style={{ fontWeight: 700 }}>Python</td><td>3.10 이상</td><td>3.11 이상</td></tr>
        <tr><td style={{ fontWeight: 700 }}>RAM</td><td>4 GB</td><td>8 GB 이상</td></tr>
        <tr><td style={{ fontWeight: 700 }}>GPU</td><td>— (CPU로도 동작)</td><td>DirectX 12 지원 GPU</td></tr>
        <tr><td style={{ fontWeight: 700 }}>브라우저</td><td>Firefox</td><td>Firefox</td></tr>
      </tbody>
    </table>
    <ManualNote kind="warn"><strong>현재 Windows 전용</strong>입니다. macOS · Linux는 지원하지 않습니다.</ManualNote>
    <ManualNote kind="info">GPU가 있으면 자동으로 사용합니다. NVIDIA · AMD · Intel 어느 쪽이든 되고 CUDA 설치가 필요 없습니다. GPU가 없으면 CPU로 동작하며 스캔이 느려집니다.</ManualNote>
  </ManualSection>
);

const ManualInstall = () => (
  <ManualSection num="02" title="최초 설치" subtitle="처음 한 번만 진행하세요.">
    <div style={{ fontSize: 13, lineHeight: 1.7, color: "var(--fg-2)" }}>
      <ManualCode>setup</ManualCode> 폴더 안의 <ManualCode>setup.bat</ManualCode> 파일을 더블클릭하면
      필요한 것을 순서대로 알아서 설치합니다.
    </div>
    <div className="col">
      <ManualStep n="1"><strong>Python</strong> — 없으면 자동으로 설치합니다.
        <ManualCode>Close this window and run setup.bat again</ManualCode> 메시지가 나오면
        창을 닫고 <strong>setup.bat을 한 번 더 실행</strong>하세요 (PATH 반영에 필요합니다)</ManualStep>
      <ManualStep n="2"><strong>Python 패키지</strong> — 용량이 커서 시간이 걸립니다</ManualStep>
      <ManualStep n="3"><strong>ffmpeg</strong></ManualStep>
      <ManualStep n="4"><strong>Tesseract OCR</strong></ManualStep>
      <ManualStep n="5"><ManualCode>Installation complete!</ManualCode> 메시지가 나오면 아무 키나 눌러 닫기</ManualStep>
    </div>
    <ManualNote kind="info">Python이 없고 winget도 없는 환경이면 <ManualLink href="https://www.python.org/downloads">python.org/downloads</ManualLink> 에서 직접 설치하세요. 설치 화면 맨 아래 <ManualCode>Add python.exe to PATH</ManualCode> 체크박스를 반드시 체크해야 합니다.</ManualNote>
  </ManualSection>
);

const ManualYoutube = () => (
  <ManualSection num="03" title="YouTube 로그인 설정" subtitle="yt-dlp가 Firefox 브라우저의 로그인 세션을 직접 읽어 사용합니다.">
    <div style={{ fontSize: 13, lineHeight: 1.7, color: "var(--fg-2)" }}>
      별도 파일 내보내기가 필요 없고, Firefox에 로그인만 되어 있으면 됩니다.
    </div>
    <div className="col">
      <ManualStep n="1"><strong>Firefox</strong> 브라우저를 설치합니다 (없을 경우)</ManualStep>
      <ManualStep n="2">Firefox에서 <strong>YouTube</strong>(youtube.com)에 접속해 Google 계정으로 <strong>로그인</strong></ManualStep>
      <ManualStep n="3">그것으로 끝입니다 — 프로그램이 알아서 쿠키를 읽습니다</ManualStep>
    </div>
  </ManualSection>
);

const ManualGoogle1 = () => (
  <ManualSection num="04" title="Google Cloud 설정" subtitle="본인 영상 확인과 자동 업로드에 필요합니다. 이 설정 없이는 프로그램을 시작할 수 없습니다.">
    <ManualSubhead>① Google Cloud 프로젝트 만들기</ManualSubhead>
    <div className="col">
      <ManualStep n="1"><ManualLink href="https://console.cloud.google.com">console.cloud.google.com</ManualLink> 접속</ManualStep>
      <ManualStep n="2">업로드에 사용할 YouTube 채널의 <strong>Google 계정으로 로그인</strong></ManualStep>
      <ManualStep n="3">화면 상단 왼쪽의 <strong>"프로젝트 선택"</strong> 드롭다운 클릭</ManualStep>
      <ManualStep n="4">오른쪽 상단 <strong>"새 프로젝트"</strong> 클릭</ManualStep>
      <ManualStep n="5">프로젝트 이름 <ManualCode>maimai</ManualCode> 입력 → <strong>만들기</strong> 클릭</ManualStep>
      <ManualStep n="6">생성 알림 후 <strong>"프로젝트 선택"</strong> 클릭</ManualStep>
    </div>

    <ManualSubhead>② YouTube Data API 활성화</ManualSubhead>
    <div className="col">
      <ManualStep n="1">햄버거 메뉴(☰) → <strong>"API 및 서비스"</strong> → <strong>"라이브러리"</strong></ManualStep>
      <ManualStep n="2">검색창에 <ManualCode>YouTube Data API v3</ManualCode> 입력 → 클릭</ManualStep>
      <ManualStep n="3">파란색 <strong>"사용 설정"</strong> 버튼 클릭</ManualStep>
    </div>

    <ManualSubhead>③ OAuth 동의 화면 설정</ManualSubhead>
    <div className="col">
      <ManualStep n="1"><strong>"API 및 서비스"</strong> → <strong>"OAuth 동의 화면"</strong></ManualStep>
      <ManualStep n="2"><strong>"외부"</strong> 선택 → <strong>"만들기"</strong></ManualStep>
      <ManualStep n="3">앱 이름 <ManualCode>maimai</ManualCode>, 본인 Gmail을 사용자 지원 / 개발자 연락처 이메일에 입력 → <strong>"저장 후 계속"</strong></ManualStep>
      <ManualStep n="4">범위 화면 그대로 <strong>"저장 후 계속"</strong></ManualStep>
      <ManualStep n="5">테스트 사용자 → <strong>"+ ADD USERS"</strong> → 본인 Gmail 추가 → <strong>"저장 후 계속"</strong></ManualStep>
    </div>
  </ManualSection>
);

const ManualGoogle2 = () => (
  <ManualSection num="05" title="client_secret.json 발급" subtitle="OAuth 클라이언트 파일을 다운로드하고 프로그램에 등록합니다.">
    <ManualSubhead>① OAuth 클라이언트 ID 만들기</ManualSubhead>
    <div className="col">
      <ManualStep n="1"><strong>"사용자 인증 정보"</strong> → <strong>"+ 사용자 인증 정보 만들기"</strong> → <strong>"OAuth 클라이언트 ID"</strong></ManualStep>
      <ManualStep n="2">애플리케이션 유형 <strong>"데스크톱 앱"</strong> 선택 → <strong>"만들기"</strong></ManualStep>
      <ManualStep n="3">팝업창에서 <strong>"JSON 다운로드"</strong> 클릭</ManualStep>
      <ManualStep n="4">파일 이름을 <ManualCode>client_secret.json</ManualCode> 으로 변경</ManualStep>
      <ManualStep n="5"><ManualCode>config/credentials/</ManualCode> 폴더 안에 복사</ManualStep>
    </div>

    <ManualSubhead>② 처음 실행 시 Google 로그인</ManualSubhead>
    <div className="col">
      <ManualStep n="1">프로그램을 처음 실행하면 브라우저가 자동으로 열림</ManualStep>
      <ManualStep n="2">Google 로그인 → <strong>"계속"</strong> → <strong>"YouTube에서 동영상 관리"</strong> 체크 → <strong>"계속"</strong></ManualStep>
      <ManualStep n="3">브라우저 닫으면 자동으로 진행됨</ManualStep>
    </div>
    <ManualNote kind="info">이후 실행부터는 로그인 창이 뜨지 않습니다. 업로드가 갑자기 안 되면 메인 화면 환경 점검 패널의 <strong>재인증</strong> 버튼을 클릭하세요.</ManualNote>
  </ManualSection>
);

const ManualRun = () => (
  <ManualSection num="06" title="매번 실행하는 법" subtitle="설치가 끝났다면 매번 이 흐름만 따르면 됩니다.">
    <div className="col">
      <ManualStep n="1"><ManualCode>maimai_clipper.exe</ManualCode> 더블클릭</ManualStep>
      <ManualStep n="2">GUI 창이 열리면:
        <ul style={{ margin: "6px 0 0", paddingLeft: 20, lineHeight: 1.85 }}>
          <li><strong>YouTube URL</strong> 입력 후 <strong>상태 확인</strong> — <span className="chip success">내 채널</span> 배지가 떠야 진행됩니다</li>
          <li><strong>분석 모드</strong> 선택 — <strong>레이팅 상승</strong>(기본) 또는 <strong>신기록</strong> (신기록 모드는 <strong>08 신기록 분석 모드</strong> 장 참고)</li>
          <li><strong>시작 레이팅</strong> 입력 (예: <ManualCode>14000</ManualCode>) — <strong>레이팅 상승 모드에서만</strong> 필요합니다 (신기록 모드에서는 입력칸이 잠깁니다)</li>
          <li><strong>시작 / 종료 시간</strong> 입력 (생략하면 전체 구간 분석)</li>
          <li><strong>자동 YouTube 업로드</strong> 토글 설정</li>
          <li><strong>시작</strong> 버튼 클릭</li>
        </ul>
      </ManualStep>
      <ManualStep n="3">스캔 완료 → <strong>스캔 결과</strong> 화면으로 자동 이동
        <ul style={{ margin: "6px 0 0", paddingLeft: 20, lineHeight: 1.85 }}>
          <li>감지된 항목이 표시됩니다 (레이팅 상승 모드: 오른 레이팅, 신기록 모드: MY BEST와 개선폭)</li>
          <li>오른쪽 상단의 <strong>전체 선택 / 해제</strong> 또는 체크박스로 선택</li>
          <li><strong>클립 생성 시작 (N)</strong> 버튼 → 다운로드 · 클립 커팅 · 업로드 진행</li>
          <li>OCR 결과가 틀렸다면 <strong>수정</strong> 버튼으로 직접 수정</li>
          <li>클립 생성 안 하려면 전체 해제 후 <strong>✕ 종료</strong> 버튼으로 닫기</li>
        </ul>
      </ManualStep>
    </div>
    <ManualNote kind="info"><strong>클립 화질:</strong> 곡 시작을 찾는 임시 영상은 360p지만, <strong>최종 클립은 1080p 60fps</strong>로 다시 받아서 만듭니다. 한 판(약 2.5분)에 약 100MB라서 파일이 크고 업로드도 오래 걸립니다. 1080p 받기에 실패하면 <strong>경고창</strong>이 뜨고 남은 클립은 720p로, 720p도 안 되면 360p로 이어서 진행합니다. 유튜브에 올린 직후에는 낮은 화질만 보이다가 처리가 끝나면 HD가 나옵니다.</ManualNote>
    <ManualNote kind="warn"><strong>본인 채널의 영상만 처리합니다.</strong> URL을 확인하면 영상의 채널과 로그인한 계정을 대조해, 다른 채널이면 시작이 막힙니다. <span className="chip warning">채널 확인 불가</span>가 뜨면 환경 점검의 <strong>재인증</strong>으로 로그인하세요.</ManualNote>
    <ManualNote kind="warn">라이브 모드에서는 분석 시작 전에 이미 진행 중인 플레이의 클립은 저장되지 않습니다. 녹화는 분석 시작 시점부터 이루어지므로, 반드시 플레이 전에 분석을 시작하세요.</ManualNote>
  </ManualSection>
);

const ManualLive = () => (
  <ManualSection num="07" title="라이브 모드 사용법" subtitle="실시간 방송 중 레이팅 상승을 감지해 클립을 자동으로 저장합니다.">
    <ManualNote kind="info">라이브 모드는 <strong>Phase 1 (수집)</strong>과 <strong>Phase 2 (처리)</strong>로 나뉩니다. 방송 중에 클립을 모으고, 방송 후에 선택·편집·업로드합니다.</ManualNote>
    <ManualSubhead>Phase 1 — 실시간 수집</ManualSubhead>
    <div className="col">
      <ManualStep n="1">YouTube 라이브 URL 입력 후 <strong>상태 확인</strong> → 시작 레이팅 입력 → <strong>시작</strong></ManualStep>
      <ManualStep n="2">레이팅 상승이 감지될 때마다 자동으로:
        <ul style={{ margin: "6px 0 0", paddingLeft: 20, lineHeight: 1.85 }}>
          <li>게임 시작 시점 역추적</li>
          <li>클립 파일 저장 (<ManualCode>highlights/_temp_live_*.mp4</ManualCode>)</li>
          <li>결과 화면 이미지 저장 (<strong>곡 정보 추출</strong> ON일 때)</li>
        </ul>
      </ManualStep>
      <ManualStep n="3">방송이 끝나면 <strong>■ 수집 중단</strong> 버튼 클릭</ManualStep>
    </div>
    <ManualNote kind="warn"><strong>■ 수집 중단</strong>은 전체 종료가 아닙니다. 수집을 멈추고 Phase 2로 넘어가는 버튼입니다. 완전히 종료하려면 Phase 2가 끝난 후 <strong>■ 중지</strong>를 누르세요.</ManualNote>
    <ManualSubhead>Phase 2 — 클립 선택 · 편집 · 업로드</ManualSubhead>
    <div className="col">
      <ManualStep n="4">수집 중단 후 <strong>스캔 결과</strong> 화면으로 자동 이동</ManualStep>
      <ManualStep n="5">저장할 클립을 체크박스로 선택 → <strong>클립 생성 시작</strong>
        <ul style={{ margin: "6px 0 0", paddingLeft: 20, lineHeight: 1.85 }}>
          <li>선택한 항목만 곡 정보 분석</li>
          <li>곡 정보가 틀렸다면 <strong>수정</strong>으로 직접 수정</li>
          <li>자동 업로드 ON이면 YouTube에 업로드</li>
        </ul>
      </ManualStep>
    </div>
    <ManualNote kind="info">방송 시작 전에 프로그램을 먼저 켜야 합니다. 분석 시작 이전에 진행된 플레이의 클립은 저장되지 않습니다.</ManualNote>
    <ManualNote kind="warn">시작을 누르면 <strong>시작 레이팅 확인창</strong>이 뜹니다. 값이 실제와 다르면 플레이가 하나도 감지되지 않은 채 끝나므로, 게임에 표시된 레이팅과 같은지 꼭 확인하세요.</ManualNote>
  </ManualSection>
);

const ManualRecord = () => (
  <ManualSection num="08" title="신기록 분석 모드" subtitle="결과 화면에서 MY BEST를 갱신한 판을 클립으로 만듭니다. 레이팅이 오르지 않은 판도 포함됩니다.">
    <ManualNote kind="info"><strong>레이팅 상승</strong> 모드는 레이팅 숫자가 오른 순간을, <strong>신기록</strong> 모드는 결과 화면의 MY BEST와 달성률을 읽어 판단합니다. 신버전처럼 판마다 레이팅 화면이 뜨지 않는 경우에도 쓸 수 있습니다.</ManualNote>
    <ManualSubhead>사용 방법</ManualSubhead>
    <div className="col">
      <ManualStep n="1">메인 화면의 <strong>분석 모드</strong>에서 <strong>신기록</strong>을 선택합니다. <strong>시작 레이팅</strong> 칸은 잠기며 입력하지 않아도 됩니다.</ManualStep>
      <ManualStep n="2">URL 확인 → (필요하면 시작 / 종료 시간) → <strong>시작</strong>. 스캔이 끝나면 신기록을 세운 판만 <strong>스캔 결과</strong>에 곡명 · 난이도 · 달성률과 함께 표시됩니다.</ManualStep>
      <ManualStep n="3">올릴 판을 체크하고 <strong>클립 생성 시작</strong>을 누릅니다. 이후 흐름(다운로드 · 클립 커팅 · 업로드)은 레이팅 상승 모드와 같습니다.</ManualStep>
    </div>
    <ManualSubhead>스캔 결과 화면 읽는 법</ManualSubhead>
    <table className="tbl" style={{ background: "transparent" }}>
      <thead><tr><th style={{ width: 170 }}>표시</th><th>의미</th></tr></thead>
      <tbody>
        <tr><td><strong>MY BEST → 신기록</strong> / <strong>+개선폭</strong></td><td>이전 최고 달성률에서 이번에 얼마나 올랐는지</td></tr>
        <tr><td><span className="chip success">첫 기록</span></td><td>그 채보를 처음 플레이한 판 (MY BEST가 0%). 신기록과 같이 목록에 올라옵니다</td></tr>
        <tr><td><strong>≈</strong> +개선폭</td><td>화면 숫자를 그대로 읽은 값이 아니라 달성률과 MY BEST의 차이로 <strong>계산해서 복원한 값</strong>. 사진과 대조해 보세요</td></tr>
        <tr><td><strong>판독 못 함</strong></td><td>신기록인지 읽지 못한 판. 지우지 않고 남겨 둡니다. <strong>수정</strong>과 결과 사진으로 직접 확인하세요</td></tr>
      </tbody>
    </table>
    <ManualNote kind="warn"><strong>인게임 화면이 작을수록 분석 능력이 떨어져 달성률 · 개선폭이 부정확할 수 있습니다.</strong> 모의 실험에서는 게임 화면 폭 700px까지는 정상이었지만 550px 부근에서 숫자가 한 자리 틀리는 경우가 생겼고, 400px 수준에서는 신뢰하기 어려웠습니다. 방송 화면이 작다면 <strong>≈</strong> 표시와 숫자를 꼭 확인하세요.</ManualNote>
    <ManualNote kind="warn">신기록 모드는 <strong>VOD 전용</strong>입니다. 라이브 URL을 확인하면 신기록 선택이 잠기고 레이팅 상승 모드로 진행됩니다.</ManualNote>
    <ManualNote kind="info">신기록 판은 레이팅 상승 판보다 많아서, 자동 업로드를 켜 두면 하루 10개 제한에 금방 걸립니다. 먼저 <strong>자동 YouTube 업로드를 끄고</strong> 클립만 만든 뒤, 하이라이트 화면의 업로드 대기 카드에서 올릴 클립을 골라 올리는 방법을 권장합니다.</ManualNote>
  </ManualSection>
);

const ManualJacket = () => (
  <ManualSection num="09" title="곡명 인식 방식" subtitle="결과 화면의 자켓 이미지를 곡 DB의 자켓과 대조해 곡을 식별합니다.">
    <ManualNote kind="info">별도 설정이나 API 키가 필요 없습니다. 첫 분석 시 자켓 이미지를 자동으로 내려받습니다.</ManualNote>
    <div className="col">
      <ManualStep n="1">결과 화면에서 자켓 영역을 잘라 곡 DB의 자켓 <strong>1,600여 장</strong>과 대조</ManualStep>
      <ManualStep n="2">일치도가 충분히 높고 2등과 차이가 크면 그대로 확정</ManualStep>
      <ManualStep n="3">자켓이 비슷한 곡끼리 접전이면 <strong>곡명 OCR</strong>로 후보를 가림</ManualStep>
      <ManualStep n="4">일치하는 자켓이 없으면 <strong>미등록 곡</strong>으로 처리 (곡 DB에 아직 없는 신곡)</ManualStep>
    </div>
    <ManualNote kind="info">자켓 인덱스는 <ManualCode>cache/jacket_index.npz</ManualCode>에 저장됩니다(약 2.5MB). 곡 DB에 신곡이 추가되면 환경 점검 패널의 <strong>자켓 인덱스</strong> 항목에 알림이 뜨고, <strong>업데이트</strong> 버튼으로 새 곡의 자켓만 받을 수 있습니다.</ManualNote>
    <ManualNote kind="warn">우타게(宴会場) 보면은 레이팅에 반영되지 않아 인식 대상에서 제외됩니다.</ManualNote>
  </ManualSection>
);

const ManualCreds = () => (
  <ManualSection num="10" title="config/credentials 폴더에 있어야 하는 파일">
    <table className="tbl" style={{ background: "transparent" }}>
      <thead><tr>
        <th style={{ width: 200 }}>파일 이름</th>
        <th>설명</th>
        <th style={{ width: 120 }}>갱신</th>
      </tr></thead>
      <tbody>
        <tr>
          <td><ManualCode>client_secret.json</ManualCode></td>
          <td>Google API 인증 (본인 영상 확인 + 업로드)</td>
          <td><span className="chip">한 번만</span></td>
        </tr>
        <tr>
          <td><ManualCode>youtube_token.json</ManualCode></td>
          <td>자동 생성됨</td>
          <td><span className="chip success">자동 갱신</span></td>
        </tr>
      </tbody>
    </table>
  </ManualSection>
);

const ManualErrors1 = () => (
  <ManualSection num="11" title="오류가 날 때 — 환경 점검" subtitle="프로그램 시작 시 9개 항목을 자동으로 확인합니다.">
    <ManualNote kind="info">프로그램 시작 시 <strong>환경 점검</strong>이 자동 실행됩니다. ffmpeg · Tesseract OCR · YOLO 모델 · YouTube 로그인 · Google 인증 파일 · 자켓 인덱스 · yt-dlp · maimai DB · GPU 9개 항목을 확인합니다.</ManualNote>
    <table className="tbl" style={{ background: "transparent" }}>
      <thead><tr>
        <th>항목</th>
        <th style={{ width: 90 }}>분류</th>
        <th>시작 버튼 영향</th>
      </tr></thead>
      <tbody>
        <tr><td style={{ fontWeight: 600 }}>ffmpeg</td><td><span className="chip danger">필수</span></td><td>오류 시 시작 불가</td></tr>
        <tr><td style={{ fontWeight: 600 }}>Tesseract OCR</td><td><span className="chip danger">필수</span></td><td>오류 시 시작 불가</td></tr>
        <tr><td style={{ fontWeight: 600 }}>YOLO 모델</td><td><span className="chip danger">필수</span></td><td>오류 시 시작 불가</td></tr>
        <tr><td style={{ fontWeight: 600 }}>YouTube 로그인</td><td><span className="chip danger">필수</span></td><td>오류 시 시작 불가</td></tr>
        <tr><td style={{ fontWeight: 600 }}>Google 인증 파일</td><td><span className="chip danger">필수</span></td><td>본인 영상 확인에 필요</td></tr>
        <tr><td style={{ fontWeight: 600 }}>자켓 인덱스</td><td><span className="chip warning">조건부</span></td><td>곡 정보 추출 ON일 때만 필수</td></tr>
        <tr><td style={{ fontWeight: 600 }}>yt-dlp</td><td><span className="chip danger">필수</span></td><td>새 버전 알림 시 <strong>업데이트</strong> 클릭</td></tr>
        <tr><td style={{ fontWeight: 600 }}>maimai DB</td><td><span className="chip warning">조건부</span></td><td>곡 정보 추출 ON일 때만 필수</td></tr>
        <tr><td style={{ fontWeight: 600 }}>GPU 가속</td><td><span className="chip">선택</span></td><td>없어도 시작 가능 (CPU 동작)</td></tr>
      </tbody>
    </table>
  </ManualSection>
);

const ManualErrors2 = () => (
  <ManualSection num="12" title="오류가 날 때 — 해결법" subtitle="흔한 오류와 해결 방법입니다.">
    <table className="tbl" style={{ background: "transparent" }}>
      <thead><tr>
        <th style={{ width: "45%" }}>오류</th>
        <th>해결법</th>
      </tr></thead>
      <tbody>
        <tr><td>ffmpeg / Tesseract 오류</td><td><ManualCode>setup/setup.bat</ManualCode> 다시 실행</td></tr>
        <tr><td>YOLO 모델 오류</td><td><ManualCode>best_nano.onnx</ManualCode> 파일이 프로젝트 루트에 있는지 확인</td></tr>
        <tr><td>YouTube 로그인 경고</td><td>Firefox에서 youtube.com에 로그인했는지 확인</td></tr>
        <tr><td>Google 인증 파일 경고</td><td><ManualCode>config/credentials/client_secret.json</ManualCode> 준비 여부 확인</td></tr>
        <tr><td>자켓 인덱스 오류</td><td>인터넷 연결 확인 (자켓 다운로드에 필요). 첫 분석 시 자동으로 다시 시도합니다</td></tr>
        <tr><td>yt-dlp 새 버전 알림</td><td><strong>업데이트</strong> 클릭 후 프로그램 재시작</td></tr>
        <tr><td>다른 채널 영상이라고 나옴</td><td>업로드에 사용할 계정으로 로그인했는지 확인. 본인 채널 영상만 처리됩니다</td></tr>
        <tr><td>"Sign in to confirm you're not a bot"</td><td>Firefox에서 YouTube 로그인 확인</td></tr>
        <tr><td>곡 정보가 표시되지 않음</td><td><strong>곡 정보 추출</strong> 토글 ON 확인</td></tr>
        <tr><td>신기록 모드에서 "판독 못 함"이 뜸</td><td>방송 화면이 작거나 흐릴 때 생깁니다. <strong>수정</strong>과 결과 사진으로 직접 확인하세요</td></tr>
        <tr><td>신기록 모드에서 달성률이 화면과 다름</td><td><strong>≈</strong>가 붙은 판은 계산으로 복원한 값입니다. 사진과 대조해 <strong>수정</strong>으로 고치세요</td></tr>
        <tr><td>YouTube 업로드 실패 / 인증 오류</td><td>환경 점검 패널의 <strong>재인증</strong> 클릭</td></tr>
        <tr><td>"1080p 다운로드에 실패했습니다" 경고창</td><td>해당 클립부터 720p(또는 360p)로 진행됩니다. 인터넷 연결을 확인하고, 계속되면 환경 점검에서 <strong>yt-dlp</strong>를 업데이트하세요. 이미 올라간 낮은 화질 영상은 삭제 후 다시 올려야 화질이 올라갑니다</td></tr>
        <tr><td>업로드가 몇 개 올라가다 멈춤</td><td>멈춘 클립은 <ManualCode>highlights/업로드_대기_목록.txt</ManualCode>에서 제목·설명을 복사해 YouTube Studio에서 직접 올릴 수 있습니다</td></tr>
        <tr><td>Python을 찾을 수 없음</td><td>Python 재설치 (PATH 체크 확인)</td></tr>
      </tbody>
    </table>
  </ManualSection>
);

// ── Manual screen ────────────────────────────────────────────────────────────

function ScreenManual({ setScreen }) {
  const SECTIONS = [
    { id: "system",   label: "시스템 요구사항",        num: "01", Comp: ManualSystem  },
    { id: "install",  label: "최초 설치",              num: "02", Comp: ManualInstall },
    { id: "youtube",  label: "YouTube 로그인",        num: "03", Comp: ManualYoutube },
    { id: "google1",  label: "Google Cloud 설정",     num: "04", Comp: ManualGoogle1 },
    { id: "google2",  label: "client_secret.json 발급", num: "05", Comp: ManualGoogle2 },
    { id: "run",      label: "매번 실행하기",           num: "06", Comp: ManualRun     },
    { id: "live",     label: "라이브 모드",             num: "07", Comp: ManualLive    },
    { id: "record",   label: "신기록 분석 모드",         num: "08", Comp: ManualRecord  },
    { id: "jacket",   label: "곡명 인식 방식",           num: "09", Comp: ManualJacket  },
    { id: "creds",    label: "credentials 파일",       num: "10", Comp: ManualCreds   },
    { id: "errors1",  label: "오류 해결 — 환경 점검",    num: "11", Comp: ManualErrors1 },
    { id: "errors2",  label: "오류 해결 — 해결법",      num: "12", Comp: ManualErrors2 },
  ];

  const [active, setActive] = useState("system");
  const idx     = SECTIONS.findIndex(s => s.id === active);
  const current = SECTIONS[idx];
  const Body    = current.Comp;
  const prev    = idx > 0 ? SECTIONS[idx - 1] : null;
  const next    = idx < SECTIONS.length - 1 ? SECTIONS[idx + 1] : null;

  useEffect(() => {
    function onKey(e) {
      if (e.key === "ArrowLeft"  && prev) setActive(prev.id);
      if (e.key === "ArrowRight" && next) setActive(next.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next]);

  return (
    <div className="col" style={{ padding: "24px 28px" }}>
      <div style={{ marginBottom: 20 }}>
        <h1>사용설명서</h1>
        <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
          처음 설치부터 매번 실행, 오류 해결까지
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 28, alignItems: "flex-start" }}>
        {/* TOC */}
        <nav className="col" style={{ position: "sticky", top: 24, gap: 2 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", padding: "0 12px 8px", letterSpacing: "0.08em" }}>
            목차
          </div>
          {SECTIONS.map(s => {
            const isActive = active === s.id;
            return (
              <button key={s.id} onClick={() => setActive(s.id)} className="row gap-10" style={{
                width: "100%", padding: "9px 14px",
                border: 0, background: isActive ? "var(--surface-2)" : "transparent",
                color: isActive ? "var(--fg)" : "var(--fg-2)",
                borderRadius: "var(--r-md)", cursor: "pointer",
                fontFamily: "inherit", fontSize: 13,
                fontWeight: isActive ? 700 : 500,
                textAlign: "left", alignItems: "center",
              }}>
                <span className="mono num" style={{
                  fontSize: 12,
                  color: isActive ? "var(--accent-ink)" : "var(--muted-2)",
                  fontWeight: 700, letterSpacing: "0.06em", flexShrink: 0,
                }}>{s.num}</span>
                <span className="grow" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Content */}
        <div className="card" style={{ padding: "30px 36px", maxWidth: 780 }}>
          <Body />

          {/* Prev / Next */}
          <div className="row between" style={{ marginTop: 36, paddingTop: 20, borderTop: "1px solid var(--border)" }}>
            {prev ? (
              <button className="btn ghost" onClick={() => setActive(prev.id)} style={{ height: 50, padding: "0 16px" }}>
                <div className="col" style={{ alignItems: "flex-start", gap: 2, lineHeight: 1.2 }}>
                  <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>← 이전</span>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{prev.label}</span>
                </div>
              </button>
            ) : <span />}
            {next ? (
              <button className="btn ghost" onClick={() => setActive(next.id)} style={{ height: 50, padding: "0 16px" }}>
                <div className="col" style={{ alignItems: "flex-end", gap: 2, lineHeight: 1.2 }}>
                  <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>다음 →</span>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{next.label}</span>
                </div>
              </button>
            ) : <span />}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── App root ──────────────────────────────────────────────────────────────────

function App() {
  const [bridge,         setBridge]         = useState(null);
  const [appVersion,     setAppVersion]     = useState("");
  const [screen,         setScreen]         = useState("main");
  const [scanStatus,     setScanStatus]     = useState("idle");
  const [vodInfo,        setVodInfo]        = useState(null);
  const [log,            setLog]            = useState([]);
  const [detections,     setDetections]     = useState([]);
  const [highlights,     setHighlights]     = useState([]);
  const [pending,        setPending]        = useState([]);   // 이전 실행에서 남은 업로드 대기 클립
  const [updateInfo,     setUpdateInfo]     = useState(null);  // 새 버전이 있을 때만 채워진다
  const [phaseInfo,      setPhaseInfo]      = useState(null);
  const [envCheckItems,  setEnvCheckItems]  = useState(ENV_CHECK_INITIAL);
  const [errorBanner,    setErrorBanner]    = useState(null);
  const [autoUpload,     setAutoUpload]     = useState(true);
  const [songOcr,        setSongOcr]        = useState(true);
  const [ocrData,        setOcrData]        = useState([]);
  const [ocrReady,       setOcrReady]       = useState(false);
  const [clipSelect,     setClipSelect]     = useState(true);
  const [ocrEdit,        setOcrEdit]        = useState(true);
  const [recordMode,     setRecordMode]     = useState(false);
  const [scanWarnings,   setScanWarnings]   = useState([]);   // TRACK 번호가 건너뛴 구간 (판을 놓쳤을 수 있음)
  const [qualityWarn,    setQualityWarn]    = useState(null); // 고화질 다운로드 실패 → 낮은 화질로 진행 ({from, to, clip, reason})
  const settingsLoadedRef                   = useRef(false);
  const qualityRef                          = useRef(null);
  // 고를 게 있는 창(ask)은 Esc로 닫지 않는다 — 시간이 지나면 낮은 화질로 진행된다
  useModalFocus(!!qualityWarn, qualityRef, qualityWarn && !qualityWarn.ask ? () => setQualityWarn(null) : null);

  useEffect(() => {
    if (!bridge || !settingsLoadedRef.current) return;
    bridge.save_settings(JSON.stringify({ clipSelect, ocrEdit, autoUpload, songOcr, recordMode }));
  }, [clipSelect, ocrEdit, autoUpload, songOcr, recordMode]);

  useEffect(() => {
    if (typeof qt === "undefined") {
      console.warn("QWebChannel not available (dev mode)");
      return;
    }
    new QWebChannel(qt.webChannelTransport, (channel) => {
      const b = channel.objects.bridge;
      setBridge(b);

      if (b.get_version) b.get_version(v => setAppVersion(v));

      // 업로드 대기 클립 — 시작할 때와 분석·업로드가 끝날 때마다 폴더에서 다시 읽는다.
      // 실패 표시는 같은 파일이 다시 읽혀도 유지한다.
      const reloadPending = () => {
        if (!b.list_pending_uploads) return;
        b.list_pending_uploads((json) => {
          let list = [];
          try { list = JSON.parse(json); } catch { return; }
          setPending(prev => list.map(n => {
            const old = prev.find(p => p.file === n.file);
            return old && old.status === "failed" ? { ...n, status: "failed", error: old.error } : n;
          }));
        });
      };
      reloadPending();
      if (b.pending_changed) b.pending_changed.connect(reloadPending);

      // 새 버전 알림 — 조회에 실패하거나 최신이면 아무것도 오지 않는다
      if (b.app_update_result) b.app_update_result.connect((json) => setUpdateInfo(JSON.parse(json)));
      if (b.check_app_update) b.check_app_update();

      b.status_result.connect((json) => setVodInfo(JSON.parse(json)));
      b.status_error.connect((msg)  => setVodInfo({ error: msg }));

      b.log_line.connect((json) => setLog(prev => {
        const next = [...prev, JSON.parse(json)];
        return next.length > 1000 ? next.slice(-1000) : next;   // 장시간 세션 렌더 성능 (A-27)
      }));

      b.detection_added.connect((json)  => setDetections(prev => [...prev, JSON.parse(json)]));
      b.detection_updated.connect((json) => {
        const upd = JSON.parse(json);
        setDetections(prev => prev.map(d => d.id === upd.id ? { ...d, ...upd } : d));
      });
      b.highlight_added.connect((json)  => setHighlights(prev => [...prev, JSON.parse(json)]));
      b.highlight_updated.connect((json) => {
        const upd = JSON.parse(json);
        setHighlights(prev => prev.map(h => h.file === upd.file ? { ...h, ...upd } : h));
        setPending(prev => prev.map(p => p.file === upd.file ? { ...p, status: upd.status, progress: upd.progress, error: upd.error } : p));
      });

      b.phase_update.connect((json) => setPhaseInfo(JSON.parse(json)));

      b.scan_finished.connect(() => {
        reloadPending();
        setScanStatus(prev => prev === "scan_done" ? prev : "done");
        setPhaseInfo(null);
        setScreen("scan");
      });
      b.scan_warning.connect((json) => setScanWarnings(prev => [...prev, JSON.parse(json)]));
      b.quality_warning.connect((json) => setQualityWarn(JSON.parse(json)));   // 실패할 때마다 들어온다 (ask 면 사용자 선택을 기다리는 중)
      b.quality_resolved.connect(() => setQualityWarn(null));                  // 시간 초과로 자동 진행되면 창을 닫는다
      b.scan_done.connect(() => { setScanStatus("scan_done"); setScreen("scan"); });
      b.pipeline_error.connect((msg) => {
        reloadPending();
        setScanStatus("error");
        setPhaseInfo(null);
        setErrorBanner(prev => prev === msg ? prev : msg);
      });
      b.pipeline_stopped.connect(() => { reloadPending(); setScanStatus("idle"); setPhaseInfo(null); });

      b.env_check_result.connect((json) => setEnvCheckItems(JSON.parse(json)));
      b.run_env_check();

      b.ocr_ready.connect((json) => {
        const payload = JSON.parse(json);
        setOcrData(payload);
        setDetections(prev => {
          const idMap = {};
          payload.forEach(p => { idMap[p.id] = p; });
          return prev.map(d => {
            const ocr = idMap[d.id];
            if (!ocr) return d;
            return {
              ...d,
              song_title:     ocr.song_title     != null ? ocr.song_title     : d.song_title,
              difficulty:     ocr.difficulty     != null ? ocr.difficulty     : d.difficulty,
              achievement:    ocr.achievement    != null ? ocr.achievement    : d.achievement,
              rank:           ocr.rank           != null ? ocr.rank           : d.rank,
              internal_level: ocr.internal_level != null ? ocr.internal_level : d.internal_level,
              chart_type:     ocr.chart_type     != null ? ocr.chart_type     : d.chart_type,
            };
          });
        });
        setOcrReady(true);
        setScreen("scan");
      });
      b.load_settings((settingsJson) => {
        const s = JSON.parse(settingsJson);
        setClipSelect(s.clipSelect !== undefined ? !!s.clipSelect : true);
        setOcrEdit(s.ocrEdit     !== undefined ? !!s.ocrEdit     : true);
        if (s.autoUpload !== undefined) setAutoUpload(!!s.autoUpload);
        if (s.songOcr    !== undefined) setSongOcr(!!s.songOcr);
        if (s.recordMode !== undefined) setRecordMode(!!s.recordMode);
        settingsLoadedRef.current = true;
      });
    });
  }, []);

  function handleRecheck() {
    if (!bridge) return;
    setEnvCheckItems(ENV_CHECK_INITIAL);
    bridge.run_env_check();
  }

  function handleStartClipping(selectedIds) {
    if (!bridge || selectedIds.size === 0) return;
    setOcrData([]);
    setOcrReady(false);
    setQualityWarn(null);
    setScanStatus("running");
    bridge.start_clipping(JSON.stringify({ ids: Array.from(selectedIds), songOcr }));
    setScreen("main");
  }

  function handleConfirmOcr(editedRows) {
    if (!bridge) return;
    bridge.confirm_ocr(JSON.stringify(editedRows));
    setOcrReady(false);
    setOcrData([]);
    setScreen("main");
    setScanStatus("running");
  }

  function handleQuit() {
    if (bridge) bridge.quit_app();
  }

  // 다운로드 완료 → 스캔 결과 화면 자동 이동
  useEffect(() => {
    if (phaseInfo?.phase === "cut") setScreen("scan");
  }, [phaseInfo?.phase]);

  // 탭 타이틀 업데이트
  useEffect(() => {
    const labels = { main: "메인", scan: "스캔 결과", highlights: "하이라이트", ocr_edit: "곡 정보 편집", manual: "사용설명서" };
    document.title = `maimai.clipper · ${labels[screen] || screen}`;
  }, [screen]);

  return (
    <div className="mm" style={{ display: "flex", height: "100%", background: "var(--bg)" }}>
      {qualityWarn && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 1100, background: "rgba(0,0,0,0.55)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <div ref={qualityRef} tabIndex={-1} className="card col" style={{ padding: "24px 28px", gap: 12, width: 460 }}
               role="alertdialog" aria-modal="true" aria-labelledby="quality-title">
            <div id="quality-title" style={{ fontSize: 15, fontWeight: 700, color: "var(--warning)", display: "flex", alignItems: "center", gap: 6 }}>{I.warn}{qualityWarn.from}p 다운로드에 실패했습니다</div>
            <div style={{ fontSize: 13, lineHeight: 1.8, color: "var(--fg-2)" }}>
              {qualityWarn.ask
                ? <>클립 <strong>{qualityWarn.clip}번</strong>을 {qualityWarn.from}p로 받지 못했습니다. 다시 시도하거나 <strong>{qualityWarn.to}p</strong>로 진행할 수 있습니다.
                    {qualityWarn.to === 360 && <> 360p는 곡 시작을 찾은 임시 영상으로 만든 클립이라 화질이 낮습니다.</>}</>
                : <>
                    {qualityWarn.clip > 1
                      ? <>클립 <strong>{qualityWarn.clip}번</strong>부터 </>
                      : <>이번 클립부터 </>}
                    <strong>{qualityWarn.to}p</strong>로 이어서 진행합니다.
                    {qualityWarn.to === 360 && <> 720p도 받지 못해 곡 시작을 찾은 <strong>360p 영상으로 클립을 만듭니다</strong>. 화질이 낮습니다.</>}
                  </>}
              {qualityWarn.clip > 1 && <><br />앞의 {qualityWarn.clip - 1}개 클립은 {qualityWarn.from}p로 이미 만들었습니다.</>}
            </div>
            {qualityWarn.reason && (
              <div className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>원인: {qualityWarn.reason}</div>
            )}
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>
              인터넷 연결을 확인하고, 계속 실패하면 메인 화면 환경 점검에서 <strong>yt-dlp</strong>를 업데이트해 보세요.<br />
              {qualityWarn.ask
                ? <>선택할 때까지 클립 만들기가 <strong>잠시 멈춰 있습니다</strong>. {Math.round((qualityWarn.timeout || 180) / 60)}분 안에 선택하지 않으면 {qualityWarn.to}p로 진행합니다.</>
                : <>진행은 멈추지 않습니다.</>}
            </div>
            <div className="row gap-8" style={{ justifyContent: "flex-end", marginTop: 4 }}>
              {qualityWarn.ask ? (
                <>
                  <button className="btn" onClick={() => { bridge && bridge.answer_quality("lower"); setQualityWarn(null); }}>
                    {qualityWarn.to}p로 진행
                  </button>
                  <button className="btn primary" data-autofocus="true" onClick={() => { bridge && bridge.answer_quality("retry"); setQualityWarn(null); }}>
                    {qualityWarn.from}p 다시 시도
                  </button>
                </>
              ) : (
                <button className="btn primary" data-autofocus="true" onClick={() => setQualityWarn(null)}>확인</button>
              )}
            </div>
          </div>
        </div>
      )}

      <Sidebar
        screen={screen} setScreen={setScreen}
        scanStatus={scanStatus}
        detections={detections}
        highlights={highlights}
        phaseInfo={phaseInfo}
        appVersion={appVersion}
        updateInfo={updateInfo}
        onOpenUpdate={() => bridge && updateInfo && bridge.open_release_page(updateInfo.url)}
        pendingCount={pending.filter(p => !highlights.some(h => h.file === p.file)).length}
      />
      <main style={{ flex: 1, overflowY: "auto" }}>
        {screen === "main" && (
          <ScreenMain
            bridge={bridge}
            scanStatus={scanStatus} setScanStatus={setScanStatus}
            vodInfo={vodInfo} setVodInfo={setVodInfo}
            log={log} setLog={setLog}
            detections={detections} setDetections={setDetections}
            highlights={highlights} setHighlights={setHighlights}
            phaseInfo={phaseInfo} setPhaseInfo={setPhaseInfo}
            envCheckItems={envCheckItems}
            onRecheck={handleRecheck}
            errorBanner={errorBanner}
            setErrorBanner={setErrorBanner}
            clipSelect={clipSelect}
            setClipSelect={setClipSelect}
            ocrEdit={ocrEdit}
            setOcrEdit={setOcrEdit}
            autoUpload={autoUpload}
            setAutoUpload={setAutoUpload}
            songOcr={songOcr}
            setSongOcr={setSongOcr}
            recordMode={recordMode}
            setRecordMode={setRecordMode}
            setScanWarnings={setScanWarnings}
            setScreen={setScreen}
          />
        )}
        {screen === "scan" && (
          <ScreenScan
            bridge={bridge}
            detections={detections}
            canClip={scanStatus === "scan_done"}
            onStartClipping={handleStartClipping}
            onQuit={handleQuit}
            clipSelect={clipSelect}
            ocrReady={ocrReady}
            onConfirmOcr={handleConfirmOcr}
            phaseInfo={phaseInfo}
            scanWarnings={scanWarnings}
          />
        )}
        {screen === "highlights" && (
          <ScreenHighlights
            bridge={bridge}
            highlights={highlights} setHighlights={setHighlights}
            pending={pending.filter(p => !highlights.some(h => h.file === p.file))}
            setPending={setPending}
            busy={scanStatus === "running"}
          />
        )}
        {screen === "ocr_edit" && (
          <ScreenOcrEdit
            bridge={bridge}
            ocrData={ocrData}
            onConfirm={handleConfirmOcr}
          />
        )}
        {screen === "manual" && <ScreenManual setScreen={setScreen} />}
      </main>
    </div>
  );
}

// 손상된 페이로드/렌더 예외 하나로 트리 전체가 언마운트되어 흰 화면이 되는 것을 방지
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("UI 오류:", error, info); }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, color: "var(--fg)" }}>
          <h3>화면 오류가 발생했습니다</h3>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, color: "var(--muted)" }}>
            {String(this.state.error)}
          </pre>
          <button onClick={() => this.setState({ error: null })}
                  style={{ marginTop: 12, padding: "6px 14px", cursor: "pointer" }}>
            다시 시도
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<ErrorBoundary><App /></ErrorBoundary>);
