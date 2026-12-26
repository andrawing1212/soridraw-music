// #1603 문의 스크린샷을 기기에서 WebP 로 다시 만든다. 캔버스에 새로 그리므로 원본의 EXIF(위치 등)는 남지 않는다.
import {
  SUPPORT_IMAGE_MAX_BYTES,
  SUPPORT_IMAGE_MAX_EDGE,
  SUPPORT_IMAGE_SOURCE_MAX_BYTES,
  SUPPORT_IMAGE_SOURCE_TYPES,
} from '../constants/supportInquiry';

const QUALITIES = [0.82, 0.7, 0.58, 0.46];
const SHRINK = 0.8;
const MIN_EDGE = 320;

/**
 * 캔버스가 WebP 를 만들 수 있는지. 지원하지 않는 브라우저(Safari 계열)는 PNG 를 돌려주므로 결과 형식으로 판정한다.
 * Rules 는 image/webp 만 받으므로, false 면 첨부 입력을 내놓지 않고 글 문의만 받는다.
 */
export function canEncodeWebp(createCanvas: () => Pick<HTMLCanvasElement, 'width' | 'height' | 'toDataURL'> = () => document.createElement('canvas')): boolean {
  try {
    const canvas = createCanvas();
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

export function fitSupportImage(width: number, height: number, maxEdge = SUPPORT_IMAGE_MAX_EDGE): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function findSupportImageProblem(file: { type: string; size: number }): string {
  if (!(SUPPORT_IMAGE_SOURCE_TYPES as readonly string[]).includes(file.type)) return 'JPG, PNG, WebP 이미지만 첨부할 수 있습니다.';
  if (file.size > SUPPORT_IMAGE_SOURCE_MAX_BYTES) return '10MB 이하의 이미지를 골라 주세요.';
  return '';
}

/** 화질을 낮추고, 그래도 크면 크기를 줄여 300KB 이하의 WebP 를 만든다. encode 는 캔버스 대신 주입할 수 있다. */
export async function encodeSupportImage(
  width: number,
  height: number,
  encode: (width: number, height: number, quality: number) => Promise<Blob | null>,
): Promise<Blob> {
  let size = fitSupportImage(width, height);
  for (;;) {
    for (const quality of QUALITIES) {
      const blob = await encode(size.width, size.height, quality);
      // WebP 인코딩을 지원하지 않는 브라우저는 PNG 를 돌려준다. Rules 가 거절하므로 여기서 멈춘다.
      if (!blob || blob.type !== 'image/webp') throw new Error('이 브라우저에서는 이미지를 첨부할 수 없습니다. 첨부 없이 보내 주세요.');
      if (blob.size <= SUPPORT_IMAGE_MAX_BYTES) return blob;
    }
    if (Math.max(size.width, size.height) <= MIN_EDGE) throw new Error('이미지를 충분히 줄이지 못했습니다. 다른 이미지를 골라 주세요.');
    size = fitSupportImage(size.width, size.height, Math.max(MIN_EDGE, Math.round(Math.max(size.width, size.height) * SHRINK)));
  }
}

export async function compressSupportImage(file: File): Promise<Blob> {
  const problem = findSupportImageProblem(file);
  if (problem) throw new Error(problem);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('이미지를 열지 못했습니다.');
  }
  try {
    const canvas = document.createElement('canvas');
    return await encodeSupportImage(bitmap.width, bitmap.height, (width, height, quality) => {
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('이미지 처리 기능을 사용할 수 없습니다.');
      context.drawImage(bitmap, 0, 0, width, height);
      return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    });
  } finally {
    bitmap.close();
  }
}
