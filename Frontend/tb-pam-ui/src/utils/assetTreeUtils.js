/**
 * Flatten Guacamole tree nodes into selectable assets (connections).
 */
export const extractAssetsFromTree = (node, result = []) => {
  node?.childConnections?.forEach((c) =>
    result.push({
      identifier: String(c.identifier),
      name: c.name,
      protocol: c.protocol || '—',
      parentIdentifier: c.parentIdentifier,
      activeConnections: c.activeConnections ?? 0,
      lastActive: c.lastActive,
    })
  );
  node?.childConnectionGroups?.forEach((g) => {
    extractAssetsFromTree(g, result);
  });
  return result;
};

export const getPamUsername = () => {
  try {
    const raw = localStorage.getItem('user_info');
    if (!raw) return '';
    const info = JSON.parse(raw);
    return info?.username || info?.name || '';
  } catch {
    return '';
  }
};
