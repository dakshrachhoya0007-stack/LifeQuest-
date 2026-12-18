import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  RotateCcw,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { RpgModalWrapper } from '../Motion/RpgMotionPrimitives';
import { Character2DAvatar } from '../Character/Character2DAvatar';
import { normalizeNitroProfile, resolveUserCustomAvatarUrl } from '../../data/nitroProfileThemes';

interface AvatarCropUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const PREVIEW_SIZE = 240;
const EXPORT_SIZE = 512;

export const AvatarCropUploadModal: React.FC<AvatarCropUploadModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    user,
    cosmeticsState,
    uploadProfileAvatar,
    removeProfileAvatar,
  } = useGame();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [hasImage, setHasImage] = useState(false);
  const [sourceMime, setSourceMime] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/webp');
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nitro = normalizeNitroProfile(user?.nitroProfile);
  const currentCustomAvatar = resolveUserCustomAvatarUrl(user);

  useEffect(() => {
    if (!isOpen) {
      setHasImage(false);
      loadedImageRef.current = null;
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setErrorMsg(null);
    }
  }, [isOpen]);

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.fillStyle = '#050609';
    ctx.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);

    const baseScale = Math.max(PREVIEW_SIZE / img.width, PREVIEW_SIZE / img.height);
    const scale = baseScale * zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const maxOffsetX = Math.max(0, (drawW - PREVIEW_SIZE) / 2);
    const maxOffsetY = Math.max(0, (drawH - PREVIEW_SIZE) / 2);

    const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX));
    const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY));
    const dx = (PREVIEW_SIZE - drawW) / 2 + clampedX;
    const dy = (PREVIEW_SIZE - drawH) / 2 + clampedY;

    ctx.drawImage(img, dx, dy, drawW, drawH);
  };

  useEffect(() => {
    if (hasImage) {
      redrawCanvas();
    }
  }, [hasImage, zoom, offsetX, offsetY]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    const normalizedType = (file.type || '').toLowerCase();
    const extValid = ALLOWED_EXTENSIONS.test(file.name || '');
    if (normalizedType ? !ALLOWED_MIME_TYPES.has(normalizedType) : !extValid) {
      setErrorMsg('Unsupported image format. Please choose a JPG, JPEG, PNG, or WebP picture.');
      return;
    }
    if (file.size === 0) {
      setErrorMsg('The selected image file is empty. Please choose another photo.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('File exceeds the 2 MB upload limit. Please pick a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setErrorMsg('Unable to read the selected image file. Please try again.');
    };
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setErrorMsg('Could not read the selected image.');
        return;
      }
      const img = new Image();
      img.onload = () => {
        loadedImageRef.current = img;
        const resolvedMime: 'image/png' | 'image/jpeg' | 'image/webp' =
          normalizedType === 'image/png' || (!normalizedType && /\.png$/i.test(file.name))
            ? 'image/png'
            : normalizedType === 'image/jpeg' ||
              normalizedType === 'image/jpg' ||
              (!normalizedType && /\.jpe?g$/i.test(file.name))
            ? 'image/jpeg'
            : 'image/webp';
        setSourceMime(resolvedMime);
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
        setHasImage(true);
      };
      img.onerror = () => {
        setErrorMsg('Selected file is corrupted or not a supported JPG/PNG/WebP image.');
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!hasImage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragStartRef.current;
    const img = loadedImageRef.current;
    if (!start || !img) return;
    const baseScale = Math.max(PREVIEW_SIZE / img.width, PREVIEW_SIZE / img.height);
    const scale = baseScale * zoom;
    const maxOffsetX = Math.max(0, (img.width * scale - PREVIEW_SIZE) / 2);
    const maxOffsetY = Math.max(0, (img.height * scale - PREVIEW_SIZE) / 2);
    setOffsetX(Math.max(-maxOffsetX, Math.min(maxOffsetX, start.ox + (e.clientX - start.x))));
    setOffsetY(Math.max(-maxOffsetY, Math.min(maxOffsetY, start.oy + (e.clientY - start.y))));
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const handleSaveCropped = async () => {
    const img = loadedImageRef.current;
    if (!img || busy) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = EXPORT_SIZE;
      exportCanvas.height = EXPORT_SIZE;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');

      const ratio = EXPORT_SIZE / PREVIEW_SIZE;
      const baseScale = Math.max(PREVIEW_SIZE / img.width, PREVIEW_SIZE / img.height);
      const scale = baseScale * zoom * ratio;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (EXPORT_SIZE - drawW) / 2 + offsetX * ratio;
      const dy = (EXPORT_SIZE - drawH) / 2 + offsetY * ratio;

      ctx.fillStyle = '#050609';
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const exportMime: 'image/png' | 'image/jpeg' | 'image/webp' = sourceMime;

      const dataUrl = exportCanvas.toDataURL(exportMime, 0.9);
      const blob = await new Promise<Blob | null>(resolve =>
        exportCanvas.toBlob(resolve, exportMime, 0.9)
      );

      if (!blob) throw new Error('Could not encode cropped image.');
      if (blob.size > MAX_UPLOAD_BYTES) {
        const fallbackUrl = exportCanvas.toDataURL('image/jpeg', 0.85);
        const fallbackBlob = await new Promise<Blob | null>(resolve =>
          exportCanvas.toBlob(resolve, 'image/jpeg', 0.85)
        );
        if (!fallbackBlob || fallbackBlob.size > MAX_UPLOAD_BYTES) {
          throw new Error('Cropped image exceeds 2 MB. Try zooming or a smaller source photo.');
        }
        const res = await uploadProfileAvatar({
          fileBlob: fallbackBlob,
          dataUrl: fallbackUrl,
          mimeType: 'image/jpeg',
        });
        if (!res.success) throw new Error(res.error || 'Failed to save profile picture.');
        onClose();
        return;
      }

      const res = await uploadProfileAvatar({
        fileBlob: blob,
        dataUrl,
        mimeType: exportMime,
      });
      if (!res.success) throw new Error(res.error || 'Failed to save profile picture.');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save profile picture.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await removeProfileAvatar();
    setBusy(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Could not remove profile picture.');
    } else {
      setHasImage(false);
      onClose();
    }
  };

  return (
    <RpgModalWrapper isOpen={isOpen} onClose={() => !busy && onClose()} panelClassName="w-full max-w-md">
      <div className="rounded-2xl bg-[#0B1018] border border-[#1C2935] text-[#F5F7FA] overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
        <div className="px-5 py-4 bg-[#111A24] border-b border-[#1C2935] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/40 flex items-center justify-center">
              <Camera className="w-4 h-4 text-[#00E5FF]" />
            </div>
            <div>
              <h2 className="font-['Space_Grotesk'] font-bold text-base text-[#F8FAFC]">
                Profile Picture
              </h2>
              <p className="text-[11px] text-[#94A3B8]">JPG, JPEG, PNG, or WebP · Max 2 MB</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-col items-center gap-3">
            {hasImage ? (
              <div className="relative rounded-2xl overflow-hidden border-2 border-[#00E5FF] bg-[#050609]">
                <canvas
                  ref={canvasRef}
                  width={PREVIEW_SIZE}
                  height={PREVIEW_SIZE}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className="block touch-none cursor-grab active:cursor-grabbing"
                />
                {/* Circular crop guide */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-[#00E5FF]/70 shadow-[0_0_0_999px_rgba(5,6,9,0.45)]"
                />
              </div>
            ) : (
              <div className="py-4 flex flex-col items-center gap-3">
                <Character2DAvatar
                  characterClass={user?.characterClass}
                  displayName={user?.characterName || user?.username}
                  appearance={cosmeticsState?.appearance}
                  customAvatarUrl={currentCustomAvatar}
                  nitroFrameId={nitro.frameId}
                  size="xl"
                />
                <p className="text-xs text-[#A3AFBF] text-center">
                  {currentCustomAvatar
                    ? 'Replace your uploaded photo or restore your default athlete emblem.'
                    : 'Upload a custom photo from your device to personalize your profile across LIFEQUEST.'}
                </p>
              </div>
            )}

            {hasImage && (
              <div className="w-full space-y-2 bg-[#050609] border border-[#1C2935] rounded-xl p-3">
                <div className="flex items-center justify-between text-[11px] text-[#A3AFBF]">
                  <span>Drag image to reposition</span>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setOffsetX(0);
                      setOffsetY(0);
                    }}
                    className="text-[#00E5FF] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>
                <div className="flex items-center gap-2.5">
                  <ZoomOut className="w-4 h-4 text-[#687586]" />
                  <input
                    type="range"
                    min={1}
                    max={2.6}
                    step={0.05}
                    value={zoom}
                    onChange={e => setZoom(Number(e.target.value))}
                    aria-label="Zoom profile picture"
                    className="flex-1 accent-[#00E5FF]"
                  />
                  <ZoomIn className="w-4 h-4 text-[#00E5FF]" />
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-[#FF5263]/12 border border-[#FF5263]/45 px-3 py-2 text-xs text-[#FF5263]">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-2.5 px-3.5 rounded-xl bg-[#131926] border border-[#222B3B] hover:border-[#3B82F6] text-xs font-semibold text-[#F8FAFC] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#3B82F6]" />
              {hasImage ? 'Choose Another Photo' : currentCustomAvatar ? 'Replace Photo' : 'Upload Photo'}
            </button>

            {currentCustomAvatar && !hasImage && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRemoveAvatar()}
                className="py-2.5 px-3.5 rounded-xl bg-[#EF4444]/12 border border-[#EF4444]/40 hover:bg-[#EF4444]/20 text-xs font-semibold text-[#EF4444] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Picture
              </button>
            )}

            {hasImage && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveCropped()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#3B82F6] hover:bg-[#60A5FA] text-white font-['Space_Grotesk'] font-black text-xs tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {busy ? 'SAVING...' : 'SAVE PHOTO'}
              </button>
            )}
          </div>
        </div>
      </div>
    </RpgModalWrapper>
  );
};
