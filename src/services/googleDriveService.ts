import { clearDriveAccessToken, getDriveAccessToken } from './googleDriveAuth.ts';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  thumbnailLink?: string;
  iconLink?: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'انتهت صلاحية جلسة Google Drive. يرجى إعادة تسجيل الدخول.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

function requireToken(): string {
  const token = getDriveAccessToken();
  if (!token) {
    throw new DriveAuthExpiredError('يرجى تسجيل الدخول بحساب Google للوصول إلى Google Drive.');
  }
  return token;
}

async function driveFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = requireToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(input, { ...init, headers });
  if (res.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthExpiredError();
  }
  return res;
}

export async function listDriveFiles(options: {
  query?: string;
  imagesOnly?: boolean;
  pageSize?: number;
} = {}): Promise<DriveFileItem[]> {
  const clauses = ['trashed = false'];
  if (options.imagesOnly) {
    clauses.push(
      "(mimeType contains 'image/' or mimeType = 'image/svg+xml' or name contains '.svg' or name contains '.png' or name contains '.jpg' or name contains '.jpeg')"
    );
  }
  if (options.query?.trim()) {
    const escaped = options.query.trim().replace(/'/g, "\\'");
    clauses.push(`name contains '${escaped}'`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(options.pageSize ?? 24),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,thumbnailLink,iconLink,size,modifiedTime,webViewLink)',
  });

  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`فشل جلب ملفات Google Drive (${res.status}): ${text.slice(0, 140)}`);
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function downloadDriveFileAsDataUrl(
  fileId: string,
  fallbackMimeType = 'image/png'
): Promise<{ dataUrl: string; mimeType: string }> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`
  );
  if (!res.ok) {
    throw new Error(`تعذر تنزيل الملف من Google Drive (${res.status}).`);
  }
  const blob = await res.blob();
  const mimeType = blob.type || fallbackMimeType;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('تعذر قراءة بيانات الملف.'));
    };
    reader.onerror = () => reject(new Error('تعذر تحويل الملف للعرض.'));
    reader.readAsDataURL(blob);
  });
  return { dataUrl, mimeType };
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return new Blob([dataUrl], { type: fallbackMime });
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  if (header.includes(';base64')) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }
  return new Blob([decodeURIComponent(body)], { type: mime });
}

export async function uploadFileToDrive(params: {
  fileName: string;
  mimeType: string;
  content: string | Blob;
}): Promise<DriveFileItem> {
  const metadata = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  const bodyBlob =
    params.content instanceof Blob
      ? params.content
      : params.content.startsWith('data:')
        ? dataUrlToBlob(params.content, params.mimeType)
        : new Blob([params.content], { type: params.mimeType });

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', bodyBlob, params.fileName);

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    {
      method: 'POST',
      body: form,
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`فشل حفظ الملف في Google Drive (${res.status}): ${text.slice(0, 140)}`);
  }
  return (await res.json()) as DriveFileItem;
}

export async function updateDriveFile(params: {
  fileId: string;
  fileName: string;
  mimeType: string;
  content: string | Blob;
}): Promise<DriveFileItem> {
  const metadata = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  const bodyBlob =
    params.content instanceof Blob
      ? params.content
      : params.content.startsWith('data:')
        ? dataUrlToBlob(params.content, params.mimeType)
        : new Blob([params.content], { type: params.mimeType });

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', bodyBlob, params.fileName);

  const res = await driveFetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(params.fileId)}?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'PATCH',
      body: form,
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`فشل تحديث الملف في Google Drive (${res.status}): ${text.slice(0, 140)}`);
  }
  return (await res.json()) as DriveFileItem;
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
    }
  );
  if (!res.ok && res.status !== 204) {
    const text = await res.text();
    throw new Error(`فشل حذف الملف من Google Drive (${res.status}): ${text.slice(0, 140)}`);
  }
}
