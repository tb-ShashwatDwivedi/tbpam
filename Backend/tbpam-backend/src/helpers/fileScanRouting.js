const ANTIMALWARE_COVERED_EXTENSIONS = new Set([
  '.txt',
  '.gz',
  '.bz2',
  '.xz',
  '.tar',
  '.zip',
  '.7z',
  '.cpio',
  '.uue',
]);

const extractExtension = (fileName) => {
  if (fileName == null || typeof fileName !== 'string') {
    return '';
  }
  const baseName = fileName.split(/[/\\]/).pop() || '';
  const lastDot = baseName.lastIndexOf('.');
  if (lastDot <= 0) {
    return '';
  }
  return baseName.slice(lastDot).toLowerCase();
};

export const isAntimalwareCovered = (fileName) =>
  ANTIMALWARE_COVERED_EXTENSIONS.has(extractExtension(fileName));

export const selectScanRoute = ({ fileName, hasAntimalware, hasSandbox }) => {
  if (hasAntimalware) {
    return 'antimalware';
  }
  // ponytail: AV-covered extensions only skip when no scanner at all; sandbox is the fallback AV.
  if (hasSandbox) {
    return 'sandbox';
  }
  return 'bypass';
};
