import {moduleBytes} from './cf.mjs';

// 라이브 코드에서 기능 존재 여부를 판별하는 문자열(패치 마커·고유 함수명).
export const MARKERS = {
  'p101_publication_live_convergence': 'SORIDRAW_PUBLICATION_LIVE_CONVERGENCE_432_20261019',
  'p101_endpoint_env_reader': 'SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT',
  'p103_track_catalog_writer': 'sharedTrackCatalogWriter103',
  'p103_catalog_writer_namespace': 'EXPLORE_CATALOG_WRITER_103',
  'curated_shared_466': 'reconcileCuratedShared466',
  'curated_repair_journal_468': 'runCuratedRepair468',
  'curated_signal_1526': 'curatedSignalEnabled1526',
  'curated_signal_1526_candidate_endpoint': 'publicationRelease431Candidate',
  'notification_inbox': '/v1/me/notifications/inbox',
  'notification_admin_message': '/v1/admin/notifications/message',
  'notification_admin_announcement': '/v1/admin/notifications/announcement',
  'notification_retention_013': 'SORIDRAW_NOTIFICATION_RETENTION_013',
  'media_catalog_journal': 'catalogJournal',
  'media_inspect_exact': 'inspect-exact',
};

export function scanMarkers(modules) {
  const text = modules.map((m) => moduleBytes(m).toString('utf8')).join('\n');
  return Object.fromEntries(Object.entries(MARKERS).map(([key, needle]) => [key, text.includes(needle)]));
}
