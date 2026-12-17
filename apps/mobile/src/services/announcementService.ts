import { apiRequest } from '@/services/apiClient';

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  createdBy: {
    id: string;
    fullName: string;
    role: string;
  };
}

export async function fetchAnnouncements(): Promise<AnnouncementRecord[]> {
  const res = await apiRequest<{ announcements: AnnouncementRecord[] }>(
    '/api/announcements',
    { method: 'GET' },
  );
  return res.announcements;
}

export async function createAnnouncement(input: {
  title: string;
  body: string;
}): Promise<AnnouncementRecord> {
  const res = await apiRequest<{ announcement: AnnouncementRecord }>(
    '/api/announcements',
    { method: 'POST', body: input },
  );
  return res.announcement;
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(
    `/api/announcements/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}
