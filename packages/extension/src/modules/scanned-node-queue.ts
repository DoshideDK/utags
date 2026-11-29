export type ScannedNode = HTMLElement

type ProcessNodeFn = (node: ScannedNode) => void

const scannedNodeQueue: ScannedNode[] = []
const scannedNodeSet = new Set<ScannedNode>()

let isProcessingScannedNodeQueue = false
let isProcessingEnabled = false
let processNodeFn: ProcessNodeFn | undefined
let onQueueEmptyFn: (() => void) | undefined
let shouldDeferProcessingFn: (() => boolean) | undefined

/**
 * Sets the callback used to process each scanned node before rendering tags.
 */
export function configureScannedNodeProcessor(fn: ProcessNodeFn) {
  processNodeFn = fn
}

/**
 * Sets the callback to be called when the scanned node queue is empty.
 */
export function configureQueueEmptyCallback(fn: () => void) {
  onQueueEmptyFn = fn
}

export function configureScannedNodeProcessingBlocker(fn: () => boolean) {
  shouldDeferProcessingFn = fn
}

/**
 * Enables or disables queue processing.
 * Storage must be initialized before enabling processing to ensure data is available.
 */
export function setScannedNodeProcessingEnabled(enabled: boolean) {
  isProcessingEnabled = enabled
  if (enabled && hasScannedNodesInQueue()) {
    scheduleProcessScannedNodes()
  }
}

/**
 * Adds a single scanned node to the processing queue.
 * Duplicate nodes are ignored to avoid redundant processing.
 */
export function enqueueScannedNode(node: ScannedNode) {
  if (scannedNodeSet.has(node)) {
    return
  }

  scannedNodeQueue.push(node)
  scannedNodeSet.add(node)
  if (isProcessingEnabled) {
    scheduleProcessScannedNodes()
  }
}

/**
 * Adds a list of scanned nodes to the processing queue.
 * Duplicate nodes are ignored to avoid redundant processing.
 */
export function enqueueScannedNodes(nodes: ScannedNode[]) {
  if (nodes.length === 0) {
    return
  }

  let added = false

  for (const node of nodes) {
    if (scannedNodeSet.has(node)) {
      continue
    }

    scannedNodeQueue.push(node)
    scannedNodeSet.add(node)
    added = true
  }

  if (added && isProcessingEnabled) {
    scheduleProcessScannedNodes()
  }
}

function takeScannedNodeFromQueue(): ScannedNode | undefined {
  const node = scannedNodeQueue.shift()
  if (node) {
    scannedNodeSet.delete(node)
  }

  return node
}

function hasScannedNodesInQueue() {
  return scannedNodeQueue.length > 0
}

const IDLE_CALLBACK_OPTIONS: IdleRequestOptions = { timeout: 100 }
const FALLBACK_TIME_SLICE_MS = 8

function hasIdleBudget(deadline: IdleDeadline, sliceStart: number): boolean {
  if (deadline.timeRemaining() > 1) {
    return true
  }

  return Boolean(
    deadline.didTimeout && performance.now() - sliceStart < FALLBACK_TIME_SLICE_MS
  )
}

function processScannedNodesIdle(deadline: IdleDeadline) {
  if (!processNodeFn) {
    isProcessingScannedNodeQueue = false
    return
  }

  if (shouldDeferProcessingFn?.()) {
    requestIdleCallback(processScannedNodesIdle, IDLE_CALLBACK_OPTIONS)
    return
  }

  const sliceStart = performance.now()

  /**
   * Processes queued nodes in idle time slices to avoid blocking the UI thread.
   */
  while (hasIdleBudget(deadline, sliceStart) && hasScannedNodesInQueue()) {
    const node = takeScannedNodeFromQueue()
    if (!node) {
      break
    }

    processNodeFn(node)
  }

  if (hasScannedNodesInQueue()) {
    requestIdleCallback(processScannedNodesIdle, IDLE_CALLBACK_OPTIONS)
  } else {
    isProcessingScannedNodeQueue = false

    if (onQueueEmptyFn) {
      onQueueEmptyFn()
    }
  }
}

function scheduleProcessScannedNodes() {
  if (
    !isProcessingEnabled ||
    isProcessingScannedNodeQueue ||
    !hasScannedNodesInQueue() ||
    !processNodeFn
  ) {
    return
  }

  isProcessingScannedNodeQueue = true
  requestIdleCallback(processScannedNodesIdle, IDLE_CALLBACK_OPTIONS)
}
