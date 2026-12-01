export function createBoardMotionMarkers() {
  const pendingNodes = new Set();
  const pendingTransfers = new Set();

  return {
    mark({ nodes = [], transfers = [] } = {}) {
      nodes.forEach((id) => pendingNodes.add(id));
      transfers.forEach((id) => pendingTransfers.add(id));
    },
    consumeNode(id) {
      return pendingNodes.delete(id);
    },
    consumeTransfer(id) {
      return pendingTransfers.delete(id);
    },
    clear({ nodes = [], transfers = [] } = {}) {
      nodes.forEach((id) => pendingNodes.delete(id));
      transfers.forEach((id) => pendingTransfers.delete(id));
    },
  };
}
