// Google Drive v3 & Drive Activity v2 client-side service
// Uses strictly in-memory OAuth access tokens via Authorization: Bearer headers.

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_ACTIVITY_API = 'https://driveactivity.googleapis.com/v2/activity:query';

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const APP_DRIVE_FOLDER_NAME = 'SIP-TU SMAN 9 Surabaya';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  createdTime?: string;
  webViewLink?: string;
  webContentLink?: string;
  iconLink?: string;
  thumbnailLink?: string;
  parents?: string[];
  trashed?: boolean;
  starred?: boolean;
  owners?: Array<{ displayName?: string; emailAddress?: string }>;
}

export interface DriveAboutInfo {
  user?: {
    displayName?: string;
    emailAddress?: string;
    photoLink?: string;
  };
  storageQuota?: {
    limit?: string;
    usage?: string;
    usageInDrive?: string;
    usageInDriveTrash?: string;
  };
}

export interface DriveActivityEntry {
  id: string;
  timestamp: string;
  actionLabel: string;
  actorLabel: string;
  targetName: string;
  targetMimeType?: string;
}

export class DriveApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
  }
}

const parseDriveError = async (res: Response): Promise<DriveApiError> => {
  let msg = `Permintaan Google Drive gagal (HTTP ${res.status}).`;
  try {
    const json = await res.json();
    const apiMsg = json?.error?.message;
    if (apiMsg) msg = apiMsg;
  } catch {
    // ignore json parse failure
  }
  if (res.status === 401) {
    return new DriveApiError(
      'Sesi akses Google Drive telah berakhir. Silakan masuk ulang dengan Google.',
      401
    );
  }
  return new DriveApiError(msg, res.status);
};

const authHeaders = (accessToken: string, extra?: Record<string, string>) => ({
  Authorization: `Bearer ${accessToken}`,
  ...(extra || {})
});

export const formatBytes = (raw?: string | number): string => {
  const bytes = typeof raw === 'string' ? Number(raw) : raw;
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
};

export const getFriendlyMimeLabel = (mimeType: string): string => {
  if (mimeType === DRIVE_FOLDER_MIME) return 'Folder';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Docs';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType === 'application/vnd.google-apps.form') return 'Google Forms';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'Gambar';
  if (mimeType.startsWith('video/')) return 'Video';
  if (mimeType.startsWith('audio/')) return 'Audio';
  if (mimeType.includes('word') || mimeType.includes('document')) return 'Word / Dok';
  if (mimeType.includes('sheet') || mimeType.includes('excel') || mimeType.includes('csv'))
    return 'Spreadsheet';
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return 'Presentasi';
  if (mimeType.includes('json')) return 'JSON';
  if (mimeType.includes('zip') || mimeType.includes('rar')) return 'Arsip';
  return 'Berkas';
};

export const getDriveAbout = async (accessToken: string): Promise<DriveAboutInfo> => {
  const res = await fetch(`${DRIVE_API_BASE}/about?fields=user,storageQuota`, {
    headers: authHeaders(accessToken)
  });
  if (!res.ok) throw await parseDriveError(res);
  return res.json();
};

export interface ListDriveFilesParams {
  accessToken: string;
  folderId?: string;
  search?: string;
  category?: 'all' | 'folders' | 'docs' | 'images' | 'starred' | 'trash';
  pageToken?: string;
  pageSize?: number;
}

export interface ListDriveFilesResult {
  files: DriveFileItem[];
  nextPageToken?: string;
}

const escapeDriveQueryValue = (val: string): string =>
  val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export const listDriveFiles = async ({
  accessToken,
  folderId = 'root',
  search = '',
  category = 'all',
  pageToken,
  pageSize = 30
}: ListDriveFilesParams): Promise<ListDriveFilesResult> => {
  const clauses: string[] = [];

  if (category === 'trash') {
    clauses.push('trashed = true');
  } else {
    clauses.push('trashed = false');
    if (category === 'starred') {
      clauses.push('starred = true');
    } else if (!search.trim()) {
      clauses.push(`'${escapeDriveQueryValue(folderId)}' in parents`);
    }
  }

  if (category === 'folders') {
    clauses.push(`mimeType = '${DRIVE_FOLDER_MIME}'`);
  } else if (category === 'docs') {
    clauses.push(
      `(mimeType = 'application/pdf' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.google-apps.presentation' or mimeType contains 'word' or mimeType contains 'sheet' or mimeType contains 'excel' or mimeType contains 'officedocument')`
    );
  } else if (category === 'images') {
    clauses.push(`mimeType contains 'image/'`);
  }

  if (search.trim()) {
    clauses.push(`name contains '${escapeDriveQueryValue(search.trim())}'`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(pageSize),
    orderBy: 'folder,modifiedTime desc',
    fields:
      'nextPageToken,files(id,name,mimeType,size,modifiedTime,createdTime,webViewLink,webContentLink,iconLink,thumbnailLink,parents,trashed,starred,owners(displayName,emailAddress))',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true'
  });
  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: authHeaders(accessToken)
  });
  if (!res.ok) throw await parseDriveError(res);
  return res.json();
};

export const createDriveFolder = async (
  accessToken: string,
  name: string,
  parentId = 'root'
): Promise<DriveFileItem> => {
  const res = await fetch(`${DRIVE_API_BASE}/files?fields=id,name,mimeType,modifiedTime,webViewLink,parents`, {
    method: 'POST',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      name: name.trim(),
      mimeType: DRIVE_FOLDER_MIME,
      parents: [parentId]
    })
  });
  if (!res.ok) throw await parseDriveError(res);
  return res.json();
};

