import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_FRAMES,
  SHEET_SIZE,
  getCellSize,
  getGridSize,
  makeDiscordFileName,
  makeFileName,
  nextPreviewIndex,
  type FitMode,
  type PlaybackMode,
} from "./lib";
import { DISCORD_LIMIT_BYTES, createDiscordGif, type DiscordGifResult } from "./discord";

type Frame = {
  id: string;
  name: string;
  url: string;
};

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function createId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("画像を読み込めませんでした。"));
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNGを生成できませんでした。"));
    }, "image/png");
  });
}

function drawContainedImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  cellSize: number,
  fit: FitMode,
  paddingPercent: number,
) {
  const padding = cellSize * (paddingPercent / 100);
  const available = Math.max(1, cellSize - padding * 2);
  const scale = fit === "cover"
    ? Math.max(available / image.naturalWidth, available / image.naturalHeight)
    : Math.min(available / image.naturalWidth, available / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  const drawX = x + (cellSize - drawWidth) / 2;
  const drawY = y + (cellSize - drawHeight) / 2;

  context.save();
  context.beginPath();
  context.rect(x, y, cellSize, cellSize);
  context.clip();
  context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  context.restore();
}

async function makeDemoFrames() {
  const palette = ["#d56f5a", "#dca252", "#79a28b", "#7394af", "#9b80ac", "#c27b8b", "#b7a563", "#6e9a99"];
  const result: Frame[] = [];

  for (let index = 0; index < palette.length; index += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d")!;
    const bob = Math.sin((index / palette.length) * Math.PI * 2) * 18;
    const blink = index === 3 || index === 4;

    context.clearRect(0, 0, 512, 512);
    context.fillStyle = palette[index];
    context.beginPath();
    context.arc(256, 258 + bob, 190, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#111210";
    context.lineWidth = 18;
    context.lineCap = "round";
    context.beginPath();
    if (blink) {
      context.moveTo(170, 230 + bob);
      context.lineTo(215, 230 + bob);
      context.moveTo(297, 230 + bob);
      context.lineTo(342, 230 + bob);
    } else {
      context.arc(193, 226 + bob, 13, 0, Math.PI * 2);
      context.moveTo(332, 226 + bob);
      context.arc(319, 226 + bob, 13, 0, Math.PI * 2);
    }
    context.stroke();
    context.beginPath();
    context.arc(256, 283 + bob, 76, 0.18, Math.PI - 0.18);
    context.stroke();
    const blob = await canvasToBlob(canvas);
    result.push({ id: createId(), name: `demo-${index + 1}.png`, url: URL.createObjectURL(blob) });
  }

  return result;
}

export default function App() {
  const [frames, setFrames] = useState<Frame[]>([]);
  const [fit, setFit] = useState<FitMode>("contain");
  const [padding, setPadding] = useState(4);
  const [fps, setFps] = useState(10);
  const [playback, setPlayback] = useState<PlaybackMode>("loop");
  const [baseName, setBaseName] = useState("MyEmoji");
  const [previewIndex, setPreviewIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [isGifExporting, setIsGifExporting] = useState(false);
  const [discordPreview, setDiscordPreview] = useState<{ result: DiscordGifResult; url: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const directionRef = useRef<1 | -1>(1);
  const framesRef = useRef<Frame[]>([]);

  const gridSize = getGridSize(frames.length);
  const cellSize = getCellSize(frames.length);
  const outputName = makeFileName(baseName, frames.length || 1, fps);
  const discordOutputName = makeDiscordFileName(baseName);
  const currentFrame = frames[Math.min(previewIndex, Math.max(0, frames.length - 1))];

  useEffect(() => {
    framesRef.current = frames;
  }, [frames]);

  useEffect(() => () => {
    framesRef.current.forEach((frame) => URL.revokeObjectURL(frame.url));
  }, []);

  useEffect(() => () => {
    if (discordPreview) URL.revokeObjectURL(discordPreview.url);
  }, [discordPreview]);

  useEffect(() => {
    setDiscordPreview(null);
  }, [frames, fit, padding, fps, playback]);

  useEffect(() => {
    directionRef.current = 1;
    setPreviewIndex(0);
  }, [frames.length, playback]);

  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setPreviewIndex((current) => {
        const next = nextPreviewIndex(current, directionRef.current, frames.length, playback);
        directionRef.current = next.direction;
        return next.index;
      });
    }, 1000 / fps);
    return () => window.clearInterval(timer);
  }, [fps, frames.length, isPlaying, playback]);

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    const validFiles = files.filter((file) => ALLOWED_TYPES.has(file.type));
    const available = MAX_FRAMES - framesRef.current.length;
    const accepted = validFiles.slice(0, Math.max(0, available));

    if (accepted.length === 0) {
      setMessage(available <= 0 ? "追加できるフレームは64枚までです。" : "PNG・JPEG・WebP画像を選んでください。");
      return;
    }

    const additions = accepted.map((file) => ({
      id: createId(),
      name: file.name,
      url: URL.createObjectURL(file),
    }));
    setFrames((current) => [...current, ...additions]);
    setMessage(
      accepted.length < validFiles.length || validFiles.length < files.length
        ? `${accepted.length}枚を追加しました。非対応形式または64枚を超える画像は除外しています。`
        : "",
    );
  }, []);

  const removeFrame = (id: string) => {
    setFrames((current) => {
      const target = current.find((frame) => frame.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return current.filter((frame) => frame.id !== id);
    });
  };

  const moveFrame = (index: number, offset: -1 | 1) => {
    setFrames((current) => {
      const nextIndex = index + offset;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const moveDraggedFrame = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    setFrames((current) => {
      const from = current.findIndex((frame) => frame.id === draggedId);
      const to = current.findIndex((frame) => frame.id === targetId);
      if (from < 0 || to < 0) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const clearFrames = () => {
    frames.forEach((frame) => URL.revokeObjectURL(frame.url));
    setFrames([]);
    setMessage("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (addInputRef.current) addInputRef.current.value = "";
  };

  const loadDemo = async () => {
    clearFrames();
    const demoFrames = await makeDemoFrames();
    setFrames(demoFrames);
    setBaseName("iruagaru-demo");
  };

  const renderSheet = useCallback(async () => {
    if (frames.length === 0) throw new Error("画像を追加してください。");
    const canvas = document.createElement("canvas");
    canvas.width = SHEET_SIZE;
    canvas.height = SHEET_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("お使いのブラウザでは画像を生成できません。");
    context.clearRect(0, 0, SHEET_SIZE, SHEET_SIZE);

    const images = await Promise.all(frames.map((frame) => loadImage(frame.url)));
    images.forEach((image, index) => {
      const column = index % gridSize;
      const row = Math.floor(index / gridSize);
      drawContainedImage(context, image, column * cellSize, row * cellSize, cellSize, fit, padding);
    });
    return canvasToBlob(canvas);
  }, [cellSize, fit, frames, gridSize, padding]);

  const downloadBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const saveBlob = async (blob: Blob, fileName: string) => {
    const file = new File([blob], fileName, { type: blob.type });
    const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const canShare = isAppleMobile
      && typeof navigator.share === "function"
      && (typeof navigator.canShare !== "function" || navigator.canShare({ files: [file] }));

    if (canShare) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    downloadBlob(blob, fileName);
  };

  const exportSheet = async () => {
    setIsExporting(true);
    setMessage("");
    try {
      const blob = await renderSheet();
      await saveBlob(blob, outputName);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setIsExporting(false);
    }
  };

  const generateDiscordGif = async () => {
    setIsGifExporting(true);
    setMessage("");
    try {
      const result = await createDiscordGif({
        urls: frames.map((frame) => frame.url),
        fps,
        playback,
        fit,
        padding,
      });
      setDiscordPreview({ result, url: URL.createObjectURL(result.blob) });
      if (!result.withinLimit) {
        setMessage("256KB未満まで自動圧縮できませんでした。元画像やフレーム数を減らして再度お試しください。");
      }
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setIsGifExporting(false);
    }
  };

  const formatBytes = (bytes: number) => `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;

  const sheetCells = useMemo(
    () => Array.from({ length: gridSize * gridSize }, (_, index) => frames[index] ?? null),
    [frames, gridSize],
  );

  return (
    <>
      <header className="site-header">
        <a href="https://tools.iruagaru.com/">IRUAGARU / TOOLS</a>
        <span>LOCAL PROCESSING</span>
      </header>

      <main>
        <section className="hero">
          <div>
            <p className="eyebrow">ANIMATED EMOJI / SPRITE SHEET</p>
            <h1><span>Emoji</span><span>Sheet</span></h1>
          </div>
          <div className="hero-copy">
            <p>表情やポーズの画像を順番に並べ、VRChat用の絵文字シートやDiscord用の動く絵文字にまとめます。</p>
            <p>画像はサーバーへ送信せず、ブラウザの中だけで処理します。</p>
          </div>
        </section>

        <section className="workspace" aria-label="絵文字シート作成">
          <div className="summary-row">
            <div><span>FRAMES</span><strong>{frames.length}</strong></div>
            <div><span>GRID</span><strong>{gridSize} × {gridSize}</strong></div>
            <div><span>CELL</span><strong>{cellSize}px</strong></div>
            <div><span>OUTPUT</span><strong>PNG / GIF</strong></div>
            <p>1枚は1×1、2–4枚は2×2、5–16枚は4×4、17–64枚は8×8へ自動で切り替わります。</p>
          </div>

          {frames.length === 0 ? (
            <div className="empty-state">
              <button
                className={`dropzone${isDraggingOver ? " is-over" : ""}`}
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(event) => { event.preventDefault(); setIsDraggingOver(true); }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDraggingOver(false);
                  addFiles(event.dataTransfer.files);
                }}
              >
                <span className="drop-index">01 / ADD FRAMES</span>
                <strong>画像を選ぶ</strong>
                <span>PNG・JPEG・WebP / 1〜64枚</span>
              </button>
              <input
                ref={fileInputRef}
                className="visually-hidden"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(event) => event.target.files && addFiles(event.target.files)}
              />
              <button className="demo-button" type="button" onClick={loadDemo}>サンプルで試す</button>
              {message && <p className="status-message" role="status">{message}</p>}
            </div>
          ) : (
            <div className="editor-grid">
              <section className="frames-panel">
                <div className="panel-heading">
                  <div><span>01</span><h2>フレーム</h2></div>
                  <button type="button" onClick={() => addInputRef.current?.click()} disabled={frames.length >= MAX_FRAMES}>＋ 追加</button>
                  <input
                    ref={addInputRef}
                    className="visually-hidden"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={(event) => event.target.files && addFiles(event.target.files)}
                  />
                </div>
                <div className="frame-list">
                  {frames.map((frame, index) => (
                    <article
                      className={`frame-row${draggedId === frame.id ? " is-dragging" : ""}`}
                      key={frame.id}
                      draggable
                      onDragStart={() => setDraggedId(frame.id)}
                      onDragEnd={() => setDraggedId(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => moveDraggedFrame(frame.id)}
                    >
                      <span className="drag-handle" aria-hidden="true">⠿</span>
                      <div className="frame-thumb checker"><img src={frame.url} alt="" /></div>
                      <div className="frame-info">
                        <strong>{String(index + 1).padStart(2, "0")}</strong>
                        <span title={frame.name}>{frame.name}</span>
                      </div>
                      <div className="frame-actions">
                        <button type="button" aria-label={`${index + 1}枚目を前へ`} onClick={() => moveFrame(index, -1)} disabled={index === 0}>↑</button>
                        <button type="button" aria-label={`${index + 1}枚目を後ろへ`} onClick={() => moveFrame(index, 1)} disabled={index === frames.length - 1}>↓</button>
                        <button className="remove" type="button" aria-label={`${index + 1}枚目を削除`} onClick={() => removeFrame(frame.id)}>×</button>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="frames-footer">
                  <button className="clear-button" type="button" onClick={clearFrames}>すべての画像を外す</button>
                </div>
              </section>

              <section className="preview-panel">
                <div className="panel-heading">
                  <div><span>02</span><h2>動きとシート</h2></div>
                  <span className="ready-state">READY / {frames.length} FRAMES</span>
                </div>
                <div className="preview-grid">
                  <div className="animation-preview checker">
                    {currentFrame && <img className={`fit-${fit}`} src={currentFrame.url} alt={`${previewIndex + 1}枚目のプレビュー`} style={{ padding: `${padding}%` }} />}
                    <span>{String(previewIndex + 1).padStart(2, "0")} / {String(frames.length).padStart(2, "0")}</span>
                  </div>
                  <div className="sheet-preview checker" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
                    {sheetCells.map((frame, index) => (
                      <div className="sheet-cell" key={`${frame?.id ?? "empty"}-${index}`}>
                        {frame && <img className={`fit-${fit}`} src={frame.url} alt="" style={{ padding: `${padding}%` }} />}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="transport">
                  <button type="button" onClick={() => setIsPlaying((value) => !value)}>{isPlaying ? "PAUSE" : "PLAY"}</button>
                  <input
                    aria-label="プレビュー位置"
                    type="range"
                    min="0"
                    max={Math.max(0, frames.length - 1)}
                    value={previewIndex}
                    onChange={(event) => { setPreviewIndex(Number(event.target.value)); setIsPlaying(false); }}
                  />
                  <span>{fps} FPS / {playback === "loop" ? "LOOP" : "PING-PONG"}</span>
                </div>

                <div className="settings">
                  <label>配置
                    <select value={fit} onChange={(event) => setFit(event.target.value as FitMode)}>
                      <option value="contain">全体を入れる</option>
                      <option value="cover">枠いっぱい</option>
                    </select>
                  </label>
                  <label>余白 {padding}%
                    <input type="range" min="0" max="20" value={padding} onChange={(event) => setPadding(Number(event.target.value))} />
                  </label>
                  <label>FPS
                    <input type="number" min="1" max="64" value={fps} onChange={(event) => setFps(Math.max(1, Math.min(64, Number(event.target.value) || 1)))} />
                  </label>
                  <label>再生
                    <select value={playback} onChange={(event) => setPlayback(event.target.value as PlaybackMode)}>
                      <option value="loop">ループ</option>
                      <option value="pingpong">往復</option>
                    </select>
                  </label>
                </div>

                <div className="export-name-row">
                  <label>ファイル名
                    <input value={baseName} maxLength={64} onChange={(event) => setBaseName(event.target.value)} />
                  </label>
                </div>
                <div className="export-options">
                  <article className="output-card">
                    <div className="output-card-copy">
                      <span>VRCHAT / SPRITE SHEET</span>
                      <h3>1024px PNG</h3>
                      <p>{outputName}</p>
                    </div>
                    <button className="export-button" type="button" onClick={exportSheet} disabled={isExporting}>
                      {isExporting ? "GENERATING…" : "PNGを保存"}
                    </button>
                  </article>

                  <article className="output-card output-card--discord">
                    <div className="discord-output-preview checker">
                      {discordPreview
                        ? <img src={discordPreview.url} alt="Discordアニメーション絵文字のプレビュー" />
                        : <span>GIF</span>}
                    </div>
                    <div className="output-card-copy">
                      <span>DISCORD / ANIMATED EMOJI</span>
                      <h3>128px GIF</h3>
                      {discordPreview ? (
                        <p className={discordPreview.result.withinLimit ? "size-ok" : "size-over"}>
                          {formatBytes(discordPreview.result.byteSize)} / 256 KB
                          <small>{discordPreview.result.frameCount} frames・約{discordPreview.result.effectiveFps.toFixed(1)} FPS・{discordPreview.result.colors} colors</small>
                        </p>
                      ) : (
                        <p>{discordOutputName}<small>256KB未満になるよう自動調整します。</small></p>
                      )}
                    </div>
                    {discordPreview?.result.withinLimit ? (
                      <button className="export-button" type="button" onClick={() => void saveBlob(discordPreview.result.blob, discordOutputName)}>GIFを保存</button>
                    ) : (
                      <button className="export-button" type="button" onClick={generateDiscordGif} disabled={isGifExporting}>
                        {isGifExporting ? "COMPRESSING…" : discordPreview ? "再生成" : "GIFを作る"}
                      </button>
                    )}
                  </article>
                </div>
                {message && <p className="status-message is-editor" role="status">{message}</p>}
              </section>
            </div>
          )}
        </section>

        <section className="instructions">
          <article><span>01 / ADD</span><h2>画像を入れる</h2><p>表情やポーズの画像を1〜64枚選びます。透過PNGもそのまま扱えます。</p></article>
          <article><span>02 / ORDER</span><h2>順番を整える</h2><p>ドラッグまたは矢印で並べ替え、FPSと再生方法を選んで動きを確認します。</p></article>
          <article><span>03 / EXPORT</span><h2>書き出す</h2><p>1024px透過PNGまたは128px GIFへ。iPhone／iPadでは共有シートから保存できます。</p></article>
        </section>

        <section className="about">
          <details>
            <summary>このツールと書き出し仕様について</summary>
            <p>VRChatのアニメーション絵文字向けスプライトシート仕様を参考にした非公式ツールです。2〜4フレームは2×2、5〜16フレームは4×4、17〜64フレームは8×8で配置します。ループ／往復は確認用で、実際の再生方法はVRChatへの登録時に設定してください。</p>
            <p>Discord用GIFは128×128px、256KB未満になるよう色数やフレーム数を自動調整します。読み込んだ画像と生成結果はサーバーへ送信しません。すべてお使いのブラウザ内で処理されます。</p>
            <p>GIF生成にはMITライセンスの <a href="https://github.com/mattdesl/gifenc" target="_blank" rel="noreferrer">gifenc</a> を使用しています。<a href="./licenses/gifenc-MIT.txt">ライセンス表記</a></p>
          </details>
        </section>
      </main>

      <footer>
        <span>EMOJI SHEET / IRUAGARU TOOLS</span>
        <a href="https://tools.iruagaru.com/">ALL TOOLS ↗</a>
      </footer>
    </>
  );
}
