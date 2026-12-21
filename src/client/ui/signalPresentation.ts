// Keep the in-world marker order and the inspector legend in sync.
export const SIGNAL_CHANNELS = [
  { key: 'power', label: '전력 사용', color: '#8aedef' },
  { key: 'machinery', label: '설비 가동', color: '#ffcc79' },
  { key: 'noise', label: '작업 소음', color: '#fbb3ce' },
] as const;

export const formatSignalRadius = new Intl.NumberFormat('ko-KR', {
  minimumFractionDigits: 1, maximumFractionDigits: 1,
});