export const getOrCreateAppFolder = async (
  accessToken: string,
  folderName = APP_DRIVE_FOLDER_NAME
): Promise<DriveFileItem> => {
  const q = `name = '${escapeDriveQueryValue(folderName)}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false and 'root' in parents`;
  const params = new URLSearchParams({
    q,
    pageSize: '1',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,parents)'
  });
  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: authHeaders(accessToken)
  });
  if (!res.ok) throw await parseDriveError(res);
  const data = await res.json();
  if (Array.isArray(data.files) && data.files.length > 0) {
    return data.files[0];
  }
  return createDriveFolder(accessToken, folderName, 'root');
};

export const uploadDriveFile = async (
  accessToken: string,
  blob: Blob,
  fileName: string,
  mimeType: string,
  parentId = 'root'
): Promise<DriveFileItem> => {
  const metadata = {
    name: fileName,
    parents: parentId ? [parentId] : undefined
  };
  const formData = new FormData();
  formData.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  formData.append('file', blob, fileName);

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,webContentLink,parents`,
    {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: formData
    }
  );
  if (!res.ok) throw await parseDriveError(res);
  return res.json();
};

export const downloadDriveFile = async (
  accessToken: string,
  file: DriveFileItem
): Promise<void> => {
  const exportMap: Record<string, { mime: string; ext: string }> = {
    'application/vnd.google-apps.document': {
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ext: '.docx'
    },
    'application/vnd.google-apps.spreadsheet': {
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ext: '.xlsx'
    },
    'application/vnd.google-apps.presentation': {
      mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      ext: '.pptx'
    },
    'application/vnd.google-apps.drawing': {
      mime: 'application/pdf',
      ext: '.pdf'
    }
  };

  const exp = exportMap[file.mimeType];
  const url = exp
    ? `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(exp.mime)}`
    : `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`;

  const res = await fetch(url, {
    headers: authHeaders(accessToken)
  });
  if (!res.ok) throw await parseDriveError(res);

  const blob = await res.blob();
  const dlName = exp && !file.name.endsWith(exp.ext) ? `${file.name}${exp.ext}` : file.name;
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = dlName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
};

export const renameDriveFile = async (
  accessToken: string,
  fileId: string,
  newName: string
): Promise<DriveFileItem> => {
  const res = await fetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,modifiedTime,webViewLink`,
    {
      method: 'PATCH',
      headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: newName.trim() })
    }
  );
  if (!res.ok) throw await parseDriveError(res);
  return res.json();
};

export const setDriveFileStarred = async (
  accessToken: string,
  fileId: string,
  starred: boolean
): Promise<DriveFileItem> => {
  const res = await fetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,starred`,
    {
      method: 'PATCH',
      headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ starred })
    }
  );
  if (!res.ok) throw await parseDriveError(res);
  return res.json();
};

export const moveDriveFileToTrash = async (
  accessToken: string,
  fileId: string
): Promise<void> => {
  const res = await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ trashed: true })
  });
  if (!res.ok) throw await parseDriveError(res);
};

export const restoreDriveFileFromTrash = async (
  accessToken: string,
  fileId: string
): Promise<void> => {
  const res = await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ trashed: false })
  });
  if (!res.ok) throw await parseDriveError(res);
};

export const deleteDriveFilePermanently = async (
  accessToken: string,
  fileId: string
): Promise<void> => {
  const res = await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken)
  });
  if (!res.ok) throw await parseDriveError(res);
};

const describeActivityAction = (action: Record<string, any> | undefined): string => {
  if (!action) return 'Perubahan berkas';
  if (action.create) return 'Membuat berkas / folder';
  if (action.edit) return 'Mengedit konten';
  if (action.move) return 'Memindahkan berkas';
  if (action.rename) return 'Mengubah nama';
  if (action.delete) return 'Menghapus berkas';
  if (action.restore) return 'Memulihkan dari sampah';
  if (action.permissionChange) return 'Mengubah akses berbagi';
  if (action.comment) return 'Menambahkan komentar';
  return 'Aktivitas Drive';
};

export const getDriveActivity = async (
  accessToken: string,
  pageSize = 20
): Promise<DriveActivityEntry[]> => {
  const res = await fetch(DRIVE_ACTIVITY_API, {
    method: 'POST',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ pageSize })
  });
  if (!res.ok) throw await parseDriveError(res);
  const data = await res.json();
  const list = Array.isArray(data.activities) ? data.activities : [];
  return list.map((act: any, idx: number) => {
    const primaryTarget = act.targets?.[0]?.driveItem;
    const timestamp =
      act.timestamp || act.timeRange?.endTime || act.timeRange?.startTime || '';
    const actor = act.actors?.[0];
    const actorLabel = actor?.user?.knownUser?.isCurrentUser
      ? 'Anda'
      : actor?.user?.knownUser?.personName || 'Pengguna Google';
    return {
      id: `act-${idx}-${timestamp || Date.now()}`,
      timestamp,
      actionLabel: describeActivityAction(act.primaryActionDetail),
      actorLabel,
      targetName: primaryTarget?.title || 'Item Google Drive',
      targetMimeType: primaryTarget?.mimeType
    };
  });
};
